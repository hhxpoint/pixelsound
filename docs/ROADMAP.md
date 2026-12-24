# Roadmap

This is a direction document, not a promise. Priorities may change based on
feedback and on what keeps the core reliable.

## Shipped in v0.1.0

- Non-destructive Image Studio with crop/aspect, rotation/flip, tone controls,
  8 filters, effects, text watermark and five export formats.
- Batch image conversion with presets, resize, quality, metadata stripping and
  safe naming.
- Audio Studio with MP3/M4A/WAV/FLAC/OGG/Opus/AIFF, waveform trim, proxy
  playback, LUFS normalization, gain, sample rate/channels/bit depth.
- Video → audio extraction input support.
- Local job queue, taskbar progress, notifications, history, bilingual UI,
  dark/light themes, command palette.
- Real-media integration tests and end-to-end screenshot capture.

## Shipped in v0.2.0

- Electron 41 → 45.8.2 and electron-builder 26.0.20 security upgrades; SHA-pinned
  GitHub Actions and production dependency audit gates.
- Bounded batch probing (concurrency 4) and streaming `ps-media://` responses
  with HTTP Range support.
- ESLint zero-warning gate, Prettier config and 74-test suite; ADRs 0001–0005.

## Shipped in v0.3.0

- Precision instrument redesign: Obsidian / Porcelain palettes with machined
  brass accent, self-hosted Instrument Serif / Space Grotesk / Inter / JetBrains
  Mono fonts and ≥ 10 px text everywhere.
- WebGL prism dispersion optical bench on Home (Snell-traced spectrum,
  non-blocking parallel shader link, same-projection SVG blueprint fallback).
- Staged persistence (`committed`/`desired` snapshots, failed-write rollback)
  for settings, history and custom presets; persistent custom image and audio
  presets (`presets.json`).
- Image Studio After / Before / draggable Split wipe, Space original preview,
  live RGB histogram, bottom export bar and `Send to batch`.
- Batch Convert `Apply studio retouch` templates.
- Audio Studio 1×/2×/4×/8× waveform zoom with minimap and time ruler, numeric
  fine-step trim fields and loop playback inside the trim region.
- Hardened output naming (Windows reserved names, prototype keys), RFC 7233
  Range parsing, retrying output renames and 111 automated tests; ADRs 0006–0007.

## Next

### Recipes & batch depth

- Crop position presets for social formats.
- Batch CSV naming/manifest export.

### Audio depth

- Editable title/artist/album tags and cover art for MP3/M4A/FLAC.
- More formats: ALAC, CAF, WavPack, AAC ADTS.
- Per-file output settings overrides.

### Image depth

- Curves/highlights/shadows and white balance beyond current tone sliders.
- Non-destructive straighten plus crop.
- GIF/APNG export and animated input handling.
- Optional HEIC/HEIF decoding with a licensed codec build.
- Color profile management and soft proofing.

### Platform

- macOS and Linux packaging.
- Code-signed Windows installer and reproducible release pipeline.
- Auto-update channel after signing.
- Native ARM64 build.
- More UI languages (Japanese, Korean, Spanish) with community review.

### Engineering

- Headless CLI (`pixelsound convert ...`) sharing the same pipelines.
- Persistent queue across restarts.
- Structured crash/diagnostic export without telemetry.
- Upgrade to a maintained LGPL FFmpeg build and re-evaluate the format matrix.
- More perf work for very large TIFF/AVIF images and long audio files.

## Explicit non-goals

- Cloud upload, accounts or subscription features.
- Ads, upsells or inbox messaging.
- Hidden telemetry.
- Shipping user media or sample data without permission.
- Video transcoding in the near term; the audio extraction workflow remains the
  focus until image/audio depth is complete.
