# Architecture

This document describes how Pixelsound is put together, why the main
boundaries exist, and where to change things safely.

## 1. Design goals

1. **Originals are immutable.** Every image edit is a serializable recipe. The
   preview and the final export run the same recipe; only the working
   resolution differs.
2. **Media work belongs in the main process.** Sharp, FFmpeg and ffprobe are
   native/CLI tools. Keeping them out of the renderer means no Node integration
   in the UI and no accidental file access from a web context.
3. **The UI stays responsive.** Long work runs in a bounded job queue. Previews
   are debounced proxies; the renderer never blocks on a full-resolution
   encode.
4. **Failures are visible and recoverable.** Jobs have explicit states, errors
   are surfaced, canceled jobs clean up partial files, and every completed or
   failed operation is recorded.
5. **Local-only by default.** No application networking, no accounts, no
   telemetry. External links are explicit and guarded.

Non-goals for v0.3.0: cloud processing, video transcoding, collaborative
recipes, auto-update, code signing.

## 2. Process model

```mermaid
flowchart TB
  subgraph Renderer["Sandboxed renderer"]
    React["React 18 + Zustand"]
    Pages["Home · Studio · Crop · Batch · Audio · Queue · History · Settings"]
    Bridge["window.pixelsound<br/>typed API"]
  end
  subgraph Preload["Preload (sandboxed)"]
    API["contextBridge API"]
  end
  subgraph Main["Electron main"]
    IPC["IPC handlers"]
    Queue["JobQueue"]
    Settings["SettingsStore (StagedJsonStore)"]
    History["HistoryStore (StagedJsonStore)"]
    Presets["PresetStore (StagedJsonStore)"]
    Image["imagePipeline"]
    Audio["audioPipeline"]
    Media["ps-media protocol"]
  end
  Native["Sharp / libvips"]
  FF["FFmpeg / FFprobe"]
  Files[("Local files")]

  React --> Pages --> Bridge --> API --> IPC
  IPC --> Image --> Native --> Files
  IPC --> Audio --> FF --> Files
  Queue --> Image
  Queue --> Audio
  Queue --> History
  IPC --> Queue
  IPC --> Settings
  IPC --> Presets
  IPC --> Media
  Media --> Renderer
```

- **Renderer**: presentation, editor recipe state, local page caches, audio
  element playback, screenshot-friendly UI. No `fs`, no child processes.
- **Preload**: exposes only the explicit `PixelsoundApi` surface via
  `contextBridge`. Types live in `src/shared/types.ts`.
- **Main**: owns the filesystem, dialogs, queue, persistence, Sharp/FFmpeg
  invocation, media token registry and window lifecycle.
- **Sandbox**: `contextIsolation: true`, `nodeIntegration: false`,
  `sandbox: true`; a packaged-only CSP is applied to the session.

## 3. Source map

```
src/
  main/
    index.ts                 app lifecycle, window, CSP, notifications
    ipc.ts                   typed IPC handlers and validation
    mediaProtocol.ts         tokenized range-capable ps-media:// server
    services/
      binaries.ts            resolves packaged FFmpeg/ffprobe paths
      imagePipeline.ts       Sharp recipe renderer + probing + filter thumbs
      audioPipeline.ts       probe, proxy/waveform, conversion, progress
      queue.ts               concurrency, cancellation, retry, history
      settings.ts            persisted app preferences + reset
      history.ts             persisted output history
      presets.ts             persisted custom image/audio presets
      stagedJsonStore.ts     committed/desired staging with rollback
      fsUtils.ts             renameWithRetry for output commits
      output.ts              collision-safe output allocation
      jsonFile.ts            atomic JSON writes + corruption quarantine
  preload/
    index.ts                 contextBridge implementation
    index.d.ts               renderer Window augmentation
  shared/
    types.ts                 IPC and domain contracts
    constants.ts             formats, presets, defaults
    presets.ts               custom preset validation / sanitization
    naming.ts                tokens, sanitization, collision suffixes
    formatMedia.ts           output summary formatting
    histogram.ts             RGB histogram binning + SVG path math
    waveformMath.ts          waveform zoom / viewport / trim math
    geometry.ts              normalized crop math
    validation.ts            runtime validation / clamping
  renderer/
    src/
      App.tsx                shell, keep-alive pages, shortcuts, theme
      stores.ts              app/jobs/history Zustand stores
      lib/                   i18n, formatting, file drop helpers
      components/            typography, primitives, chrome, palette
      features/              page-level implementations
      features/OpticalBench3D.tsx  WebGL prism dispersion + SVG fallback
```

## 4. Image pipeline

### 4.1 Recipe

```ts
interface ImageRecipe {
  rotate: 0 | 90 | 180 | 270
  flipH: boolean
  flipV: boolean
  crop: { x: number; y: number; w: number; h: number } | null
  adjust: { brightness, contrast, saturation, temperature, sharpen }
  effect: 'none' | 'mono' | 'sepia'
  watermark: { enabled, text, position, size, opacity, color, margin, style }
  output: { format, quality, resizeMode, resizeValue, stripMetadata }
}
```

`crop` is normalized (0..1) in the **fully oriented image space** after EXIF
auto-orientation and explicit 90° steps. Crop coordinates are transformed when
the user rotates or flips the image so that the visual selection follows the
pixels.

### 4.2 Operation order

1. `sharp().rotate()` — apply EXIF orientation.
2. Explicit `.rotate(0|90|180|270)`.
3. `.flip()` / `.flop()` — vertical / horizontal.
4. `.extract()` — pixel crop derived from the normalized rect and the oriented
   dimensions.
5. Resize — long-edge (never enlarges) or percentage; `fit: fill` because the
   target size is already ratio-preserving.
6. Effects and tone:
   - mono → `.grayscale()`
   - sepia → 3×3 `.recomb()` matrix
   - warmth → diagonal RGB recomb around neutral
   - brightness/saturation → `.modulate()`
   - contrast → pivoted `.linear()` at 128
   - sharpen → `.sharpen({ sigma })`
7. Watermark → full-canvas SVG composite (same dimensions as the current
   image) with escaped text and estimated badge metrics.
8. Metadata → `.withMetadata()` only when stripping is disabled.
9. Encode → WebP/JPEG/PNG/AVIF/TIFF with format-specific options.

The preview path stops at a capped proxy size (default 1600 px longest edge)
and encodes WebP. The export path uses the output resize and the selected
format. Both share the same operation-order builder, so framing and placement
match.

### 4.3 Dimension math

`orientedDimensions()` starts from Sharp metadata:

- EXIF orientations 5–8 swap width/height.
- A 90° or 270° explicit rotation swaps them again.

Crop extraction rounds the left/top/width/height into integer pixels and clamps
them to bounds. The renderer's crop UI uses preview pixels for interaction but
calls `enforceAspect()` with the true source aspect to keep ratio output stable.

### 4.4 Preview and comparison

- Main preview requests are debounced by ~130 ms; stale responses are ignored
  with a request counter.
- A second “neutral” render keeps orientation/crop/resize geometry but zero
  tone adjustments, no effect and no watermark; it backs After / Before /
  draggable Split wipe and press-and-hold Space comparison.
- Live RGB histogram bins the current preview on a `<canvas>` and renders
  smoothed SVG paths (`shared/histogram.ts`).
- `Send to batch` hands the current retouch fields (geometry, tone, effect,
  watermark — not encoding) to Batch Convert as `options.recipe`; when no
  template is attached, batch watermark stays forced off.
- Filter thumbnails are rendered at 260×176 with the same color recipe, once
  per selected source, and cached for the session.

### 4.5 Watermark

The watermark is an SVG overlay sized to the current target image:

- nine anchor positions, percentage margin and font size;
- up to four lines, escaped XML;
- `plain` style adds a subtle stroke for legibility;
- `badge` style draws a translucent rounded rectangle behind the text.

The preview and the final export use the same SVG builder, scaled to their
respective dimensions.

## 5. Audio pipeline

### 5.1 Probe

`probeAudio()` runs `ffprobe -print_format json -show_format -show_streams` and
normalizes duration, codec, sample rate, channels, bitrate, tags and whether a
real video stream exists. Missing durations are treated as an error for
waveform generation.

### 5.2 Preview proxy + waveform

For each audio source (or video with audio), the main process:

1. builds a cache key from the absolute path, size and mtime;
2. creates a 96 kbps stereo MP3 proxy with FFmpeg if it is not cached;
3. decodes the proxy at 8 kHz mono into 1400 peak buckets;
4. registers the proxy under an opaque token and returns
   `ps-media://audio/<token>` plus normalized peaks.

This ensures every accepted input is playable in Chromium, avoids huge base64
payloads crossing IPC, and makes seeking cheap. The protocol handler implements
HTTP-style `Range` responses over a `createReadStream` (constant memory per
request, regardless of proxy size), so the `<audio>` element can seek within
the proxy. Batch probes (`media:probe-images` / `media:probe-audio`) run with
bounded concurrency (4) so a 500-file drop cannot spike memory.

Preview files live in the OS temp directory. Files older than three days are
removed at application startup.

### 5.3 Export

The queue probes each file for duration, then calls `convertAudio()`:

- trim uses `-ss` / `-t`, calculated from the per-file trim;
- optional `volume=<dB>` and `loudnorm=I=-16:TP=-1.5:LRA=11` filters;
- codec mapping:
  - MP3 → `libmp3lame`
  - M4A → native AAC + `ipod` muxer + faststart
  - WAV → PCM 16/24-bit LE
  - FLAC → `flac` with compression 0/5/8
  - OGG → `libvorbis`
  - Opus → `libopus` (always legalized to 8/12/16/24/48 kHz; default 48 kHz)
  - AIFF → PCM 16/24-bit BE
- sample rate and mono/stereo overrides;
- metadata copy by default, `-map_metadata -1` when stripped;
- `-vn -sn -dn` prevents image/video/data streams from leaking into audio.

Progress is read from `-progress pipe:1`. Both `out_time_us` and `out_time_ms`
are parsed as microseconds, matching FFmpeg's progress contract. The output is
written to a same-directory temporary file and atomically renamed; failures
and cancellations remove the temporary file.

Cancellation kills the FFmpeg child and marks the job canceled. Image jobs are
short-lived and are canceled by checking the flag before committing output.

## 6. Queue engine

`JobQueue` owns an array of internal jobs and two worker pools.

```mermaid
stateDiagram-v2
  [*] --> queued
  queued --> running: worker slot
  queued --> canceled: user cancel
  running --> completed: output written
  running --> failed: error
  running --> canceled: cancel + cleanup
  failed --> queued: retry
  canceled --> queued: retry
```

- Image and audio concurrency come from settings and can be adjusted live.
- Output paths are allocated with a session-wide reservation set and a
  filesystem existence check; collisions get `-1`, `-2`, … suffixes.
- Progress snapshots are throttled (~110 ms) to avoid flooding IPC.
- Taskbar progress is computed from running job fractions.
- When all work becomes idle, a single aggregate notification is shown if
  enabled and the window is not focused.
- History entries are written for completed and failed jobs; cancellations do
  not enter history.
- Errors are truncated for IPC transport but the full error is logged.

## 7. Persistence

| File | Contents | Strategy |
| --- | --- | --- |
| `%APPDATA%/Pixelsound/settings.json` | preferences | `StagedJsonStore`, atomic write, corrupt-file quarantine |
| `%APPDATA%/Pixelsound/history.json` | up to 500 entries | `StagedJsonStore`, atomic write, serialized writes |
| `%APPDATA%/Pixelsound/presets.json` | custom image recipes and audio output presets | `StagedJsonStore`, sanitized on read/write (`shared/presets.ts`) |
| OS temp `/pixelsound-media` | audio proxies | startup cleanup, session token registry |

`StagedJsonStore` keeps `committed` (last bytes confirmed on disk) separate
from `desired` (in-memory state including in-flight writes). Callers mutate a
staged snapshot immediately and commit serially on a promise chain; if the
disk write rejects, `desired` rolls back to `committed` only when no newer
revision has been staged, listeners are not notified, and the failure does not
poison subsequent writes. Settings reset (`settings:reset`) commits defaults
through the same path.

History stores paths, not copies. Users can delete entries or clear history
without touching outputs.

## 8. IPC and validation

Preload exposes typed namespaces: `window`, `dialog`, `media`, `jobs`, `history`,
`settings`, `presets`, `system`. The full contract is in `src/shared/types.ts`.

Examples:

| Channel | Purpose |
| --- | --- |
| `dialog:open-images` | native image picker |
| `media:probe-images` | metadata + thumbnails |
| `media:render-preview` | recipe → capped WebP data URL |
| `media:analyze-audio` | probe + proxy + peaks |
| `jobs:enqueue-image` / `jobs:enqueue-audio` | enqueue work (`jobs:enqueue-image` accepts `options.recipe`) |
| `jobs:cancel` / `jobs:retry` / `jobs:clear-finished` | lifecycle |
| `settings:update` / `settings:reset` | persist and broadcast preferences / restore defaults |
| `presets:list` / `presets:save-image` / `presets:save-audio` / `presets:remove` | custom preset CRUD with change broadcast |
| `system:show-item` | reveal output in Explorer |

Runtime validation happens at the boundary: paths must exist, extensions must
be on the supported lists, numeric options are clamped, recipe strings are
length-limited and colors must match a hex pattern. FFmpeg is invoked with an
argument array, never through a shell.

## 9. Security

- Renderer sandbox + context isolation + no Node integration.
- Preload exposes a small, explicit API; no `ipcRenderer` is exposed.
- Packaged builds apply CSP for scripts/styles/images/media/fonts/connections;
  `media-src` includes only `ps-media:`.
- `ps-media://` URLs are opaque tokens; no arbitrary path is served. Range
  headers are parsed strictly per RFC 7233 (including `bytes=-N` suffix
  ranges); malformed or unsatisfiable ranges return `416` with
  `Content-Range: bytes */<size>`.
- External navigation is denied in packaged builds (the dev-server
  exemption applies only to unpackaged runs); http(s) links are delegated
  to the OS browser.
- Window-open requests are denied.
- Permission requests are denied.
- DevTools are disabled in packaged builds.
- Native media processes run with `windowsHide: true`; no shell evaluation.
- JSON writes are atomic with a transient-failure retry to avoid corrupt
  settings/history; interrupted conversions leave `.part-*` files that the
  startup sweep removes after 24 h.
- Output name patterns are sanitized and extensions are fixed by the selected
  format.

## 10. Optical bench rendering (Home)

`OpticalBench3D.tsx` draws the Home hero instrument in pure-code WebGL1 (no
textures or external assets): a collimator, brass rotary stage, flint prism
and Newton spectrum fan on a breadboard.

- Entry/exit refraction uses Snell's law in TypeScript (`traceDispersion`,
  5 IOR samples 1.50–1.70) to place the spectrum fan and HUD readouts; the
  GLSL fragment shader shares the camera, prism dimensions and beam vectors
  with the TypeScript projection used by the SVG blueprint.
- Shaders compile and link asynchronously via `KHR_parallel_shader_compile`
  (polled every 40 ms, 25 s timeout) so the renderer main thread never blocks.
- While linking, when WebGL is unavailable or the context is lost, a pure-code
  SVG blueprint with the same camera projection is shown (`data-fallback`).
  The canvas cross-fades in only after its first frame is drawn.
- `requestAnimationFrame` runs only while Home is the active keep-alive view
  and the document is visible. `prefers-reduced-motion` renders one static
  frame with no rAF loop.

## 11. Testing

- 111 automated tests cover naming (including Windows reserved device names and
  prototype-pollution keys), crop transforms/aspect enforcement, audio progress
  parsing, filter-chain construction and validation clamps, `StagedJsonStore`
  commit/rollback ordering, `PresetStore`, `fsUtils` rename retries, queue
  reservation release, RFC 7233 Range parsing (`mediaProtocol.ts`), formatMedia,
  histogram and waveform math, plus real Sharp/FFmpeg integrations.
- Integration tests create real images and a real sine-wave WAV, then exercise
  Sharp preview/export and FFmpeg conversion to all seven formats.
- CI and release workflows run lint, `npm audit --omit=dev --audit-level=high`,
  typecheck, `audit:i18n`, tests, a packaged build and `npm run smoke:package`
  (which verifies presets round-trip and `settings:reset` in the packaged app).
- The screenshot script launches the real built Electron app, stubs native
  dialogs, performs image export, audio analysis/conversion and batch
  conversion, waits for `data-fallback === 'false'`, and captures the docs
  screenshots.
- TypeScript runs in strict mode across main, preload, renderer, scripts and
  tests.

## 12. Packaging

- `electron-vite` produces `out/main`, `out/preload`, `out/renderer`.
- `electron-builder` builds NSIS and portable Windows x64 targets.
- `sharp` and `@img/**` are unpacked from ASAR because they contain native
  binaries.
- `@ffmpeg-installer/**` and `@ffprobe-installer/**` are unpacked because
  executables cannot run inside ASAR.
- Runtime dependencies are deliberately limited to sharp, electron-log and the
  FFmpeg/ffprobe installers; UI libraries are bundled by Vite at build time.
- Native rebuild is disabled: Sharp ships N-API binaries compatible with
  Electron.

## 13. Known limitations

- Current release targets Windows x64 only.
- HEIC/HEIF decode depends on the Sharp/libvips build; JPEG/PNG/WebP/AVIF/TIFF
  are guaranteed.
- Opus is limited to the libopus legal sample rates.
- Image previews are capped proxies; extreme zoom shows upscaled preview pixels
  rather than re-rendering the full source.
- History paths can become stale if the user moves files outside the app.
- No auto-update, signing or crash reporting service.
- The bundled FFmpeg is an older GPL build chosen for codec availability and
  offline packaging; a future release should move to a maintained LGPL build.
