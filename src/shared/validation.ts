import {
  AUDIO_FORMATS,
  AUDIO_INPUT_EXTENSIONS,
  IMAGE_FORMATS,
  IMAGE_INPUT_EXTENSIONS
} from './constants'
import type {
  AudioOutputOptions,
  ImageBatchOptions,
  ImageRecipe,
  WatermarkPosition
} from './types'

export function extensionOf(filePath: string): string {
  const clean = filePath.split(/[?#]/)[0]
  const idx = clean.lastIndexOf('.')
  return idx >= 0 ? clean.slice(idx + 1).toLowerCase() : ''
}

export function isSupportedImageInput(filePath: string): boolean {
  return (IMAGE_INPUT_EXTENSIONS as readonly string[]).includes(extensionOf(filePath))
}

export function isSupportedAudioInput(filePath: string): boolean {
  return (AUDIO_INPUT_EXTENSIONS as readonly string[]).includes(extensionOf(filePath))
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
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

export function validateAudioOptions(options: AudioOutputOptions): AudioOutputOptions {
  const spec = AUDIO_FORMATS.find((f) => f.id === options.format)
  if (!spec) throw new Error(`Unsupported audio format: ${options.format}`)
  const bitrate = spec.bitrates.length
    ? spec.bitrates.reduce((best, value) =>
        Math.abs(value - options.bitrate) < Math.abs(best - options.bitrate) ? value : best
      )
    : 192
  return {
    ...options,
    bitrate,
    bitDepth: options.bitDepth === 24 ? 24 : 16,
    sampleRate: (['keep', 22050, 44100, 48000, 96000] as unknown[]).includes(options.sampleRate)
      ? options.sampleRate
      : 'keep',
    channels: ['keep', 'mono', 'stereo'].includes(options.channels) ? options.channels : 'keep',
    gainDb: clamp(Number(options.gainDb) || 0, -24, 24),
    flacCompression: ['fast', 'balanced', 'maximum'].includes(options.flacCompression)
      ? options.flacCompression
      : 'balanced',
    pattern: options.pattern.trim() || '{name}'
  }
}

export function validateImageBatchOptions(options: ImageBatchOptions): ImageBatchOptions {
  if (!IMAGE_FORMATS.some((f) => f.id === options.format)) {
    throw new Error(`Unsupported image format: ${options.format}`)
  }
  return {
    ...options,
    quality: clamp(Math.round(options.quality), 40, 100),
    resizeMode: ['none', 'longEdge', 'percent'].includes(options.resizeMode)
      ? options.resizeMode
      : 'none',
    resizeValue: Math.max(1, Math.round(options.resizeValue)),
    pattern: options.pattern.trim() || '{name}'
  }
}

export function validateImageRecipe(recipe: ImageRecipe): ImageRecipe {
  const adjust = recipe.adjust
  const sanitizeNumber = (value: number, min: number, max: number): number =>
    clamp(Math.round(Number(value) || 0), min, max)
  const crop = recipe.crop
    ? {
        x: clamp(recipe.crop.x, 0, 1),
        y: clamp(recipe.crop.y, 0, 1),
        w: clamp(recipe.crop.w, 0.001, 1),
        h: clamp(recipe.crop.h, 0.001, 1)
      }
    : null
  if (crop) {
    crop.w = Math.min(crop.w, 1 - crop.x)
    crop.h = Math.min(crop.h, 1 - crop.y)
  }
  return {
    ...recipe,
    rotate: ([0, 90, 180, 270] as const).includes(recipe.rotate) ? recipe.rotate : 0,
    crop,
    adjust: {
      brightness: sanitizeNumber(adjust.brightness, -100, 100),
      contrast: sanitizeNumber(adjust.contrast, -100, 100),
      saturation: sanitizeNumber(adjust.saturation, -100, 100),
      temperature: sanitizeNumber(adjust.temperature, -100, 100),
      sharpen: sanitizeNumber(adjust.sharpen, 0, 100)
    },
    watermark: {
      ...recipe.watermark,
      text: recipe.watermark.text.slice(0, 160),
      position: VALID_POSITIONS.includes(recipe.watermark.position)
        ? recipe.watermark.position
        : 'bottom-right',
      size: clamp(Number(recipe.watermark.size) || 3.2, 1.5, 14),
      opacity: clamp(Number(recipe.watermark.opacity) || 82, 5, 100),
      margin: clamp(Number(recipe.watermark.margin) || 3, 0, 10),
      color: /^#[0-9a-f]{6}$/i.test(recipe.watermark.color) ? recipe.watermark.color : '#ffffff'
    },
    output: {
      ...recipe.output,
      quality: clamp(Math.round(recipe.output.quality), 40, 100),
      resizeMode: ['none', 'longEdge', 'percent'].includes(recipe.output.resizeMode)
        ? recipe.output.resizeMode
        : 'none',
      resizeValue: Math.max(1, Math.round(recipe.output.resizeValue))
    }
  }
}
