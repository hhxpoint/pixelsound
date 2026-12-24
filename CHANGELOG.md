# Changelog

All notable changes to Pixelsound are documented here. The format follows
Keep a Changelog; the project uses semantic versioning.

## [0.3.0] — 2026-12-24

### Added

- **Home optical bench (`OpticalBench3D.tsx`)**: a pure-code WebGL1 precision
  optical instrument — machined collimator with brass rings and glowing
  aperture, rotary brass stage, flint-glass prism with Fresnel reflections and
  dispersion, a collimated white beam refracted at entry, dispersed inside
  the crystal and fanned into a continuous Newton spectrum landing on a
  spectral strip on the breadboard. Entry/exit refraction is traced with
  Snell's law (`traceDispersion`, 5 IOR samples 1.50–1.70) shared between
  TypeScript uniforms and GLSL; prism yaw swings within a bounded range
  verified free of total-internal-reflection jumps.
  - Non-blocking shader link via `KHR_parallel_shader_compile`
    (`COMPLETION_STATUS_KHR` polled every 40 ms, 25 s timeout): UI never
    blocks on shader compilation, and a pure-code SVG optical blueprint with
    the same camera projection is shown during linking and kept permanently
    as fallback when WebGL is unavailable or the context is lost
    (`data-fallback`).
  - rAF renders only while Home is the active view and the document is
    visible; `prefers-reduced-motion` renders a single static frame. No
    external textures or AI-generated images.
- **Persistent custom presets (`presets.json`, `PresetStore`, `presets` IPC)**:
  save, apply and delete named image recipes and audio output options from
  Image Studio and Audio Studio; stored on disk with change broadcast and
  verified in packaged smoke tests.
- **Image Studio workbench**:
  - After / Before / Split modes with a draggable split wipe and Space
    press-and-hold to inspect the original.
  - Live RGB histogram computed from the preview (`shared/histogram.ts`).
  - Persistent bottom export bar (format, quality, dimensions, destination,
    primary Export action) and `Send to batch` handoff.
  - Double-click a tone label to reset it to its default; full-width
    watermark sliders; custom preset manager.
- **Batch Convert studio recipe templates**: `options.recipe` passes the
  Image Studio retouch template (adjustments, geometry, effect, watermark)
  into a batch via `Send to batch` or an inline attached-recipe card. Batch
  format, quality, resize, metadata and naming settings remain controlled
  by the batch recipe. Without a template, watermark stays forced off.
- **Audio Studio workbench**: 1×/2×/4×/8× waveform zoom with draggable
  minimap and time ruler, numeric trim fields with fine-step buttons and
  Set start / Set end from playhead, loop playback within the trim region
  (`Loop`), and custom audio output presets.
- Settings reset (`settings:reset`) restores defaults without leaving stale
  overrides; new tests expanded the suite from 74 to 111 cases (naming/FS
  hardening, staged persistence, queue, services hardening, formatMedia,
  histogram and waveform math).
- ADR 0006 (staged persistence and custom presets) and ADR 0007 (WebGL optical
  bench with non-blocking link and SVG blueprint fallback).

### Changed

- **Visual system redesigned as a precision optical/acoustic instrument**
  instead of a generic purple/cyan SaaS dashboard: Obsidian `#0B0C0E` and
  Porcelain `#F4F3EE` palettes, machined brass accent (`#D9A45B` dark /
  `#9A6212` light), warm coral image accent and aqua audio accent,
  self-hosted Instrument Serif, Space Grotesk, Inter and JetBrains Mono
  fonts (no font CDN), and all UI text at ≥ 10 px. Home HUD and engine
  telemetry report real state only (IOR and incidence angle from the
  optical trace, real concurrency settings, real history stats).

### Fixed

- **Staged persistence (`StagedJsonStore`)**: serializes atomic JSON writes
  with separate `committed`/`desired` snapshots; a failed disk write rejects
  the caller's promise, rolls `desired` back to `committed` when still the
  latest revision, notifies no listeners, and never poisons the write chain.
  Settings and history patches cannot silently diverge from disk or drop
  concurrent updates. Settings, presets and history IPC handlers perform
  filesystem work asynchronously.
- Output temp-file commits use `renameWithRetry` (`EPERM`/`EACCES`/`EBUSY`,
  5 attempts with backoff) via `fsUtils.ts`; export paths keep enforced
  format extensions.
- Output naming sanitizes Windows reserved device basenames (`CON`, `PRN`,
  `AUX`, `NUL`, `CLOCK$`, `CONIN$`, `CONOUT$`, `COM1`–`COM9`, `LPT1`–`LPT9`)
  including before extensions, strips trailing dots/spaces, and hardens
  naming contexts and tokens against prototype-pollution keys and invalid
  `{index}` values.
- `ps-media://` Range parsing strictly follows RFC 7233, including
  suffix-byte ranges (`bytes=-N`); invalid or unsatisfiable ranges return
  `416` with `Content-Range: bytes */<size>` instead of serving wrong bytes.
- CI and release workflows enforce `lint`, production `npm audit`, `test`,
  `audit:i18n` and packaged smoke tests (`presets` round-trip and
  `settings:reset`).

## [0.2.0] — 2026-12-24

### Security

- Electron upgraded 41.7.1 → 45.8.2, absorbing 8 Electron CVEs (HID/USB
  origin attribution, SameSite cookie restrictions, pointer-lock frame
  attribution, `tabs.query` permission bypass, GPU-supplied frame
  geometry, `openExternal` origin attribution, eMudhra intermediate
  certificate mitigation).
- electron-builder upgraded to 26.0.20 absorbing `minimatch` glob-part
  DoS and `semver` ReDoS advisories in its dependency chain.
- All GitHub Actions pinned to commit SHAs (supply-chain hardening).
- New weekly scheduled audit workflow; CI enforces `npm audit
  --omit=dev --audit-level=high` (runtime dependency tree must stay
  clean).
- Packaged builds now refuse all `will-navigate` http(s) targets; the
  previous localhost exemption is dev-server-only.

### Changed

- Batch image/audio probes run with bounded concurrency (4) instead of
  up to 500 simultaneous Sharp/ffprobe jobs; memory stays flat on
  large batches.
- `ps-media://` preview responses stream via `createReadStream` with
  Range support instead of whole-file reads; large proxies no longer
  load fully into memory per request.
- TypeScript pinned to 6.0.3 for typescript-eslint compatibility
  (TS7 support tracked upstream).

### Fixed

- Queue output-path reservations are released when a job completes,
  is canceled, or fails; previously a canceled-then-retried job wrote
  `photo-1.webp` instead of reusing `photo.webp`.
- Settings/history persistence chains no longer poison themselves
  after one failed disk write.
- Atomic JSON writes retry transient Windows rename failures
  (`EPERM`/`EACCES`/`EBUSY` from antivirus/indexer handles).
- Orphaned `.part-*` temp files from interrupted conversions are
  swept at startup (older than 24 h).
- Waveform peak extraction no longer drops odd-length stream chunks;
  misleading decode comment corrected.

### Added

- ESLint 9 (typescript-eslint, react-hooks) zero-warning baseline and
  Prettier config; `npm run lint` / `format` / `format:check`.
- Test suite expanded from 29 to 74 cases: output allocation and
  collision semantics, atomic JSON persistence, settings sanitization
  and reload, bounded-concurrency helpers, media Range parsing, the
  7-format audio argument matrix, watermark SVG position/style/
  escaping matrix, and EXIF-orientation math.
- Architecture Decision Records (docs/adr/0001–0005) covering the
  image engine, persistence, queue model, media protocol, and the
  no-telemetry verification stance.
- Engineering plan (docs/ENGINEERING_PLAN_v0.2.md) recording the
  2026-12-24 audit baseline, findings F1.1–F1.10/F2/F3, and the
  phased hardening roadmap.

## [0.1.0] — 2026-11-29

First public Windows release.

### Added

- **Image Studio** with non-destructive recipes, undo/redo, fit/zoom and
  hold-to-compare.
- Crop workspace with thirds guides, free/original/1:1/4:5/3:2/16:9/9:16
  ratios, pixel readout and crop-aware rotation/flip transforms.
- Tone controls (brightness, contrast, saturation, warmth, sharpen), mono/sepia
  effects and eight live filter previews.
- Text watermark with nine positions, size, opacity, margin, color and
  plain/badge styles, previewed on-canvas and rendered at full resolution.
- Export to JPEG, PNG, WebP, AVIF and TIFF with quality, long-edge/percentage
  resize, metadata stripping and collision-safe name tokens.
- **Batch Convert** for images with Web/Social/Thumbnails/Archive presets,
  queueing, per-file removal and safe naming.
- **Audio Studio** with MP3, M4A (AAC), WAV, FLAC, OGG (Vorbis), Opus and AIFF.
- Waveform proxy analysis, seekable in-app playback, trim handles and numeric
  trim fields, trim-aware playback stopping and full-track reset.
- Loudness normalization to −16 LUFS, gain, sample rate, mono/stereo, bit depth
  and FLAC compression controls; Podcast/Streaming/Lossless/Voice presets.
- Video → audio extraction input support.
- Background job queue with independent image/audio concurrency, cancel,
  retry, clear-finished, taskbar progress and aggregated completion
  notifications.
- Persistent history with search, kind filters, reveal and delete; up to 500
  entries.
- Bilingual Chinese/English interface, dark/light/system themes, command
  palette, keyboard shortcuts, custom title bar and keep-alive page state.
- Typed, sandboxed IPC bridge; packaged CSP; tokenized range-capable
  `ps-media://` preview server.
- 29 automated tests including real Sharp and FFmpeg conversions.
- End-to-end screenshot capture with isolated user data and dialog stubs.
- MIT-licensed source, third-party notices, architecture/design/user/development
  documentation, CI and release workflows.

### Known limitations

- Windows x64 only; unsigned build.
- No auto-update.
- HEIC/HEIF support depends on the Sharp/libvips build.
- Opus is resampled to 48 kHz.
- Bundled FFmpeg/FFprobe are GPL-3.0 builds; see `THIRD_PARTY_NOTICES.md`.
