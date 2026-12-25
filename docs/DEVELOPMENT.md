# Development guide

## Requirements

- Windows 10/11 for the shipped build (the stack is cross-platform-minded, but
  v0.1 packaging targets Windows x64).
- Node.js 20+ and npm. CI uses Node 22.
- Git.
- No system FFmpeg, FFprobe, Rust or Visual Studio build tools are required.
  FFmpeg/FFprobe binaries come from platform npm packages; Sharp ships N-API
  prebuilds.

## Setup

```bash
git clone https://github.com/hhxpoint/pixelsound.git
cd pixelsound
npm install
npm run dev
```

`npm install` downloads Electron, Sharp and the FFmpeg/ffprobe binaries. On a
restricted network, configure your npm registry and the Electron mirror:

```bash
ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/ npm install
```

For China-based packaging:

```bash
ELECTRON_BUILDER_BINARIES_MIRROR=https://npmmirror.com/mirrors/electron-builder-binaries/ \
  npm run dist
```

Keep the trailing slash on `ELECTRON_BUILDER_BINARIES_MIRROR`: electron-builder 26.x
resolves `<mirror>/<releaseName>/<filename>`, so a flat one-level URL 404s. Its local
cache directory names include a hash, so files cached by older electron-builder
versions are not reused.

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | electron-vite development with HMR |
| `npm run build` | strict typecheck + production bundles |
| `npm run typecheck` | node/preload + renderer TypeScript |
| `npm test` | Vitest unit + real media integration tests |
| `npm run audit:i18n` | duplicate/missing Chinese translation audit |
| `npm run icons` | regenerate icon PNG/ICO from `build/icon.svg` |
| `npm run fixtures` | generate demo image/audio fixtures |
| `npm run capture` | build, launch Electron and write docs screenshots |
| `npm run smoke:package` | verify a packaged executable with real IPC conversions |
| `npm run dist` | NSIS installer + portable executable |
| `npm run dist:dir` | unpacked application directory |

## Project layout

```
src/main/       Electron main, media pipelines, queue, persistence
src/preload/    contextBridge API (sandboxed)
src/shared/     serializable types, formats, naming, geometry, validation
src/renderer/   React application
tests/          Vitest suites
scripts/        icon, fixture, screenshot, i18n utilities
docs/           architecture, design, user guide, roadmap
```

Renderer aliases: `@renderer/*` → `src/renderer/src/*`, `@shared/*` →
`src/shared/*`. Main/preload use relative imports to stay test-friendly.

## Architecture rules

1. **No Electron imports in pure media modules.** `imagePipeline.ts`,
   `audioPipeline.ts`, `naming.ts`, `geometry.ts` and `validation.ts` must stay
   importable by Vitest without launching Electron. Binary paths are passed in
   (`audioPipeline`) or resolved through `binaries.ts` (Electron-aware).
2. **No Node in the renderer.** File access, dialogs, job control and settings
   go through `window.pixelsound` only.
3. **Shared contracts.** Anything crossing IPC belongs in
   `src/shared/types.ts`. Keep it serializable; no functions, classes or native
   objects.
4. **Validate at the main boundary.** Check paths exist, extensions are
   supported, numbers are clamped and strings are bounded. Do not trust the
   renderer as a security boundary, even though it is sandboxed.
5. **Originals are read-only.** Never write next to a source without resolving
   a collision-safe output path. Temp files must be removed on failure.
6. **Queue, not ad-hoc promises, for user work.** Export, conversions and batch
   operations should be jobs so they gain progress, cancellation, history and
   notifications.
7. **UI stays bilingual.** Every visible string goes through `useT()` and the
   Chinese dictionary. Run `npm run audit:i18n` before a PR.

## Adding an IPC method

1. Add a method to the relevant namespace in `PixelsoundApi`
   (`src/shared/types.ts`).
2. Implement the preload bridge in `src/preload/index.ts`.
3. Register the handler in `src/main/ipc.ts` (or a service) and validate inputs.
4. Consume it in the renderer through `window.pixelsound`.
5. Add a test for any transformation logic and run typecheck.

## Image pipeline

- `probeImage()` returns display-oriented dimensions, file info and a WebP
  thumbnail.
- `renderImagePreview()` is used for the editor and crop modal; it caps the
  proxy and never writes files.
- `renderFilterThumbs()` creates eight small previews.
- `exportImageFile()` runs the same builder at full resolution and writes
  atomically.
- Crop coordinates are normalized to the oriented source. Use
  `shared/geometry.ts` for any transform mapping rather than re-deriving math.

## Audio pipeline

- `probeAudio()` uses ffprobe JSON.
- `analyzeAudioFile()` creates a cached MP3 proxy and 1400 peaks.
- `convertAudio()` builds args with `buildAudioConversionArgs()` and streams
  progress. Cancellation kills the child.
- Opus sample rates are normalized to 48 kHz (or another libopus-legal rate).
- Add new formats in `shared/constants.ts`, `codecArguments()` and
  `muxerFor()`, then extend the integration test.
- Never build shell command strings; always pass an argv array.

## Testing

```bash
npm run typecheck
npm test
npm run audit:i18n
```

The integration suite:

- generates a 1200×800 PNG and a 2-second stereo WAV at runtime;
- previews and exports a rotated/cropped/watermarked WebP;
- probes, proxies and analyzes waveform peaks;
- converts to MP3, M4A, WAV, FLAC, OGG, Opus and AIFF;
- verifies duration, Opus 48 kHz and trimmed/normalized mono output.

Windows may briefly lock test files due to antivirus indexing. Cleanup failures
are deliberately ignored so they cannot turn a green suite red.

### End-to-end capture

`npm run capture` builds the app, launches the real Electron binary with an
isolated user-data directory, stubs native dialogs in the main process, performs
image export, audio analysis (including proxy playback), trim, batch conversion
and captures the screenshots in `docs/screenshots`.

The capture uses a temporary output directory and hides toasts. It also fails
if the audio proxy cannot play, so it is a useful packaged-media smoke test.

## Build & package

`npm run build` emits:

```
out/main/index.js
out/preload/index.js
out/renderer/index.html + assets
```

`electron-builder.yml` configures:

- NSIS per-user installer and portable executable, Windows x64;
- ASAR with Sharp, `@img`, FFmpeg and FFprobe unpacked;
- `npmRebuild: false` because Sharp's N-API binaries work in Electron as-is;
- LICENSE and THIRD_PARTY_NOTICES copied next to the app resources;
- English/Chinese installer language selection.

`electron-builder` is always invoked with `--publish never` (`npm run dist`,
`npm run dist:dir`, CI steps). When electron-builder detects a CI environment it
otherwise attempts implicit GitHub publishing and fails with
`GitHub Personal Access Token is not set`. `--dir` only packages existing bundles
and does **not** run the frontend build, so always run `npm run build` (or
`npm run dist:dir`) before packaging or running `package-smoke.mjs`.

v0.1+ artifacts are unsigned. Code signing requires a Windows certificate and
additional CI secrets; see `docs/ROADMAP.md`.

### Local release checklist

1. Update `package.json` version, README asset names and `CHANGELOG.md`.
2. Run typecheck, i18n audit and tests.
3. `npm run icons` if branding changed.
4. `npm run dist` (mirrors env var above if packaging from China).
5. Verify the unpacked app with `node scripts/package-smoke.mjs <path-to-Pixelsound.exe>`.
   It launches the packaged executable and verifies image export, audio proxy
   metadata and a trimmed/normalized MP3 conversion through the real IPC.
6. Generate SHA-256 checksums for the `.exe` artifacts.

### Publishing a GitHub release (CI)

Releases are built and published by `.github/workflows/release.yml`, which only
runs on `workflow_dispatch` with a `tag` input (`vX.Y.Z`):

1. Commit and push a commit whose `package.json` `version` equals the tag without
   the leading `v`, and push tag `vX.Y.Z` at that exact commit.
2. Run workflow **Release** with `tag = vX.Y.Z`. It checks out that tag ref and
   aborts early if the tag and `package.json` version disagree.
3. The workflow runs lint, audit, typecheck, tests, i18n audit, `npm run dist`
   (`--publish never`), `package-smoke.mjs` and `SHA256SUMS.txt` generation, then
   publishes the assets through `softprops/action-gh-release` using `GH_TOKEN`.
4. Verify the workflow run is green and all three release assets exist.

### Downloading release assets on flaky networks

From mainland China, curl/git often fail TLS handshakes to
`release-assets.githubusercontent.com` with `schannel` errors (also with
`--ssl-no-revoke`), and single-stream downloads can be throttled to ~10–40 KB/s.
Reliable pattern used for v0.3.0: Node's built-in `https`/`fetch` (OpenSSL rather
than schannel), resolve the asset URL from
`https://api.github.com/repos/<owner>/<repo>/releases/assets/<id>` (header
`Accept: application/octet-stream`, `redirect: 'manual'`, returns 302 signed URL
for public repos without auth) or the public `releases/download/<tag>/<file>` URL,
then download 4 MiB `Range` chunks with ~40 parallel workers and per-chunk retries,
verify the file SHA-256 before renaming `.part` into place, and restore any
temporary proxy selector changes in `finally`. On Windows, `SHA256SUMS.txt` has
CRLF endings; strip `\r` before `sha256sum -c` in Git Bash.

## Environment variables

| Variable | Purpose |
| --- | --- |
| `PIXELSOUND_FFMPEG_PATH` | override bundled FFmpeg |
| `PIXELSOUND_FFPROBE_PATH` | override bundled FFprobe |
| `PIXELSOUND_USER_DATA` | override Electron user-data directory (tests/capture) |
| `ELECTRON_RENDERER_URL` | electron-vite dev server URL (dev only) |
| `ELECTRON_MIRROR` | Electron download mirror |
| `ELECTRON_BUILDER_BINARIES_MIRROR` | NSIS/winCodeSign mirror |

## Common issues

- **“Media engine not found”** — the FFmpeg/ffprobe binaries are missing or the
  portable app's resources were removed. Reinstall or set the env override.
- **electron-builder `EPERM`/`EBUSY` while moving `win-unpacked`** — antivirus,
  search indexers or an IDE watcher can hold `default_app.asar` on Windows.
  Build to a directory outside the watched workspace (`--config.directories.output`)
  or retry after excluding the folder from real-time scanning.
- **`EBUSY` in test cleanup** — expected occasionally on Windows; cleanup is
  best-effort.
- **Opus initialization error at 44.1 kHz** — libopus only accepts
  8/12/16/24/48 kHz; the conversion layer enforces this.
- **Blank preview after a drop** — the image may use a codec the bundled libvips
  lacks (notably HEIC in some builds). Check the toast and probe log.

## Conventions

- Strict TypeScript; no `any` unless a narrow boundary requires it.
- Components and files in PascalCase for React features/components; services
  and utilities in camelCase.
- Tailwind utilities with design tokens; put repeated patterns in
  `styles/global.css` or primitives rather than copy-pasting magic values.
- Keep animations short and respect reduced motion.
- Write native Chinese copy; avoid literal translations.
- Commits: imperative, scoped where helpful (e.g. `audio: guard opus sample
  rates`). Keep subjects under ~72 characters.

## Verified state for v0.3.0

- `npm run typecheck` passes for main, preload, renderer, scripts and tests.
- `npm test` passes 111 tests including all seven audio outputs and the
  unit matrices for naming, geometry, validation, queue-adjacent
  services, conversion arguments and watermark rendering.
- `npm run audit:i18n` reports zero duplicate or missing strings.
- The screenshot capture completes and verifies proxy playback.
- The NSIS installer and portable build are produced from this tree.
