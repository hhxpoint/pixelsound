# Design system

Pixelsound is a quiet precision tool. The interface should feel like a
well-machined instrument: dark, calm, dense where it matters, and free of
dashboard theatre. This document records the visual and interaction system so
future changes stay coherent.

## 1. Principles

1. **Work first, chrome last.** Navigation and window chrome recede; the canvas,
   waveform and files dominate.
2. **Quiet contrast.** Depth comes from layered near-black surfaces, hairlines
   and soft ambient light — not from loud gradients everywhere.
3. **Earned color.** The machined-brass accent marks primary actions and
   active state, like brass fittings on an optical bench. Image tools use
   warm coral, audio tools use aqua. Semantic colors are reserved for status.
4. **Precision cues.** Monospace metadata, tabular numerals, pixel dimensions,
   percentages and timecodes are first-class.
5. **No fake data.** The home screen only reports real history. Empty states are
   honest and actionable.
6. **Bilingual by construction.** Chinese and English are designed together,
   not retrofitted.

## 2. Brand

- **Name**: Pixelsound — pixels + sound.
- **Mark**: a dark rounded tile with five waveform bars in an iris→aqua gradient
  and one coral pixel dot. It reads at 16 px and scales to the application icon.
- **Wordmark**: Space Grotesk, tight tracking, paired with a small `STUDIO`
  monospace badge.
- **Tone**: precise, quiet, confident; technical without being cold.
- **Tagline**: “Precision tools for pixels & sound.”

Assets live in `build/icon.svg` (source), `build/icon.png` (1024) and
`build/icon.ico` (Windows installer).

## 3. Color tokens

All colors are RGB triplets in CSS variables so Tailwind opacity modifiers work
consistently. Dark is the default; `.light` overrides the tokens.

### Dark (Obsidian)

| Token | Value | Use |
| --- | --- | --- |
| `--c-canvas` | `#0B0C0E` | app background |
| `--c-surface` | `#121317` | cards, inspector |
| `--c-raised` | `#181A1F` | buttons, chips |
| `--c-sunken` | `#08090B` | wells, inputs |
| `--c-line` | `#282B33` | borders |
| `--c-stripe` | `#1B1D23` | tracks, separators |
| `--c-ink` | `#F2F1EC` | primary text |
| `--c-muted` | `#A8AAB4` | secondary text |
| `--c-faint` | `#848894` | metadata |
| `--c-accent` | `#D9A45B` | primary actions, active state, brass |
| `--c-image` | `#E8835F` | image module |
| `--c-audio` | `#4FD1C5` | audio module |
| `--c-pos` | `#62CF8B` | completed |
| `--c-warn` | `#E3B34B` | caution |
| `--c-neg` | `#F06E6E` | errors, destructive |

Ambient surfaces stay quiet and matte: hairline borders, subtle warm radial
wash on the hero card, and restrained shadows rather than neon gradients.

### Light (Porcelain)

| Token | Value |
| --- | --- |
| `canvas` | `#F4F3EE` |
| `surface` | `#FCFBF8` |
| `raised` | `#F7F6F1` |
| `sunken` | `#EAE8E0` |
| `line` | `#DBD9CF` |
| `ink` | `#1B1C20` |
| `muted` | `#545863` |
| `faint` | `#6E737F` |
| `accent` | `#9A6212` |
| `image` | `#C24E2B` |
| `audio` | `#0C7C70` |

Light mode keeps the same geometry and hierarchy on warm porcelain paper;
brass deepens to `#9A6212` for AA contrast and shadows soften.

## 4. Typography

Fonts are self-hosted through `@fontsource` packages bundled by Vite at build
time — no Google Fonts CDN, no network dependency offline.

| Role | Family | Notes |
| --- | --- | --- |
| Hero display (EN) | Instrument Serif | serif editorial headline (`font-serif-display`) |
| Page titles / CJK hero / wordmark | Space Grotesk Variable | tight tracking (−0.02 to −0.045em) |
| UI / body | Inter Variable | 10–28 px, cv02/cv03/cv04/cv11 features |
| Data / metadata / HUD | JetBrains Mono Variable | tabular numerals, uppercase tokens |

Scale:

- Page title: 28 px / 600
- Hero display: 32–36 px (EN Instrument Serif) or 32–36 px Space Grotesk (ZH)
- Studio header: 20 px / 600
- Card title: 12.5–13 px / 600
- Body: 12–13 px / 400
- Metadata / HUD / chips: 10–11 px mono (**no text below 10 px anywhere**)
- Eyebrow: 10 px / 600, tracking 0.18em, uppercase

Chinese falls back to Microsoft YaHei UI / PingFang SC with slightly looser
line heights. Never set Chinese copy in a Latin-only display face or vice
versa.

## 5. Layout

| Region | Size |
| --- | --- |
| Title bar | 46 px |
| Sidebar | 236 px |
| Studio inspector | 344 px |
| Audio file rail | 278 px |
| Page max width | 1320 px, 36 px gutters |
| Crop modal | full window, 58 px header, 64 px footer |

The window is frameless; the title bar is a drag region with custom window
controls on the right. Pages are keep-alive: switching modules preserves scroll,
files, recipes and unsaved work. Active pages animate in with a 7 px rise over
340 ms.

## 6. Surfaces & elevation

- Panels use a 14–18 px radius, 1 px `line/70` border, a 1 px inner highlight
  and a deep but restrained shadow.
- Inputs and wells use the sunken surface with a border that brightens on hover
  and a brass focus ring.
- Glass is used only for floating layers (command palette, toasts), not for
  large content areas.
- The checkerboard canvas is a deliberate dark checker, not a bright Photoshop
  gray, so images remain the brightest object on screen.

Recurring components: primary/secondary/ghost/danger buttons, icon buttons with
tooltips, segmented controls, sliders with mono value readouts, switches,
tabs with a brass underline, status badges, progress bars and empty states.

## 7. Motion

- Page entry: 340 ms `cubic-bezier(0.22, 1, 0.36, 1)`, 7 px rise + fade.
- Buttons: 140 ms press scale to 0.975.
- Sliders: 150 ms thumb scale.
- Job progress: 300 ms width easing; 110 ms IPC throttling.
- Command palette: 140 ms pop-in.
- Home optical bench: WebGL canvas cross-fades in over 500 ms after the first
  frame is drawn, replacing the SVG blueprint. Prism yaw drifts gently
  (±0.055 rad sine sway plus pointer parallax) within a non-TIR safe range.
- All motion respects `prefers-reduced-motion` (optical bench renders a
  single static frame and holds no rAF loop).

Motion should confirm a state change, never delay work.

## 8. Screen notes

### Home

- Editorial hero with product promise, two CTAs and the **OpticalBench3D**
  WebGL instrument on the right: collimator, brass rotary stage, flint prism
  and a continuous Newton spectrum fan on the breadboard.
- Four corner HUD chips (IOR and incidence angle from the real trace, module
  label, real image/audio concurrency from settings, spectral swatches) sit
  in the `inset-3` margin clear of the optical path.
- Real stats from history; recent activity and a privacy/quality card.
- Tool cards use numbered indexes and module accents.

### Image Studio

- File identity row with undo/redo/reset and `Send to batch`; compact
  transform toolbar (`After` / `Before` / `Split` segmented control, Space
  chip, zoom/fit) with no horizontal overflow down to 1120 px width.
- Draggable split wipe between original and retouched preview; holding Space
  shows the original (`Before · Space` badge).
- RGB histogram above tone controls; tone labels reset to default on
  double-click; watermark sliders span full width.
- Right inspector with `Adjust` / `Filters` / `Watermark` / `Export` tabs,
  custom preset save/apply/delete row, and a persistent bottom export bar
  (output summary, `Export image` primary button, destination path).
- Watermark renders on the canvas so users see exact placement.
- Rendering status is a small chip, never a blocking spinner.
- Crop is a focused full-window mode with dimming, thirds, aspect chips and
  live pixel dimensions.

### Batch Convert

- A dense file list on the left, one output recipe on the right.
- `Apply studio retouch` toggle with source selector and recipe chip summary
  applies an Image Studio retouch template to the batch; the template is
  preserved when switching Web/Social/Thumbnails/Archive presets.
- Inline card on empty/loaded lists confirms an attached studio recipe.
- Presets are one click; batch format/quality/resize still govern encoding.
- The start button states the file count.

### Audio Studio

- Three-part hierarchy: file rail (272–278 px), waveform/player, 344 px
  output recipe inspector, plus a sticky bottom conversion bar.
- Waveform is aqua; trim region is a brighter aqua with dimmed shoulders and
  draggable amber trim handles.
- 1×/2×/4×/8× zoom buttons with minimap viewport panning and time ruler.
- Numeric start/end fields mirror the handles (≥ 65 px wide at 1120 px window
  width) with fine-step `−`/`+` buttons and `Set start` / `Set end`.
- `Loop` repeats playback inside the trim region; custom audio presets sit
  below built-in Podcast/Streaming/Lossless/Voice presets.
- Opus reveals a 48 kHz note instead of hiding the constraint.

### Queue & History

- Queue rows show kind, recipe, status, live progress and one contextual action.
- History is a compact archive table, filterable by type and searchable.
- Failure text is shown inline in a restrained negative tint, never a modal.

## 9. Accessibility

- All controls are keyboard reachable; focus-visible uses a two-layer ring.
- Icon-only controls have `aria-label` and tooltips.
- Switches use Radix semantics; sliders expose keyboard arrows.
- Text contrast targets AA on surfaces; metadata is intentionally secondary but
  never the only indicator of state.
- Statuses pair color with icon and text.
- Reduced motion is respected.
- Modals close with Escape; crop applies with Enter.

## 10. Voice & copy

- Short, declarative, technically accurate.
- No exclamation marks, no growth-hack language, no fake praise.
- Empty states explain the next action.
- Errors name the failed thing and keep the source safe.
- The Chinese interface is written natively, not translated word-for-word.

## 11. Deliberate omissions

- No drop shadows on text.
- No rainbow gradients across whole panels.
- No dashboard charts that do not reflect real data.
- No auto-playing tours or newsletter prompts.
- No decorative animation on the canvas while editing.
