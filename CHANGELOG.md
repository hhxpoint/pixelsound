# Changelog

All notable changes to Pixelsound are documented here. The format follows
Keep a Changelog; the project uses semantic versioning.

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
