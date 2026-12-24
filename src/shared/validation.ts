import {
  AUDIO_FORMATS,
  AUDIO_INPUT_EXTENSIONS,
  IMAGE_FORMATS,
  IMAGE_INPUT_EXTENSIONS
} from './constants'
import type {
  AudioOutputOptions,
  AudioTrim,
  ImageBatchOptions,
  ImageFormat,
  ImageRecipe,
  WatermarkPosition
} from './types'

export function extensionOf(filePath: string): string {
  const clean = (typeof filePath === 'string' ? filePath : '').split(/[?#]/)[0]
  const idx = clean.lastIndexOf('.')
  const slash = Math.max(clean.lastIndexOf('/'), clean.lastIndexOf('\\'))
  return idx > slash ? clean.slice(idx + 1).toLowerCase() : ''
}

export function isSupportedImageInput(filePath: string): boolean {
  if (typeof filePath !== 'string' || !filePath) return false
  return (IMAGE_INPUT_EXTENSIONS as readonly string[]).includes(extensionOf(filePath))
}

export function isSupportedAudioInput(filePath: string): boolean {
  if (typeof filePath !== 'string' || !filePath) return false
  return (AUDIO_INPUT_EXTENSIONS as readonly string[]).includes(extensionOf(filePath))
}

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min
  return Math.min(max, Math.max(min, value))
}

function toFinite(value: unknown, fallback: number): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value)
    if (Number.isFinite(parsed)) return parsed
  }
  return fallback
}

function toBool(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

export function sanitizePattern(value: unknown, fallback = '{name}'): string {
  if (typeof value !== 'string') return fallback
  const trimmed = value.trim().slice(0, 180)
  return trimmed || fallback
}

export function sanitizeOutputDir(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed ? trimmed.slice(0, 1024) : null
}

export function sanitizeAudioTrim(value: unknown): AudioTrim | null {
  if (!isRecord(value)) return null
  const start = toFinite(value.start, Number.NaN)
  const end = toFinite(value.end, Number.NaN)
  if (!Number.isFinite(start) || !Number.isFinite(end)) return null
  const safeStart = Math.max(0, start)
  const safeEnd = Math.max(0, end)
  if (safeEnd - safeStart < 0.05) return null
  return { start: Math.round(safeStart * 1000) / 1000, end: Math.round(safeEnd * 1000) / 1000 }
}

export function sanitizePresetName(value: unknown, fallback = 'Custom preset'): string {
  if (typeof value !== 'string') return fallback
  const cleaned = value.replace(/\s+/g, ' ').trim().slice(0, 40)
  return cleaned || fallback
}

const VALID_POSITIONS: WatermarkPosition[] = [
  'top-left',
  'top-center',
  'top-right',
  'middle-left',
  'center',
  'middle-right',
  'bottom-left',
  'bottom-center',
  'bottom-right'
]

export function validateAudioOptions(input: AudioOutputOptions): AudioOutputOptions {
  if (!isRecord(input)) throw new Error('Invalid audio options payload')
  const options = input as unknown as AudioOutputOptions
  const spec = typeof options.format === 'string' ? AUDIO_FORMATS.find((f) => f.id === options.format) : undefined
  if (!spec) throw new Error(`Unsupported audio format: ${String(options.format)}`)
  const targetBitrate = toFinite(options.bitrate, spec.bitrates[0] ?? 192)
  const bitrate = spec.bitrates.length
    ? spec.bitrates.reduce((best, value) =>
        Math.abs(value - targetBitrate) < Math.abs(best - targetBitrate) ? value : best
      )
    : 192
  const bitDepth: 16 | 24 = toFinite(options.bitDepth, 16) === 24 ? 24 : 16
  const rawSampleRate = toFinite(options.sampleRate, Number.NaN)
  const sampleRate: AudioOutputOptions['sampleRate'] =
    options.sampleRate === 'keep' || [22050, 44100, 48000, 96000].includes(rawSampleRate)
      ? options.sampleRate === 'keep'
        ? 'keep'
        : (rawSampleRate as 22050 | 44100 | 48000 | 96000)
      : 'keep'
  return {
    format: spec.id,
    bitrate,
    bitDepth,
    sampleRate,
    channels: ['keep', 'mono', 'stereo'].includes(options.channels) ? options.channels : 'keep',
    normalize: toBool(options.normalize, false),
    gainDb: clamp(toFinite(options.gainDb, 0), -24, 24),
    flacCompression: ['fast', 'balanced', 'maximum'].includes(options.flacCompression)
      ? options.flacCompression
      : 'balanced',
    stripMetadata: toBool(options.stripMetadata, false),
    outputDir: sanitizeOutputDir(options.outputDir),
    pattern: sanitizePattern(options.pattern)
  }
}

export function validateImageBatchOptions(options: ImageBatchOptions): ImageBatchOptions {
  if (!isRecord(options)) throw new Error('Invalid batch options payload')
  const format = IMAGE_FORMATS.find((f) => f.id === options.format)
  if (!format) throw new Error(`Unsupported image format: ${String(options.format)}`)
  const result: ImageBatchOptions = {
    format: format.id,
    quality: clamp(Math.round(toFinite(options.quality, 88)), 40, 100),
    resizeMode: ['none', 'longEdge', 'percent'].includes(options.resizeMode)
      ? options.resizeMode
      : 'none',
    resizeValue: clamp(Math.round(toFinite(options.resizeValue, 2560)), 1, 32768),
    stripMetadata: toBool(options.stripMetadata, true),
    outputDir: sanitizeOutputDir(options.outputDir),
    pattern: sanitizePattern(options.pattern),
    recipe: null
  }
  if (options.recipe !== undefined && options.recipe !== null) {
    result.recipe = validateImageRecipe(options.recipe)
  }
  return result
}

export function validateImageRecipe(input: ImageRecipe): ImageRecipe {
  if (!isRecord(input)) throw new Error('Invalid image recipe payload')
  const recipe = input as unknown as ImageRecipe
  const rawFormat = isRecord(recipe.output) ? recipe.output.format : undefined
  const outputFormat: ImageFormat | undefined = IMAGE_FORMATS.find((f) => f.id === rawFormat)?.id
  if (!outputFormat) throw new Error(`Unsupported image format: ${String(rawFormat)}`)
  const rawOutput = recipe.output as ImageRecipe['output']

  const rawAdjust: Partial<ImageRecipe['adjust']> = isRecord(recipe.adjust) ? recipe.adjust : {}
  const sanitizeAdjust = (value: unknown): number => Math.round(clamp(toFinite(value, 0), -100, 100))

  const rawCrop = isRecord(recipe.crop) ? recipe.crop : null
  let crop: ImageRecipe['crop'] = null
  if (rawCrop) {
    const rawX = toFinite(rawCrop.x, Number.NaN)
    const rawY = toFinite(rawCrop.y, Number.NaN)
    const rawW = toFinite(rawCrop.w, Number.NaN)
    const rawH = toFinite(rawCrop.h, Number.NaN)
    if (Number.isFinite(rawX) && Number.isFinite(rawY) && Number.isFinite(rawW) && Number.isFinite(rawH)) {
      const round6 = (v: number): number => Math.round(v * 1e6) / 1e6
      const x = round6(clamp(rawX, 0, 0.999))
      const y = round6(clamp(rawY, 0, 0.999))
      crop = {
        x,
        y,
        w: round6(clamp(rawW, 0.001, 1 - x)),
        h: round6(clamp(rawH, 0.001, 1 - y))
      }
    }
  }

  const rawWatermark: Partial<ImageRecipe['watermark']> = isRecord(recipe.watermark) ? recipe.watermark : {}
  const defaultWatermark: ImageRecipe['watermark'] = {
    enabled: false,
    text: '',
    position: 'bottom-right',
    size: 3.2,
    opacity: 82,
    color: '#ffffff',
    margin: 3,
    style: 'plain'
  }
  const text = typeof rawWatermark.text === 'string' ? rawWatermark.text.slice(0, 160) : ''

  return {
    rotate: ([0, 90, 180, 270] as const).includes(recipe.rotate) ? recipe.rotate : 0,
    flipH: toBool(recipe.flipH, false),
    flipV: toBool(recipe.flipV, false),
    crop,
    adjust: {
      brightness: sanitizeAdjust(rawAdjust.brightness),
      contrast: sanitizeAdjust(rawAdjust.contrast),
      saturation: sanitizeAdjust(rawAdjust.saturation),
      temperature: sanitizeAdjust(rawAdjust.temperature),
      sharpen: Math.round(clamp(toFinite(rawAdjust.sharpen, 0), 0, 100))
    },
    effect: ['none', 'mono', 'sepia'].includes(recipe.effect) ? recipe.effect : 'none',
    watermark: {
      enabled: toBool(rawWatermark.enabled, defaultWatermark.enabled),
      text,
      position:
        rawWatermark.position && VALID_POSITIONS.includes(rawWatermark.position)
          ? rawWatermark.position
          : defaultWatermark.position,
      size: Math.round(clamp(toFinite(rawWatermark.size, 3.2), 1.5, 14) * 10) / 10,
      opacity: clamp(Math.round(toFinite(rawWatermark.opacity, 82)), 5, 100),
      margin: Math.round(clamp(toFinite(rawWatermark.margin, 3), 0, 10) * 10) / 10,
      color:
        typeof rawWatermark.color === 'string' && /^#[0-9a-f]{6}$/i.test(rawWatermark.color)
          ? rawWatermark.color
          : '#ffffff',
      style: rawWatermark.style === 'badge' ? 'badge' : 'plain'
    },
    output: {
      format: outputFormat,
      quality: clamp(Math.round(toFinite(rawOutput.quality, 90)), 40, 100),
      resizeMode: ['none', 'longEdge', 'percent'].includes(rawOutput.resizeMode)
        ? rawOutput.resizeMode
        : 'none',
      resizeValue: clamp(Math.round(toFinite(rawOutput.resizeValue, 2560)), 1, 32768),
      stripMetadata: toBool(rawOutput.stripMetadata, true)
    }
  }
}
