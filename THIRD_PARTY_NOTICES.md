# Third-party notices

Pixelsound's original source code is licensed under the MIT License. The
application distributes and uses third-party components under their own
licenses. This file is a summary; complete license texts are available from
the upstream projects and in the installed dependencies.

## Bundled media engines

### FFmpeg and FFprobe

Pixelsound invokes FFmpeg and FFprobe as separate executable processes. They are
not linked into the application.

- Packages: `@ffmpeg-installer/ffmpeg@1.1.0`,
  `@ffprobe-installer/ffprobe@2.1.2`
- Windows platform binaries: `@ffmpeg-installer/win32-x64@4.1.0` (FFmpeg 4.1),
  `@ffprobe-installer/win32-x64@5.1.0` (FFprobe 5.1)
- Binary license: **GPL-3.0** (the bundled builds include GPL components such
  as libmp3lame, libvorbis, and libopus)
- Wrapper packages: LGPL-2.1
- Upstream: https://ffmpeg.org/
- Packaging project: https://github.com/kribblo/node-ffmpeg-installer

The MIT license of Pixelsound does not apply to these binaries. FFmpeg source
code is available from https://ffmpeg.org/download.html. If you redistribute
Pixelsound, you are responsible for complying with the GPL, including source
availability for the bundled FFmpeg/FFprobe builds. The corresponding sources
used for the distributed binaries can be obtained from the links above, or by
opening an issue in this repository.

FFmpeg is a trademark of Fabrice Bellard, originator of the FFmpeg project.

### Sharp / libvips

- `sharp@0.35.6` — Apache-2.0 — https://sharp.pixelplumbing.com/
- `libvips` — LGPL-2.1-or-later — https://www.libvips.org/
- `@img/sharp-win32-x64` — platform binary distributed under Sharp's and
  libvips' notices
- https://github.com/lovell/sharp

## Runtime

- Electron 41 — MIT — https://github.com/electron/electron
  (Chromium and Node.js components carry their own licenses, included with
  Electron distributions)
- electron-log 5 — MIT — https://github.com/megahertz/electron-log

## User interface

- React 18 and React DOM — MIT — https://github.com/facebook/react
- Radix UI primitives (Select, Slider, Switch, Tooltip) — MIT —
  https://www.radix-ui.com/
- Lucide icons — ISC — https://lucide.dev/
- Sonner — MIT — https://github.com/emilkowalski/sonner
- Zustand — MIT — https://github.com/pmndrs/zustand
- clsx — MIT — https://github.com/lukeed/clsx
- tailwind-merge — MIT — https://github.com/dcastil/tailwind-merge
- Tailwind CSS — MIT — https://tailwindcss.com/

## Fonts

The application bundles variable font files from Fontsource:

- Inter — SIL Open Font License 1.1 — https://github.com/rsms/inter
- Space Grotesk — SIL Open Font License 1.1 —
  https://github.com/floriankarsten/space-grotesk
- JetBrains Mono — SIL Open Font License 1.1 —
  https://github.com/JetBrains/JetBrainsMono

## Build and test tooling

- Vite, electron-vite — MIT
- TypeScript — Apache-2.0
- Vitest — MIT
- Playwright — Apache-2.0
- electron-builder — MIT
- png-to-ico — MIT
- PostCSS, Autoprefixer — MIT

These tools are not part of the application runtime shipped to end users.

## Demo artwork

The demo landscape artwork used in screenshots and the screenshot capture
script is generated specifically for this project (no third-party photography)
and is released under CC0-1.0. Application UI screenshots remain subject to the
project's MIT license for the UI itself.
