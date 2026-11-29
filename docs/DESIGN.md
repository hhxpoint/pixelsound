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
3. **Earned color.** The iris accent marks primary actions and active state.
   Image tools use warm coral, audio tools use aqua. Semantic colors are
   reserved for status.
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
| `--c-canvas` | `#07080B` | app background |
| `--c-surface` | `#0D0F15` | cards, inspector |
| `--c-raised` | `#131620` | buttons, chips |
| `--c-sunken` | `#050609` | wells, inputs |
| `--c-line` | `#272B38` | borders |
| `--c-stripe` | `#1C1F2A` | tracks, separators |
| `--c-ink` | `#ECEEF4` | primary text |
| `--c-muted` | `#98A0B3` | secondary text |
| `--c-faint` | `#636B7C` | metadata |
| `--c-accent` | `#7C6CFF` | primary actions, active state |
| `--c-image` | `#FF8A66` | image module |
| `--c-audio` | `#5EEAD4` | audio module |
| `--c-pos` | `#4ADE80` | completed |
| `--c-warn` | `#FBBF24` | caution |
| `--c-neg` | `#F87171` | errors, destructive |

Ambient background: three large radial washes (iris, aqua, coral) plus a 5%
noise layer. Never use pure black or pure white text.

### Light (Porcelain)

| Token | Value |
| --- | --- |
| `canvas` | `#F4F5F8` |
| `surface` | `#FFFFFF` |
| `raised` | `#F9FAFC` |
| `sunken` | `#EBEDF2` |
| `line` | `#DBDFE8` |
| `ink` | `#181B24` |
| `muted` | `#5F6778` |
| `faint` | `#8B92A0` |
| `accent` | `#6552F5` |
| `image` | `#D85B33` |
| `audio` | `#0D9488` |

Light mode keeps the same geometry and hierarchy; shadows become softer and
the ambient washes are reduced.

## 4. Typography

| Role | Family | Notes |
| --- | --- | --- |
| Display / page titles | Space Grotesk Variable | tracking −0.03 to −0.045em |
| UI / body | Inter Variable | 10–28 px, cv02/cv03/cv04/cv11 features |
| Data / metadata | JetBrains Mono Variable | tabular numerals, uppercase tokens |

Scale:

- Page title: 28 px / 600
- Studio header: 20 px / 600
- Card title: 12.5–13 px / 600
- Body: 12–13 px / 400
- Metadata: 8.5–10.5 px / 400 mono
- Eyebrow: 10 px / 600, tracking 0.18em, uppercase

Chinese falls back to the system CJK face, with slightly looser line heights.
Never set English copy in a CJK display face or vice versa.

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
  and an iris focus ring.
- Glass is used only for floating layers (command palette, toasts), not for
  large content areas.
- The checkerboard canvas is a deliberate dark checker, not a bright Photoshop
  gray, so images remain the brightest object on screen.

Recurring components: primary/secondary/ghost/danger buttons, icon buttons with
tooltips, segmented controls, sliders with mono value readouts, switches,
tabs with an iris underline, status badges, progress bars and empty states.

## 7. Motion

- Page entry: 340 ms `cubic-bezier(0.22, 1, 0.36, 1)`, 7 px rise + fade.
- Buttons: 140 ms press scale to 0.975.
- Sliders: 150 ms thumb scale.
- Job progress: 300 ms width easing; 110 ms IPC throttling.
- Command palette: 140 ms pop-in.
- Hero art floats ±6 px over 7 s, once.
- All motion respects `prefers-reduced-motion`.

Motion should confirm a state change, never delay work.

## 8. Screen notes

### Home

- Editorial hero with product promise, two CTAs and a CSS/SVG composition of an
  image card + waveform card.
- Real stats from history; recent activity and a privacy/quality card.
- Tool cards use numbered indexes and module accents.

### Image Studio

- File identity row, transform toolbar, checkerboard canvas, 344 px inspector.
- The image is the visual anchor; inspector tabs keep one mental axis at a time.
- Watermark renders on the canvas so users see exact placement.
- Rendering status is a small chip, never a blocking spinner.
- Crop is a focused full-window mode with dimming, thirds, aspect chips and
  live pixel dimensions.

### Batch Convert

- A dense file list on the left, one recipe on the right.
- Presets are one click; all edits share a single output recipe.
- The start button states the file count.

### Audio Studio

- Three-part hierarchy: file rail, waveform/player, output recipe.
- Waveform is aqua; trim region is a brighter aqua with dimmed shoulders.
- Numeric start/end fields mirror the handles.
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
