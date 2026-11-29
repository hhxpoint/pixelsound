# Changelog

All notable changes to Pixelsound are documented here. The format follows
Keep a Changelog; the project uses semantic versioning.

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
