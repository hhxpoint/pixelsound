# ADR 0001 — Image pipeline: Sharp (libvips) over Canvas/Jimp/ImageMagick

Status: accepted · Date: 2026-11-29 · Supersedes: none

## Context

Pixelsound needs a local Windows image engine for non-destructive
recipes: decode (JPEG/PNG/WebP/AVIF/TIFF/GIF/BMP), ordered transforms,
tone math, SVG-composite watermarking, and five encode targets with
explicit quality control. Candidate engines: node-canvas (Cairo),
Jimp (pure JS), ImageMagick (CLI), Sharp (libvips).

## Decision

Use Sharp for all image work in the main process.

## Reasons

- libvips is streamable and lazy: pipelines compose without decoding
  until `toBuffer`, which fits the "recipe renders at export time"
  model and keeps large-image memory bounded.
- AVIF + WebP + mozjpeg encoders ship in one binary; pure-JS options
  cannot encode AVIF at acceptable speed.
- Prebuilt per-platform binaries install via npm; no system
  ImageMagick dependency for end users.
- `recomb`/`linear`/`modulate` cover the tone math without per-pixel
  JS loops (which Jimp would need, blocking the main loop).

## Consequences

- HEIC/HEIF depends on the bundled libvips build; documented as a
  known limitation rather than bundling licensed codecs.
- Sharp's thread pool shares the main process; concurrency governance
  lives in `src/shared/concurrency.ts` and the queue settings.
- Recipe order (orient → rotate → flips → crop → resize → tone →
  sharpen → watermark → encode) is fixed in `imagePipeline.ts` and
  covered by integration tests; any reorder must re-baseline tests.
