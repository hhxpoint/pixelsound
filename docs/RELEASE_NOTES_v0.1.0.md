# Pixelsound v0.1.0

**Precision tools for pixels & sound.** The first public Windows release of
Pixelsound: a local-first desktop studio for non-destructive image retouching,
batch image conversion and seven-format audio conversion.

## Highlights

- **Image Studio** — non-destructive recipes, crop with aspect presets,
  rotation/flip, five tone controls, mono/sepia, eight live filters, text
  watermark and JPEG/PNG/WebP/AVIF/TIFF export with metadata stripping.
- **Batch Convert** — one consistent recipe for many images, presets, queueing
  and collision-safe naming.
- **Audio Studio** — MP3, M4A (AAC), WAV, FLAC, OGG, Opus and AIFF with waveform
  trimming, proxy playback, −16 LUFS normalization, sample rate/channel/bit
  depth controls, and video → audio extraction.
- **Studio workflow** — live queue, taskbar progress, notifications, persistent
  searchable history, command palette, bilingual UI, dark/light themes.
- **Local by design** — no uploads, accounts, telemetry or ads. Originals are
  never modified.

## Install

Download one of:

- `Pixelsound-0.1.0-Setup.exe` — per-user installer
- `Pixelsound-0.1.0-Portable.exe` — portable executable
- `SHA256SUMS.txt` — verify the downloads

Windows 10/11 x64. The build is **unsigned**, so SmartScreen may warn; verify
the checksum. FFmpeg/FFprobe are bundled GPL-3.0 components; see
`THIRD_PARTY_NOTICES.md`.

## Known limitations

- Windows x64 only, no auto-update.
- HEIC/HEIF depends on the bundled libvips build.
- Opus output is resampled to 48 kHz.
- Video containers are input-only for audio extraction; no video transcoding.
- The bundled FFmpeg is an older build; a maintained LGPL build is planned.

## Verification

- Strict TypeScript across main, preload, renderer, scripts and tests.
- 29 automated tests, including real Sharp preview/export and all seven FFmpeg
  audio outputs.
- End-to-end capture of the real Electron app with audio proxy playback.
- Project docs: architecture, design system, user guide and development guide.

Full changelog: [CHANGELOG.md](https://github.com/hhxpoint/pixelsound/blob/main/CHANGELOG.md)

Built with Electron, React, TypeScript, Sharp and FFmpeg.
