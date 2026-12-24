/**
 * Shared, serializable contracts between the Electron main process,
 * the preload bridge and the React renderer. Keep this file free of
 * Node or DOM imports so it can be consumed everywhere.
 */

export type Locale = 'zh' | 'en'
export type LanguageSetting = 'auto' | Locale
export type ThemeMode = 'dark' | 'light' | 'system'
export type AppView =
  | 'home'
  | 'studio'
  | 'batch'
  | 'audio'
  | 'queue'
  | 'history'
  | 'settings'

export type ImageFormat = 'jpeg' | 'png' | 'webp' | 'avif' | 'tiff'
export type AudioFormat = 'mp3' | 'm4a' | 'wav' | 'flac' | 'ogg' | 'opus' | 'aiff'

export interface ImageAdjustments {
  brightness: number
  contrast: number
  saturation: number
  temperature: number
  sharpen: number
}

export type ImageEffect = 'none' | 'mono' | 'sepia'

export interface CropRect {
  /** Normalized coordinates in the fully oriented image space (0..1). */
  x: number
  y: number
  w: number
  h: number
}

export type WatermarkPosition =
  | 'top-left'
  | 'top-center'
  | 'top-right'
  | 'middle-left'
  | 'center'
  | 'middle-right'
  | 'bottom-left'
  | 'bottom-center'
  | 'bottom-right'

export interface WatermarkSettings {
  enabled: boolean
  text: string
  position: WatermarkPosition
  /** Font size as a percentage of image width (1.5 - 14). */
  size: number
  opacity: number
  color: string
  /** Margin as a percentage of image width (0 - 10). */
  margin: number
  style: 'plain' | 'badge'
}

export type ResizeMode = 'none' | 'longEdge' | 'percent'

export interface ImageOutputOptions {
  format: ImageFormat
  quality: number
  resizeMode: ResizeMode
  resizeValue: number
  stripMetadata: boolean
}

export interface ImageRecipe {
  rotate: 0 | 90 | 180 | 270
  flipH: boolean
  flipV: boolean
  crop: CropRect | null
  adjust: ImageAdjustments
  effect: ImageEffect
  watermark: WatermarkSettings
  output: ImageOutputOptions
}

export interface ImageFilterPreset {
  id: string
  adjust: ImageAdjustments
  effect: ImageEffect
}

export interface ImageFileMeta {
  path: string
  name: string
  ext: string
  format: string
  width: number
  height: number
  size: number
  orientation: number
  mtimeMs: number
  thumb: string | null
}

export interface ImagePreview {
  dataUrl: string
  width: number
  height: number
  /** Width and height of the fully oriented, uncropped source. */
  sourceWidth: number
  sourceHeight: number
}

export interface ImageRenderRequest {
  sourcePath: string
  recipe: ImageRecipe
  /** Longest edge of the generated preview. Defaults to 1800. */
  maxSize?: number
  includeCrop?: boolean
  watermark?: boolean
}

export interface FilterThumb {
  id: string
  dataUrl: string
}

export interface ImageJobRequest {
  sourcePath: string
  recipe: ImageRecipe
  outputDir: string | null
  pattern: string
}

export interface ImageBatchOptions {
  format: ImageFormat
  quality: number
  resizeMode: ResizeMode
  resizeValue: number
  stripMetadata: boolean
  outputDir: string | null
  pattern: string
  /** Optional studio retouch template (adjustments, geometry, effect, watermark). */
  recipe?: ImageRecipe | null
}

export interface ImageBatchJobRequest {
  paths: string[]
  options: ImageBatchOptions
}

export type AudioSampleRate = 'keep' | 22050 | 44100 | 48000 | 96000
export type AudioChannels = 'keep' | 'mono' | 'stereo'
export type FlacCompression = 'fast' | 'balanced' | 'maximum'

export interface AudioOutputOptions {
  format: AudioFormat
  bitrate: number
  bitDepth: 16 | 24
  flacCompression: FlacCompression
  sampleRate: AudioSampleRate
  channels: AudioChannels
  normalize: boolean
  gainDb: number
  stripMetadata: boolean
  outputDir: string | null
  pattern: string
}

export interface AudioMeta {
  path: string
  name: string
  ext: string
  durationMs: number
  bitrate: number | null
  sampleRate: number | null
  channels: number | null
  size: number
  codec: string | null
  hasVideo: boolean
  title: string | null
  artist: string | null
}

export interface AudioAnalysis {
  meta: AudioMeta
  peaks: number[]
  previewUrl: string
}

export interface AudioTrim {
  start: number
  end: number
}

export interface AudioFileEntry {
  meta: AudioMeta
  peaks: number[]
  previewUrl: string
  trim: AudioTrim | null
}

export interface AudioBatchEntry {
  path: string
  trim: AudioTrim | null
}

export interface AudioBatchJobRequest {
  entries: AudioBatchEntry[]
  options: AudioOutputOptions
}

export type JobKind = 'image' | 'audio'
export type JobStatus = 'queued' | 'running' | 'completed' | 'failed' | 'canceled'

export interface Job {
  id: string
  kind: JobKind
  status: JobStatus
  sourcePath: string
  sourceName: string
  outputPath: string | null
  progress: number
  detail: string
  error: string | null
  createdAt: number
  startedAt: number | null
  finishedAt: number | null
  outputSize: number | null
  thumb: string | null
}

export interface HistoryEntry {
  id: string
  kind: JobKind
  sourceName: string
  sourcePath: string
  outputPath: string
  format: string
  detail: string
  outputSize: number | null
  finishedAt: number
  status: 'completed' | 'failed'
  error: string | null
}

export interface AppSettings {
  language: LanguageSetting
  theme: ThemeMode
  outputMode: 'source' | 'custom'
  customOutputDir: string | null
  imageConcurrency: number
  audioConcurrency: number
  notifications: boolean
  revealAfterExport: boolean
  confirmOnClose: boolean
}

export type PresetKind = 'image' | 'audio'

export interface ImagePreset {
  id: string
  name: string
  createdAt: number
  updatedAt: number
  recipe: ImageRecipe
}

export interface AudioPreset {
  id: string
  name: string
  createdAt: number
  updatedAt: number
  options: AudioOutputOptions
}

export interface PresetSnapshot {
  image: ImagePreset[]
  audio: AudioPreset[]
}

export interface AppInfo {
  name: string
  version: string
  electron: string
  chrome: string
  node: string
  ffmpeg: string
  ffprobe: string
  os: string
  arch: string
}

/** The surface exposed on `window.pixelsound` by the preload bridge. */
export interface PixelsoundApi {
  platform: string
  versions: { app: string; electron: string; chrome: string; node: string }
  window: {
    minimize(): void
    toggleMaximize(): void
    close(): void
    isMaximized(): Promise<boolean>
    onMaximizeChange(listener: (maximized: boolean) => void): () => void
  }
  dialog: {
    openImages(): Promise<string[]>
    openAudio(): Promise<string[]>
    openFolder(title?: string): Promise<string | null>
  }
  media: {
    probeImages(paths: string[]): Promise<ImageFileMeta[]>
    probeAudio(paths: string[]): Promise<AudioMeta[]>
    analyzeAudio(path: string): Promise<AudioAnalysis>
    renderPreview(request: ImageRenderRequest): Promise<ImagePreview>
    filterThumbs(path: string): Promise<FilterThumb[]>
  }
  jobs: {
    enqueueImages(request: ImageBatchJobRequest): Promise<number>
    enqueueImage(request: ImageJobRequest): Promise<string>
    enqueueAudio(request: AudioBatchJobRequest): Promise<number>
    list(): Promise<Job[]>
    cancel(id: string): Promise<void>
    retry(id: string): Promise<void>
    clearFinished(): Promise<void>
    onUpdate(listener: (jobs: Job[]) => void): () => void
  }
  history: {
    list(): Promise<HistoryEntry[]>
    clear(): Promise<void>
    remove(id: string): Promise<void>
    onChange(listener: (entries: HistoryEntry[]) => void): () => void
  }
  settings: {
    get(): Promise<AppSettings>
    update(patch: Partial<AppSettings>): Promise<AppSettings>
    reset(): Promise<AppSettings>
    onChange(listener: (settings: AppSettings) => void): () => void
  }
  presets: {
    list(): Promise<PresetSnapshot>
    saveImage(input: { id?: string; name: string; recipe: ImageRecipe }): Promise<PresetSnapshot>
    saveAudio(input: { id?: string; name: string; options: AudioOutputOptions }): Promise<PresetSnapshot>
    remove(kind: PresetKind, id: string): Promise<PresetSnapshot>
    onChange(listener: (snapshot: PresetSnapshot) => void): () => void
  }
  system: {
    getPathForFile(file: File): string
    openExternal(url: string): Promise<void>
    showItemInFolder(path: string): Promise<void>
    openPath(path: string): Promise<void>
    openDataDir(): Promise<void>
    appInfo(): Promise<AppInfo>
  }
}
