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

## Next

### Recipes & batch depth

- Save/load custom image recipes and audio presets per user.
- Batch apply the current Image Studio recipe (color, filters, watermark).
- Crop position presets for social formats.
- Before/after wipe slider in addition to hold-to-compare.
- Batch CSV naming/manifest export.

### Audio depth

- Editable title/artist/album tags and cover art for MP3/M4A/FLAC.
- Waveform zoom and selection playback.
- Loop preview of the trimmed region.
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
