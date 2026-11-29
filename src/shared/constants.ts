import type {
  AudioFormat,
  AudioOutputOptions,
  AudioSampleRate,
  ImageBatchOptions,
  ImageFilterPreset,
  ImageFormat,
  ImageOutputOptions,
  ImageRecipe
} from './types'

export const APP_NAME = 'Pixelsound'
export const APP_ID = 'studio.pixelsound.app'
export const APP_TAGLINE = 'Precision tools for pixels & sound'
export const MAX_HISTORY_ENTRIES = 500

export const IMAGE_INPUT_EXTENSIONS = [
  'jpg',
  'jpeg',
  'png',
  'webp',
  'avif',
  'tif',
  'tiff',
  'gif',
  'bmp',
  'heic',
  'heif'
] as const

export const AUDIO_INPUT_EXTENSIONS = [
  'mp3',
  'wav',
  'flac',
  'aac',
  'm4a',
  'ogg',
  'oga',
  'opus',
  'aiff',
  'aif',
  'wma',
  'mp4',
  'mkv',
  'mov',
  'webm',
  'avi',
  'm4v',
  'flv',
  '3gp'
] as const

export const IMAGE_FORMATS: {
  id: ImageFormat
  label: string
  ext: string
  lossy: boolean
  supportsAlpha: boolean
}[] = [
  { id: 'jpeg', label: 'JPEG', ext: 'jpg', lossy: true, supportsAlpha: false },
  { id: 'png', label: 'PNG', ext: 'png', lossy: false, supportsAlpha: true },
  { id: 'webp', label: 'WebP', ext: 'webp', lossy: true, supportsAlpha: true },
  { id: 'avif', label: 'AVIF', ext: 'avif', lossy: true, supportsAlpha: true },
  { id: 'tiff', label: 'TIFF', ext: 'tiff', lossy: false, supportsAlpha: true }
]

export const AUDIO_FORMATS: {
  id: AudioFormat
  label: string
  ext: string
  lossy: boolean
  bitrates: number[]
  bitDepths?: (16 | 24)[]
}[] = [
  { id: 'mp3', label: 'MP3', ext: 'mp3', lossy: true, bitrates: [96, 128, 160, 192, 256, 320] },
  { id: 'm4a', label: 'M4A · AAC', ext: 'm4a', lossy: true, bitrates: [96, 128, 160, 192, 256, 320] },
  { id: 'wav', label: 'WAV', ext: 'wav', lossy: false, bitrates: [], bitDepths: [16, 24] },
  { id: 'flac', label: 'FLAC', ext: 'flac', lossy: false, bitrates: [] },
  { id: 'ogg', label: 'OGG · Vorbis', ext: 'ogg', lossy: true, bitrates: [96, 128, 160, 192, 256, 320] },
  { id: 'opus', label: 'Opus', ext: 'opus', lossy: true, bitrates: [64, 96, 128, 160, 192] },
  { id: 'aiff', label: 'AIFF', ext: 'aiff', lossy: false, bitrates: [], bitDepths: [16, 24] }
]

export const SAMPLE_RATES: { value: AudioSampleRate; label: string }[] = [
  { value: 'keep', label: 'keep' },
  { value: 44100, label: '44.1 kHz' },
  { value: 48000, label: '48 kHz' },
  { value: 96000, label: '96 kHz' }
]

export const IMAGE_FILTERS: ImageFilterPreset[] = [
  {
    id: 'original',
    adjust: { brightness: 0, contrast: 0, saturation: 0, temperature: 0, sharpen: 0 },
    effect: 'none'
  },
  {
    id: 'vivid',
    adjust: { brightness: 3, contrast: 12, saturation: 22, temperature: 2, sharpen: 18 },
    effect: 'none'
  },
  {
    id: 'cinema',
    adjust: { brightness: -5, contrast: 18, saturation: -8, temperature: 10, sharpen: 12 },
    effect: 'none'
  },
  {
    id: 'warm',
    adjust: { brightness: 5, contrast: 6, saturation: 10, temperature: 30, sharpen: 6 },
    effect: 'none'
  },
  {
    id: 'cool',
    adjust: { brightness: 2, contrast: 8, saturation: -4, temperature: -26, sharpen: 6 },
    effect: 'none'
  },
  {
    id: 'film',
    adjust: { brightness: 7, contrast: -7, saturation: -14, temperature: 12, sharpen: 0 },
    effect: 'none'
  },
  {
    id: 'noir',
    adjust: { brightness: -2, contrast: 28, saturation: -100, temperature: 0, sharpen: 24 },
    effect: 'mono'
  },
  {
    id: 'sepia',
    adjust: { brightness: 4, contrast: 8, saturation: -24, temperature: 16, sharpen: 8 },
    effect: 'sepia'
  }
]

export const DEFAULT_IMAGE_OUTPUT: ImageOutputOptions = {
  format: 'jpeg',
  quality: 90,
  resizeMode: 'none',
  resizeValue: 2560,
  stripMetadata: true
}

export const DEFAULT_IMAGE_RECIPE: ImageRecipe = {
  rotate: 0,
  flipH: false,
  flipV: false,
  crop: null,
  adjust: { brightness: 0, contrast: 0, saturation: 0, temperature: 0, sharpen: 0 },
  effect: 'none',
  watermark: {
    enabled: false,
    text: '© Pixelsound',
    position: 'bottom-right',
    size: 3.2,
    opacity: 82,
    color: '#ffffff',
    margin: 3,
    style: 'plain'
  },
  output: { ...DEFAULT_IMAGE_OUTPUT }
}

export const DEFAULT_IMAGE_BATCH_OPTIONS: ImageBatchOptions = {
  format: 'webp',
  quality: 88,
  resizeMode: 'none',
  resizeValue: 2560,
  stripMetadata: true,
  outputDir: null,
  pattern: '{name}'
}

export const DEFAULT_AUDIO_OPTIONS: AudioOutputOptions = {
  format: 'mp3',
  bitrate: 192,
  bitDepth: 16,
  flacCompression: 'balanced',
  sampleRate: 'keep',
  channels: 'keep',
  normalize: false,
  gainDb: 0,
  stripMetadata: false,
  outputDir: null,
  pattern: '{name}'
}

export const AUDIO_PRESETS: {
  id: string
  values: Partial<AudioOutputOptions>
}[] = [
  {
    id: 'podcast',
    values: {
      format: 'mp3',
      bitrate: 192,
      sampleRate: 44100,
      channels: 'mono',
      normalize: true,
      gainDb: 0,
      stripMetadata: false
    }
  },
  {
    id: 'streaming',
    values: {
      format: 'm4a',
      bitrate: 256,
      sampleRate: 48000,
      channels: 'stereo',
      normalize: false,
      gainDb: 0
    }
  },
  {
    id: 'lossless',
    values: { format: 'flac', flacCompression: 'maximum', sampleRate: 'keep', channels: 'keep' }
  },
  {
    id: 'voice',
    values: {
      format: 'opus',
      bitrate: 96,
      sampleRate: 48000,
      channels: 'mono',
      normalize: true
    }
  }
]

export const ASPECT_RATIOS: { id: string; ratio: number | null; label: string }[] = [
  { id: 'free', ratio: null, label: 'Free' },
  { id: 'original', ratio: -1, label: 'Original' },
  { id: '1:1', ratio: 1, label: '1:1' },
  { id: '4:5', ratio: 4 / 5, label: '4:5' },
  { id: '3:2', ratio: 3 / 2, label: '3:2' },
  { id: '16:9', ratio: 16 / 9, label: '16:9' },
  { id: '9:16', ratio: 9 / 16, label: '9:16' }
]
