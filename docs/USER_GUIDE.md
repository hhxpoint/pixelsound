# User guide

Pixelsound is a local Windows studio for image retouching and audio
conversion. This guide walks through the shipped v0.1.0 experience. Interface
screenshots use the English interface; the app is fully bilingual (中文 /
English) and remembers your choice.

## 1. Install & first launch

1. Download `Pixelsound-0.1.0-Setup.exe` or the portable build from
   [GitHub Releases](https://github.com/hhxpoint/pixelsound/releases/latest).
2. Verify the SHA-256 checksum published with the release.
3. Run the app. The installer is per-user and does not require admin rights.
4. The build is unsigned; SmartScreen may warn until a signed release exists.

First launch starts on **Home**. All processing is local. Settings and history
live in `%APPDATA%\Pixelsound`.

## 2. Global controls

- **Title bar** — drag to move, double-click the left side to maximize. The
  search control opens the command palette. Window controls are at the right.
- **Command palette** — `Ctrl K`; search navigation and actions, arrow keys to
  select, `Enter` to run, `Esc` to close.
- **Sidebar** — Home, Image Studio, Batch Convert, Audio Studio, Queue, History,
  Settings. The queue badge shows active work.
- **Language / theme / GitHub** — bottom of the sidebar.
- **Pages stay alive.** Switching modules preserves your open image, queued
  files, waveform selection and scroll position.

### Keyboard shortcuts

| Shortcut | Action |
| --- | --- |
| `Ctrl K` | Command palette |
| `Ctrl O` | Open a file for the current module |
| `Ctrl ,` | Settings |
| `Ctrl 1…7` | Switch modules (Home → Settings) |
| `Ctrl Z` / `Ctrl Shift Z` | Undo / redo image edits |
| `Ctrl Y` | Redo image edits |
| `Esc` | Close palette / crop |
| `Enter` | Apply crop |

## 3. Image Studio

![Image Studio](screenshots/image-studio.png)

### Open & import

- Click **Open image** or drop a single image onto the page.
- Supported input includes JPEG, PNG, WebP, AVIF, TIFF, GIF and BMP. HEIC/HEIF
  works only if the bundled image engine can decode it.
- Dropping multiple images opens the first and suggests **Batch Convert**.
- Opening a new file replaces the current recipe; nothing is written to disk.

### Frame

Use the toolbar:

- **Crop** opens the focused crop view.
- Rotate left/right in 90° steps; flip horizontally or vertically.
- `Compare` shows a neutral version with the same framing; click again to
  return.
- Zoom uses **Fit** or numeric 25–400%. Click the percentage between the minus
  and plus buttons to toggle Fit/100%.

Crops and flips are remapped when the orientation changes, so your selection
follows the pixels.

### Crop view

![Crop](screenshots/crop.png)

- Drag the handles or move the selection inside the image.
- Aspect chips: Free, Original, 1:1, 4:5, 3:2, 16:9, 9:16.
- The thirds grid and pixel readout help compose.
- `Apply crop` stores the normalized crop in the recipe; `Reset` returns to the
  full image; `Esc` cancels.
- The original file is untouched.

### Adjust

Five sliders: Brightness, Contrast, Saturation, Warmth and Sharpen. Each value
is discrete and previewed against a downscaled proxy. The **Effect** control
offers None, Mono and Sepia. Use the small **Reset** in the section header to
return tonal adjustments to zero.

### Filters

Eight live filter previews: Original, Vivid, Cinema, Warm, Cool, Film, Noir and
Sepia. Applying a filter replaces the current tonal adjustment values with that
recipe; individual sliders can then fine-tune it.

### Watermark

![Image Studio watermark](screenshots/image-studio.png)

- Toggle **Enable watermark**.
- Enter up to four lines of text.
- Choose one of nine positions.
- Adjust font size (percentage of width), opacity, margin and color.
- Pick **Plain** for text with a subtle legibility stroke, or **Badge** for a
  translucent plate behind the text.
- The watermark is rendered on the canvas at the same relative position and
  scaled to full resolution on export.

### Export

The Export tab has:

| Setting | Notes |
| --- | --- |
| Format | JPEG, PNG, WebP, AVIF, TIFF |
| Quality | 40–100 for lossy formats and TIFF; PNG is lossless |
| Resize | None, Long edge (px) or Percent (10–300%) |
| Strip metadata | Removes EXIF, GPS and camera fields (on by default) |
| File name | Token pattern with live preview |
| Output folder | Default (source folder or Settings destination) or a chosen folder |

Name tokens:

| Token | Result |
| --- | --- |
| `{name}` | source file stem |
| `{format}` | output extension |
| `{date}` | local `YYYY-MM-DD` |
| `{time}` | local `HHMMSS` |
| `{index}` | queue slot (1-based) |

Output never overwrites a file. Existing names get `-1`, `-2`, … suffixes.
Export goes through the queue; progress and a **Reveal** action appear in the
tab, then in Queue/History.

### Undo & safety

- Edits are recipes; the original bytes are read only on preview/export.
- Undo history covers tonal edits (coalesced while dragging), filters,
  transforms, crops and watermark changes.
- If you close during active jobs and the setting is enabled, the app asks for
  confirmation.

## 4. Batch Convert

![Batch Convert](screenshots/batch.png)

1. Add images via **Add images**, the toolbar, or drag & drop.
2. Review count, dimensions and total size. Remove individual rows or clear all.
3. Choose a preset (Web, Social, Thumbnails, Archive) or set:
   - output format and extension;
   - quality (lossy formats);
   - resize mode: none, long edge, or percentage;
   - metadata stripping;
   - filename pattern and output folder.
4. **Start conversion** enqueues one job per image and opens the queue.

Batch conversion applies format, resize, quality and metadata settings — not
crop, color, filters or watermark. Use Image Studio for retouching. Duplicate
paths are ignored; unsupported files are skipped.

## 5. Audio Studio

![Audio Studio](screenshots/audio-studio.png)

### Add & inspect

- Add audio or video files; video containers are accepted for audio extraction.
- The left rail lists files, durations and trim state.
- Selecting a file creates a proxy and waveform in the background.
- Header chips show codec, sample rate, channels, bitrate, size and tags.

### Playback & trim

- Use the aqua play/pause button. Seeking is available by clicking the waveform.
- Drag the two trim handles, or type Start/End times.
- Outside the selection is shaded; the duration field shows the resulting
  segment.
- Playback stops at the trim end; starting outside the range jumps to the trim
  start.
- **Full track** clears the trim.

The proxy is only for preview. Exports use the original audio and exact trim
values.

### Output settings

Presets: **Podcast** (MP3 192 kbps, mono, 44.1 kHz, normalized),
**Streaming** (M4A 256 kbps, stereo, 48 kHz), **Lossless** (FLAC maximum) and
**Voice** (Opus 96 kbps, mono, 48 kHz, normalized).

| Setting | Values |
| --- | --- |
| Format | MP3, M4A/AAC, WAV, FLAC, OGG Vorbis, Opus, AIFF |
| Bitrate | Format-specific, 64–320 kbps |
| Bit depth | WAV/AIFF: 16 or 24-bit |
| Compression | FLAC: Fast / Balanced / Maximum |
| Sample rate | Keep, 44.1, 48, 96 kHz (Opus is constrained to 48 kHz) |
| Channels | Keep, mono, stereo |
| Normalize | Loudness normalization to −16 LUFS |
| Gain | −24 to +24 dB |
| Strip metadata | Remove tags instead of copying them |
| Naming / folder | Same token system as images |

**Start conversion** enqueues all files with their individual trims and the
shared output recipe.

## 6. Queue

![Queue](screenshots/queue.png)

![Live queue progress](screenshots/queue-active.png)

- Tabs: All, Active, Finished; counts update live.
- Rows show source, recipe (format/bitrate/resize/watermark/normalization),
  status and progress.
- Cancel queued/running jobs with the X action. Canceled outputs are removed.
- Retry failed or canceled jobs with the same settings.
- Reveal completed outputs in Explorer.
- **Clear finished** removes completed/failed/canceled rows without touching
  files.

Taskbar progress reflects active jobs. Completion notifications aggregate into
one message after a batch becomes idle.

## 7. History

![History](screenshots/history.png)

- Every completed or failed job is recorded with source/output paths, format,
  size and time.
- Search by file name, format, detail or path.
- Filter All / Images / Audio.
- Reveal outputs or delete individual entries. **Clear history** does not delete
  files.
- Up to 500 entries are retained.

## 8. Settings

![Settings](screenshots/settings.png)

- **Appearance** — Dark, Light or System.
- **Language & region** — Auto (system), 中文 or English; changes immediately.
- **Output behavior** — same folder as source or a custom default; notifications,
  reveal-on-finish, and quit confirmation.
- **Performance** — image workers (1–8) and audio workers (1–6). Changes apply
  to future work.
- **Storage** — open the app data folder or reset settings to defaults.
- **Keyboard shortcuts** — quick reference.
- **About** — version, engine versions, diagnostics copy, GitHub/license/notices
  links.

## 9. Troubleshooting

| Symptom | What to check |
| --- | --- |
| “Media engine not found” | Reinstall the app. Portable builds must be kept intact; do not delete the `resources` folder. |
| SmartScreen warning | The v0.1 build is unsigned. Verify the SHA-256 checksum from the release. |
| Video file rejected | The file may have no audio stream or use a container without a supported decoder. |
| Audio waveform fails | The file may be corrupt or have no duration metadata; try converting the source in another tool first. |
| Opus sample rate is 48 kHz | libopus does not support arbitrary rates; the app resamples automatically. |
| Output is not where expected | Check Settings → Default destination and the per-job folder field. |
| File skipped | The format may be unsupported or the image unreadable by the bundled engine. |
| Windows file remains busy | Antivirus/indexers can briefly lock freshly written files; retry once. |
| Missing Chinese text | Please open an issue with the screen and string; `npm run audit:i18n` should stay empty. |

## 10. Privacy

Pixelsound does not upload source media. Preview proxies and waveform peaks are
temporary local artifacts. History contains paths, not file contents. There is
no telemetry. The only outbound actions are explicit links you click (GitHub,
license pages).
