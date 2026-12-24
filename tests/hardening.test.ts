import { describe, expect, it } from 'vitest'
import { expandPattern, extensionFor, sanitizeFileStem } from '../src/shared/naming'
import {
  isSupportedAudioInput,
  isSupportedImageInput,
  sanitizeAudioTrim,
  sanitizeOutputDir,
  sanitizePattern,
  sanitizePresetName,
  validateAudioOptions,
  validateImageBatchOptions,
  validateImageRecipe
} from '../src/shared/validation'
import {
  MAX_CUSTOM_PRESETS,
  buildAudioPreset,
  buildImagePreset,
  parsePresetFile
} from '../src/shared/presets'
import { bitrateLabel, channelMode, sampleRateLabel } from '../src/shared/formatMedia'
import { computeHistogram, histogramAreaPath } from '../src/shared/histogram'
import {
  clampWaveformWindow,
  panWaveformWindow,
  visiblePeaks,
  waveformRulerTicks,
  windowFraction,
  zoomWaveformWindow
} from '../src/shared/waveformMath'
import {
  DEFAULT_AUDIO_OPTIONS,
  DEFAULT_IMAGE_BATCH_OPTIONS,
  DEFAULT_IMAGE_RECIPE
} from '../src/shared/constants'

describe('naming hardening', () => {
  it('neutralizes Windows reserved device names even with extensions', () => {
    expect(sanitizeFileStem('CON')).toBe('_CON')
    expect(sanitizeFileStem('con.txt')).toBe('_con.txt')
    expect(sanitizeFileStem('COM1')).toBe('_COM1')
    expect(sanitizeFileStem('lpt9.backup')).toBe('_lpt9.backup')
    expect(sanitizeFileStem('com10')).toBe('com10')
  })

  it('strips illegal characters, control chars and trailing dots/spaces', () => {
    expect(sanitizeFileStem('  a<b>:"/\\|?*c  ')).toBe('abc')
    expect(sanitizeFileStem('name.\u0000\u0007.')).toBe('name')
    expect(sanitizeFileStem('...')).toBe('untitled')
    expect(sanitizeFileStem('')).toBe('untitled')
    expect(sanitizeFileStem(null)).toBe('untitled')
    expect(sanitizeFileStem(42)).toBe('untitled')
    expect(sanitizeFileStem('x'.repeat(400)).length).toBeLessThanOrEqual(150)
  })

  it('does not leak prototype properties through pattern tokens', () => {
    expect(expandPattern('{constructor}', { name: 'shot', format: 'png' })).toBe('{constructor}')
    expect(expandPattern('{__proto__}-{name}', { name: 'shot', format: 'png' })).toBe('{__proto__}-shot')
  })

  it('expands index tokens and guards non-positive or non-finite indices', () => {
    expect(expandPattern('{name}_{index}_{format}', { name: 'a', format: 'jpg', index: 12 })).toBe('a_12_jpg')
    expect(expandPattern('{index}', { name: 'a', format: 'jpg', index: 0 })).toBe('1')
    expect(expandPattern('{index}', { name: 'a', format: 'jpg', index: -3 })).toBe('1')
    expect(expandPattern('{index}', { name: 'a', format: 'jpg', index: Number.NaN })).toBe('1')
    expect(expandPattern('', { name: 'a', format: 'jpg' })).toBe('a')
  })

  it('maps known extensions and strips prototype-polluted format names', () => {
    expect(extensionFor('jpeg')).toBe('jpg')
    expect(extensionFor('TIFF')).toBe('tiff')
    expect(extensionFor('__proto__')).toBe('proto')
    expect(extensionFor('constructor')).toBe('constructo')
    expect(extensionFor('')).toBe('bin')
  })
})

describe('validation hardening', () => {
  it('rejects prototype-polluted or unsupported formats', () => {
    expect(() => validateAudioOptions({ ...DEFAULT_AUDIO_OPTIONS, format: 'constructor' as never })).toThrow()
    expect(() => validateAudioOptions({ ...DEFAULT_AUDIO_OPTIONS, format: '__proto__' as never })).toThrow()
    expect(() => validateImageRecipe({ ...DEFAULT_IMAGE_RECIPE, output: { ...DEFAULT_IMAGE_RECIPE.output, format: 'toString' as never } })).toThrow()
    expect(() => validateImageRecipe(null as never)).toThrow()
  })

  it('rejects non-boolean truthy strings and NaN values', () => {
    const opts = validateAudioOptions({
      ...DEFAULT_AUDIO_OPTIONS,
      normalize: 'true' as never,
      stripMetadata: 1 as never,
      gainDb: Number.NaN,
      bitrate: 99999,
      sampleRate: '44100' as never
    })
    expect(opts.normalize).toBe(false)
    expect(opts.stripMetadata).toBe(false)
    expect(opts.gainDb).toBe(0)
    expect(opts.bitrate).toBe(320)
    expect(opts.sampleRate).toBe(44100)

    const batch = validateImageBatchOptions({
      ...DEFAULT_IMAGE_BATCH_OPTIONS,
      stripMetadata: 'false' as never,
      quality: 500
    })
    expect(batch.stripMetadata).toBe(true)
    expect(batch.quality).toBe(100)
  })

  it('clamps crop into bounds and drops malformed crop', () => {
    const recipe = validateImageRecipe({
      ...DEFAULT_IMAGE_RECIPE,
      crop: { x: 0.9, y: -0.2, w: 0.8, h: 0.5 }
    })
    expect(recipe.crop).toEqual({ x: 0.9, y: 0, w: 0.1, h: 0.5 })

    const partial = validateImageRecipe({
      ...DEFAULT_IMAGE_RECIPE,
      crop: { x: 0.1, y: Number.NaN, w: 0.5, h: 0.5 }
    })
    expect(partial.crop).toBeNull()
  })

  it('sanitizes watermark fields and drops unknown recipe fields', () => {
    const input = {
      ...DEFAULT_IMAGE_RECIPE,
      extraField: 'smuggled',
      watermark: {
        ...DEFAULT_IMAGE_RECIPE.watermark,
        text: 123 as never,
        color: 'red',
        size: 99,
        opacity: 1,
        style: 'fancy' as never
      }
    } as never
    const recipe = validateImageRecipe(input) as unknown as Record<string, unknown>
    expect('extraField' in recipe).toBe(false)
    const wm = recipe.watermark as Record<string, unknown>
    expect(wm.text).toBe('')
    expect(wm.color).toBe('#ffffff')
    expect(wm.size).toBe(14)
    expect(wm.opacity).toBe(5)
    expect(wm.style).toBe('plain')
  })

  it('validates input extensions against directory dots and null bytes', () => {
    expect(isSupportedImageInput('C:/dir.name/photo.JPG')).toBe(true)
    expect(isSupportedImageInput('C:/dir.jpg/readme')).toBe(false)
    expect(isSupportedAudioInput('C:/a/b.MP3')).toBe(true)
    expect(isSupportedAudioInput('C:/a.mp3/file')).toBe(false)
    expect(isSupportedImageInput(undefined as never)).toBe(false)
    expect(isSupportedAudioInput(null as never)).toBe(false)
  })

  it('sanitizes trims, patterns, dirs and preset names', () => {
    expect(sanitizeAudioTrim({ start: 5, end: 5.01 })).toBeNull()
    expect(sanitizeAudioTrim({ start: -2, end: 3.12345 })).toEqual({ start: 0, end: 3.123 })
    expect(sanitizeAudioTrim('bad')).toBeNull()
    expect(sanitizePattern('   ')).toBe('{name}')
    expect(sanitizePattern(null)).toBe('{name}')
    expect(sanitizeOutputDir('   ')).toBeNull()
    expect(sanitizeOutputDir(' C:/out ')).toBe('C:/out')
    expect(sanitizePresetName('   ')).toBe('Custom preset')
    expect(sanitizePresetName('  My   Preset  ')).toBe('My Preset')
  })
})

describe('custom preset logic', () => {
  let seq = 0
  const genId = (): string => `gen-${++seq}`

  it('creates, updates preserving createdAt, and enforces cap', () => {
    const first = buildImagePreset(
      { name: 'Portrait', recipe: DEFAULT_IMAGE_RECIPE },
      [],
      1000,
      genId
    )
    expect(first).toMatchObject({ id: 'gen-1', name: 'Portrait', createdAt: 1000, updatedAt: 1000 })

    const updated = buildImagePreset(
      { id: first.id, name: 'Portrait v2', recipe: DEFAULT_IMAGE_RECIPE },
      [first],
      2000,
      genId
    )
    expect(updated.createdAt).toBe(1000)
    expect(updated.updatedAt).toBe(2000)
    expect(updated.name).toBe('Portrait v2')

    const full = Array.from({ length: MAX_CUSTOM_PRESETS }, (_, i) => ({
      ...first,
      id: `p-${i}`
    }))
    expect(() =>
      buildAudioPreset(
        { name: 'Overflow', options: DEFAULT_AUDIO_OPTIONS },
        full.map((item) => ({
          id: item.id,
          name: item.name,
          createdAt: item.createdAt,
          updatedAt: item.updatedAt,
          options: DEFAULT_AUDIO_OPTIONS
        })),
        3000,
        genId
      )
    ).toThrow(/50/)
  })

  it('recovers valid presets from a corrupted or hostile JSON file', () => {
    const good = buildImagePreset(
      { name: 'Good', recipe: DEFAULT_IMAGE_RECIPE },
      [],
      100,
      genId
    )
    const parsed = parsePresetFile({
      image: [
        good,
        { ...good, id: good.id },
        { id: 'bad', name: 'Bad', recipe: { output: { format: 'exe' } } },
        null,
        'nope',
        { noId: true }
      ],
      audio: [
        { id: 'a1', name: 'Audio', options: DEFAULT_AUDIO_OPTIONS, createdAt: 5, updatedAt: 6 },
        { id: 'a2', name: 'Bad audio', options: { format: 'wav2' } }
      ]
    })
    expect(parsed.image).toHaveLength(1)
    expect(parsed.image[0].id).toBe(good.id)
    expect(parsed.audio).toHaveLength(1)
    expect(parsePresetFile(null)).toEqual({ image: [], audio: [] })
    expect(parsePresetFile([1, 2])).toEqual({ image: [], audio: [] })
  })
})

describe('media label helpers', () => {
  it('formats sample rates, channels and bitrates cleanly', () => {
    expect(sampleRateLabel(44100)).toBe('44.1 kHz')
    expect(sampleRateLabel(48000)).toBe('48 kHz')
    expect(sampleRateLabel(800)).toBe('800 Hz')
    expect(sampleRateLabel(null)).toBe('—')
    expect(sampleRateLabel(0)).toBe('—')

    expect(channelMode(1)).toBe('mono')
    expect(channelMode(2)).toBe('stereo')
    expect(channelMode(6)).toBe('multi')
    expect(channelMode(0)).toBe('unknown')
    expect(channelMode(null)).toBe('unknown')

    expect(bitrateLabel(192)).toBe('192 kbps')
    expect(bitrateLabel(null)).toBe('—')
  })
})

describe('histogram helpers', () => {
  it('weights by alpha, ignores fully transparent pixels and normalizes', () => {
    // 4 pixels: opaque black, opaque red (255,0,0), transparent white, half-alpha green
    const rgba = [
      0, 0, 0, 255,
      255, 0, 0, 255,
      255, 255, 255, 0,
      0, 255, 0, 128
    ]
    const hist = computeHistogram(rgba, 64)
    expect(hist.bins).toBe(64)
    // Channels share a single global scale so relative heights are preserved.
    expect(Math.max(...hist.r, ...hist.g, ...hist.b)).toBe(1)
    for (const channel of [hist.r, hist.g, hist.b]) {
      expect(channel.every((v) => v >= 0 && v <= 1)).toBe(true)
    }
    const withoutTransparent = computeHistogram([0, 0, 0, 255, 255, 0, 0, 255, 0, 255, 0, 128], 64)
    expect(hist).toEqual(withoutTransparent)
    expect(hist.g[63]).toBeGreaterThan(0)
    expect(hist.g[63]).toBeLessThan(hist.g[0])

    const empty = computeHistogram([0, 0, 0, 0], 32)
    expect(empty.bins).toBe(32)
    expect(Math.max(...empty.r)).toBe(0)
  })

  it('produces a closed SVG path and clamps bins into 8..256', () => {
    const d = histogramAreaPath([0, 0.5, 1], 300, 100)
    expect(d.startsWith('M0 100.00')).toBe(true)
    expect(d.endsWith('Z')).toBe(true)
    expect(computeHistogram([], 2).bins).toBe(8)
    expect(computeHistogram([], 999).bins).toBe(256)
  })
})

describe('waveform window math', () => {
  it('clamps windows to duration and minimum span', () => {
    expect(clampWaveformWindow({ start: -10, end: 500 }, 100, 2)).toEqual({ start: 0, end: 100 })
    expect(clampWaveformWindow({ start: 95, end: 96 }, 100, 10)).toEqual({ start: 90, end: 100 })
    expect(clampWaveformWindow({ start: 2, end: 12 }, 100, 10)).toEqual({ start: 2, end: 12 })
  })

  it('zooms around an anchor ratio and pans without leaving bounds', () => {
    const zoomed = zoomWaveformWindow({ start: 0, end: 100 }, 100, 4, 0.5, 1)
    expect(zoomed.end - zoomed.start).toBeCloseTo(25, 5)
    expect((zoomed.start + zoomed.end) / 2).toBeCloseTo(50, 5)

    const zoomedEdge = zoomWaveformWindow({ start: 0, end: 100 }, 100, 4, 1, 1)
    expect(zoomedEdge.end).toBe(100)

    expect(panWaveformWindow(zoomed, 100, -100)).toEqual({ start: 0, end: 25 })
    expect(panWaveformWindow(zoomed, 100, 500)).toEqual({ start: 75, end: 100 })

    const fraction = windowFraction({ start: 25, end: 50 }, 100)
    expect(fraction.startRatio).toBe(0.25)
    expect(fraction.endRatio).toBe(0.5)
  })

  it('aggregates max peak per bar in the visible window and builds ticks', () => {
    const peaks = Array.from({ length: 100 }, (_, i) => (i >= 50 ? 1 : 0.2))
    const rightHalf = visiblePeaks(peaks, 100, { start: 50, end: 100 }, 10)
    expect(rightHalf.every((v) => v === 1)).toBe(true)
    const leftHalf = visiblePeaks(peaks, 100, { start: 0, end: 50 }, 10)
    expect(leftHalf.every((v) => Math.abs(v - 0.2) < 1e-6)).toBe(true)

    const ticks = waveformRulerTicks({ start: 10, end: 20 }, 5)
    expect(ticks).toEqual([10, 12, 14, 16, 18, 20])
  })
})
