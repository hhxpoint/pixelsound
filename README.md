<div align="center">
  <img src="build/icon.svg" width="92" alt="Pixelsound icon" />
  <h1>Pixelsound</h1>
  <p><strong>Precision tools for pixels &amp; sound.</strong></p>
  <p>A local-first Windows studio for non-destructive image retouching,<br/>batch image conversion and multi-format audio conversion.</p>

  <p>
    <a href="https://github.com/hhxpoint/pixelsound/releases/latest"><img src="https://img.shields.io/github/v/release/hhxpoint/pixelsound?style=flat-square&color=7C6CFF&label=release" alt="Latest release"></a>
    <img src="https://img.shields.io/badge/platform-Windows%2010%2F11%20x64-0EA5E9?style=flat-square" alt="Windows 10/11 x64">
    <img src="https://img.shields.io/badge/license-MIT-5EEAD4?style=flat-square" alt="MIT license">
    <a href="https://github.com/hhxpoint/pixelsound/actions/workflows/ci.yml"><img src="https://github.com/hhxpoint/pixelsound/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  </p>

  <p>
    <a href="README.zh-CN.md">中文</a> ·
    <a href="docs/USER_GUIDE.md">User guide</a> ·
    <a href="docs/ARCHITECTURE.md">Architecture</a> ·
    <a href="docs/DESIGN.md">Design system</a> ·
    <a href="https://github.com/hhxpoint/pixelsound/releases/latest">Download</a>
  </p>
</div>

![Pixelsound image studio](docs/screenshots/image-studio.png)

## Why Pixelsound

Most media converters feel like a list of dialogs. Pixelsound is built around a
simple idea: **your original files are never the working copy**. Retouching
produces a recipe — orientation, crop, color, watermark, output settings — and
the image engine renders that recipe from the original at export time. Previews
are fast proxies; the final file is full resolution, deterministic and
repeatable.

Everything runs on your machine. There is no account, no upload, no telemetry
and no advertising. The renderer is sandboxed, FFmpeg runs as a local sidecar,
and outputs are never silently overwritten.

## Highlights

### Image Studio

- Non-destructive editing with undo/redo and a full-resolution export path.
- After / Before / draggable Split wipe comparison, plus press-and-hold
  `Space` to view the original.
- Live RGB histogram and persistent bottom export bar with output summary.
- Crop with rule-of-thirds guides, 7 aspect presets and precise pixel readout.
- 90° rotation, horizontal/vertical flips and crop-aware transforms.
- Brightness, contrast, saturation, warmth and sharpen controls (double-click
  a label to reset it to default).
- 8 filter presets with live thumbnails and mono / sepia treatments.
- Text watermark with nine positions, size, opacity, color, margin and
  plain/badge styles.
- Custom named image presets saved to disk (`presets.json`) and reusable
  across sessions.
- `Send to batch` hands the current retouch recipe to Batch Convert.
- JPEG, PNG, WebP, AVIF and TIFF export; quality, long-edge/percent resize and
  EXIF/GPS stripping.
- Name templates (`{name}`, `{format}`, `{date}`, `{time}`, `{index}`) and
  collision-safe output naming.

### Batch Convert

- Add up to 500 images and convert/resize/optimize them with one recipe.
- Web, Social, Thumbnails and Archive presets, or tune every parameter.
- Optional **Apply studio retouch** template from Image Studio (color,
  filters, geometry, watermark) layered onto batch encoding settings.
- Queue progress with image concurrency control and safe output naming.
- Originals are never overwritten; skipped or unreadable files are reported.

### Audio Studio

- Convert to **MP3, M4A (AAC), WAV, FLAC, OGG (Vorbis), Opus and AIFF**.
- Interactive waveform with pointer-accurate trim handles, numeric time
  fields, fine-step buttons and Set start / Set end from the playhead.
- Waveform zoom (1×/2×/4×/8×) with minimap viewport and time ruler.
- Loop playback within the trim region; trim-aware stop and seeking.
- EBU R128–style loudness normalization to −16 LUFS, plus gain in dB.
- Bitrate, sample rate, mono/stereo, bit depth and FLAC compression controls.
- Podcast, Streaming, Lossless and Voice presets, plus persistent custom
  audio output presets saved to disk.
- Extract audio directly from video files (MP4, MKV, MOV, WebM, AVI, M4V, FLV,
  3GP and more).
- Batch queue with FFmpeg concurrency control and cancellable jobs.

### The studio around the tools

- Home **optical bench**: pure-code WebGL prism dispersion instrument with
  Snell-traced spectrum fan, non-blocking shader linking, SVG blueprint
  fallback and static frame under reduced motion.
- Command palette (`Ctrl K`), keyboard navigation and a custom window chrome.
- Live job queue, taskbar progress, aggregate completion notifications.
- Persistent history with search, format filters, quick reveal and cleanup.
- Bilingual interface (中文 / English), Obsidian dark and Porcelain light
  themes, self-hosted fonts, brass-accented precision instrument aesthetic.
- All processing stays on-device; temporary preview proxies are cleaned up
  automatically.

## Gallery

| Image Studio | Audio Studio |
| --- | --- |
| ![Image Studio](docs/screenshots/image-studio.png) | ![Audio Studio](docs/screenshots/audio-studio.png) |

| Batch Convert | Job Queue |
| --- | --- |
| ![Batch Convert](docs/screenshots/batch.png) | ![Job queue](docs/screenshots/queue.png) |

| Crop | History |
| --- | --- |
| ![Crop](docs/screenshots/crop.png) | ![History](docs/screenshots/history.png) |

| Home | Settings |
| --- | --- |
| ![Home](docs/screenshots/home.png) | ![Settings](docs/screenshots/settings.png) |

## Install

Windows 10/11 x64. Download the latest build from
[GitHub Releases](https://github.com/hhxpoint/pixelsound/releases/latest):

- **Pixelsound-0.3.0-Setup.exe** — per-user installer, optional install folder.
- **Pixelsound-0.3.0-Portable.exe** — single executable portable build.

The build is currently **unsigned**, so Windows SmartScreen may show an
unrecognized-app warning. Verify the SHA-256 checksum published with the
release before running.

## How it works

```mermaid
flowchart LR
  UI["React renderer<br/>sandboxed"] -->|"typed IPC via preload"| Main["Electron main<br/>queue · settings · history"]
  Main --> Image["Sharp / libvips<br/>image pipeline"]
  Main --> AV["FFmpeg / FFprobe<br/>audio pipeline"]
  Image --> Disk[("Your files")]
  AV --> Disk
  Main --> Media["ps-media://<br/>range-capable previews"] --> UI
```

- **Original files are read-only.** The editor stores a recipe and renders
  previews from a proxied copy. Export re-runs the same recipe against the
  original bytes.
- **Image operations are ordered deliberately**: EXIF auto-orient → rotation →
  flips → crop → resize → tone/effect → sharpen → watermark → format encoding.
- **Audio previews are real proxies.** FFmpeg prepares a lightweight MP3 and
  waveform for the UI, while exports run in the main process with explicit
  codecs and progress parsing.
- **The queue is resilient**: separate image/audio worker pools, per-job
  cancellation, retry, atomic temp-to-final renames, collision-safe naming and
  history entries.
- **Security by default**: sandboxed renderer, `contextIsolation`, no Node in
  the UI, CSP in packaged builds, tokenized media URLs and guarded external
  links.

Read [Architecture](docs/ARCHITECTURE.md) for the full pipeline, IPC contract
and security model, and [docs/adr/](docs/adr) for the decision records
behind the image engine, persistence, queue, media protocol, no-telemetry
stance, staged persistence/custom presets and the WebGL optical bench.

## Supported formats

| Direction | Formats |
| --- | --- |
| Image input | JPEG, PNG, WebP, AVIF, TIFF, GIF, BMP; HEIC/HEIF where the bundled image engine supports it |
| Image output | JPEG, PNG, WebP, AVIF, TIFF |
| Audio output | MP3, M4A (AAC), WAV, FLAC, OGG (Vorbis), Opus, AIFF |
| Audio/video input | MP3, WAV, FLAC, M4A/AAC, OGG, Opus, AIFF, WMA, MP4, MKV, MOV, WebM, AVI, M4V, FLV, 3GP |

Notes: Opus output is resampled to 48 kHz (libopus limitation). WMA and video
containers are supported as **input** for audio extraction; video conversion is
not part of v0.1.

## Development

Prerequisites: Node.js 20+ and npm on Windows for packaging. Rust is **not**
required. FFmpeg and FFprobe are installed through npm and bundled with the
app.

```bash
git clone https://github.com/hhxpoint/pixelsound.git
cd pixelsound
npm install
npm run dev          # electron-vite dev mode
npm test             # unit + real Sharp/FFmpeg integration tests
npm run build        # typecheck + production build
npm run dist         # NSIS installer + portable executable
```

Useful scripts:

| Script | Purpose |
| --- | --- |
| `npm run typecheck` | Strict TypeScript checks for main, preload and renderer |
| `npm run lint` | ESLint (typescript-eslint + react-hooks), zero-warning gate |
| `npm test` | 111 tests, including real image/audio conversions |
| `npm run audit:i18n` | Finds duplicate or missing Chinese translations |
| `npm run capture` | Builds, runs Electron, generates screenshots end-to-end |
| `npm run icons` | Regenerates PNG/ICO app icons from `build/icon.svg` |
| `npm run fixtures` | Generates the demo landscape and audio fixtures |

See [Development guide](docs/DEVELOPMENT.md) for the code map, environment
variables, testing strategy and release process.

## Privacy

- No network requests are made by the application for processing.
- Settings, history and custom presets are stored as plain JSON in
  `%APPDATA%\Pixelsound`.
- Outputs are written only to the folders you choose (or next to the source).
- Temporary audio previews live in the OS temp directory and are cleaned up.
- This repository contains no user data, credentials or third-party datasets.

## Status & roadmap

v0.3.0 is the current Windows build. Shipped recently: persistent custom
presets, batch studio-retouch recipes, split-wipe comparison with histogram,
audio zoom/loop workbench, and the WebGL optical bench on Home. Planned
directions include audio tag/artwork editing, curves/white balance,
additional lossless formats, signed installers, macOS/Linux builds and a
headless CLI. See [ROADMAP.md](docs/ROADMAP.md); nothing on the roadmap is a
promise.

## Contributing

Bug reports, format suggestions and pull requests are welcome. Read
[CONTRIBUTING.md](CONTRIBUTING.md) first. Security issues should be reported
privately as described in [SECURITY.md](SECURITY.md).

<!-- project-chart:start -->

## Project Composition

<a href="assets/project-composition.svg"><img src="assets/project-composition.svg" alt="File type composition of hhxpoint/pixelsound" width="100%"></a>

<sub>119 files by type · snapshot 2026-12-28</sub>
<!-- project-chart:end -->

## License

Pixelsound source code is released under the [MIT License](LICENSE).
The bundled FFmpeg and FFprobe executables are GPL-3.0 components distributed
with the app; see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). The
Pixelsound name, logo and UI design are part of this open-source project.

Built with Electron, React, TypeScript, Sharp and FFmpeg.

