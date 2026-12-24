import { randomUUID } from 'node:crypto'
import { unlink } from 'node:fs/promises'
import path from 'node:path'
import log from 'electron-log/main'
import {
  DEFAULT_IMAGE_RECIPE,
  IMAGE_FORMATS,
  AUDIO_FORMATS
} from '../../shared/constants'
import { expandPattern, extensionFor, stemOf } from '../../shared/naming'
import {
  isSupportedAudioInput,
  isSupportedImageInput,
  sanitizeAudioTrim,
  sanitizeOutputDir,
  sanitizePattern,
  validateAudioOptions,
  validateImageBatchOptions,
  validateImageRecipe
} from '../../shared/validation'
import type {
  AudioBatchEntry,
  AudioBatchJobRequest,
  AudioOutputOptions,
  HistoryEntry,
  ImageBatchJobRequest,
  ImageJobRequest,
  Job,
  JobKind
} from '../../shared/types'
import type { SettingsStore } from './settings'
import type { HistoryStore } from './history'
import { allocateOutputPath, chooseOutputDirectory, createReservationSet, keyOf } from './output'
import { exportImageFile } from './imagePipeline'
import {
  ConversionCanceledError,
  convertAudio,
  probeAudio,
  type CancellationState
} from './audioPipeline'
import { getFfmpegPath, getFfprobePath } from './binaries'

interface InternalRequest {
  image: ImageJobRequest | null
  audio: { entry: AudioBatchEntry; options: AudioOutputOptions } | null
}

interface InternalJob {
  job: Job
  request: InternalRequest
  batchIndex: number
  canceled: boolean
  cancelState: CancellationState | null
}

interface QueueCallbacks {
  emit: (jobs: Job[]) => void
  notifyIdle: (count: number, lastOutput: string | null) => void
}

function imageSummary(recipe: ImageJobRequest['recipe'], watermark: boolean): string {
  const format = IMAGE_FORMATS.find((item) => item.id === recipe.output.format)
  const label = format?.label ?? recipe.output.format.toUpperCase()
  let summary = format && !format.lossy ? `${label} · Lossless` : `${label} · Q${recipe.output.quality}`
  if (recipe.output.resizeMode === 'longEdge') summary += ` · ${recipe.output.resizeValue}px`
  if (recipe.output.resizeMode === 'percent') summary += ` · ${recipe.output.resizeValue}%`
  if (watermark) summary += ' · Watermark'
  return summary
}

function audioSummary(options: AudioOutputOptions): string {
  const spec = AUDIO_FORMATS.find((item) => item.id === options.format)
  let summary = spec?.label ?? options.format.toUpperCase()
  summary += spec?.lossy ? ` · ${options.bitrate} kbps` : ' · Lossless'
  if (options.normalize) summary += ' · LUFS -16'
  if (options.gainDb !== 0) summary += ` · ${options.gainDb > 0 ? '+' : ''}${options.gainDb} dB`
  if (options.channels !== 'keep') summary += ` · ${options.channels === 'mono' ? 'Mono' : 'Stereo'}`
  return summary
}

function createJob(
  kind: JobKind,
  sourcePath: string,
  detail: string,
  request: InternalRequest,
  batchIndex = 1
): InternalJob {
  const now = Date.now()
  return {
    job: {
      id: randomUUID(),
      kind,
      status: 'queued',
      sourcePath,
      sourceName: path.basename(sourcePath),
      outputPath: null,
      progress: 0,
      detail,
      error: null,
      createdAt: now,
      startedAt: null,
      finishedAt: null,
      outputSize: null,
      thumb: null
    },
    request,
    batchIndex,
    canceled: false,
    cancelState: null
  }
}

export class JobQueue {
  private items: InternalJob[] = []
  private running: Record<JobKind, number> = { image: 0, audio: 0 }
  private reserved = createReservationSet()
  private emitTimer: NodeJS.Timeout | null = null
  private successSinceIdle = 0
  private lastOutput: string | null = null

  constructor(
    private settings: SettingsStore,
    private history: HistoryStore,
    private callbacks: QueueCallbacks
  ) {}

  list(): Job[] {
    return this.items.map((item) => ({ ...item.job }))
  }

  isBusy(): boolean {
    return this.items.some(
      (item) => item.job.status === 'queued' || item.job.status === 'running'
    )
  }

  counts(): { queued: number; running: number } {
    return {
      queued: this.items.filter((item) => item.job.status === 'queued').length,
      running: this.items.filter((item) => item.job.status === 'running').length
    }
  }

  /** Releases a completed/canceled/failed job's output-path reservation. */
  private releaseReservation(item: InternalJob): void {
    const outputPath = item.job.outputPath
    if (outputPath) this.reserved.delete(keyOf(outputPath))
  }

  async enqueueImages(request: ImageBatchJobRequest): Promise<number> {
    if (!request || typeof request !== 'object' || !Array.isArray(request.paths)) {
      throw new Error('Invalid image batch request')
    }
    const options = validateImageBatchOptions(request.options)
    const unique = [...new Set(request.paths)].filter(
      (file) => file && isSupportedImageInput(file)
    )
    if (!unique.length) throw new Error('No supported images were provided')
    if (unique.length > 500) throw new Error('A batch can contain at most 500 images')
    const template = options.recipe ?? null
    unique.forEach((sourcePath, index) => {
      const base = template ? structuredClone(template) : DEFAULT_IMAGE_RECIPE
      const recipe = validateImageRecipe({
        ...base,
        watermark: template
          ? { ...base.watermark }
          : { ...DEFAULT_IMAGE_RECIPE.watermark, enabled: false },
        output: {
          format: options.format,
          quality: options.quality,
          resizeMode: options.resizeMode,
          resizeValue: options.resizeValue,
          stripMetadata: options.stripMetadata
        }
      })
      this.items.push(
        createJob(
          'image',
          sourcePath,
          imageSummary(recipe, recipe.watermark.enabled),
          {
            image: {
              sourcePath,
              recipe,
              outputDir: options.outputDir,
              pattern: options.pattern
            },
            audio: null
          },
          index + 1
        )
      )
    })
    this.pump()
    this.emitSoon()
    return unique.length
  }

  enqueueImage(request: ImageJobRequest): string {
    if (!request || typeof request !== 'object' || !isSupportedImageInput(request.sourcePath)) {
      throw new Error('Unsupported image format')
    }
    const recipe = validateImageRecipe(request.recipe)
    const item = createJob(
      'image',
      request.sourcePath,
      imageSummary(recipe, recipe.watermark.enabled),
      {
        image: {
          sourcePath: request.sourcePath,
          recipe,
          outputDir: sanitizeOutputDir(request.outputDir),
          pattern: sanitizePattern(request.pattern)
        },
        audio: null
      },
      1
    )
    this.items.push(item)
    this.pump()
    this.emitSoon()
    return item.job.id
  }

  async enqueueAudio(request: AudioBatchJobRequest): Promise<number> {
    if (!request || typeof request !== 'object' || !Array.isArray(request.entries)) {
      throw new Error('Invalid audio batch request')
    }
    const options = validateAudioOptions(request.options)
    const unique = new Map<string, AudioBatchEntry>()
    for (const entry of request.entries) {
      if (entry && typeof entry.path === 'string' && isSupportedAudioInput(entry.path)) {
        unique.set(entry.path, {
          path: entry.path,
          trim: sanitizeAudioTrim(entry.trim)
        })
      }
    }
    if (!unique.size) throw new Error('No supported audio files were provided')
    if (unique.size > 500) throw new Error('A batch can contain at most 500 files')
    Array.from(unique.values()).forEach((entry, index) => {
      this.items.push(
        createJob(
          'audio',
          entry.path,
          audioSummary(options),
          {
            image: null,
            audio: { entry, options }
          },
          index + 1
        )
      )
    })
    this.pump()
    this.emitSoon()
    return unique.size
  }

  async cancel(id: string): Promise<void> {
    const item = this.items.find((entry) => entry.job.id === id)
    if (!item) return
    if (item.job.status === 'queued') {
      item.canceled = true
      item.job.status = 'canceled'
      item.job.finishedAt = Date.now()
      this.emitNow()
      return
    }
    if (item.job.status === 'running') {
      item.canceled = true
      item.job.detail = 'Canceling…'
      if (item.cancelState) {
        item.cancelState.canceled = true
        item.cancelState.child?.kill()
      }
      this.emitNow()
    }
  }

  async retry(id: string): Promise<void> {
    const item = this.items.find((entry) => entry.job.id === id)
    if (!item) return
    if (!['failed', 'canceled'].includes(item.job.status)) return
    item.canceled = false
    item.cancelState = null
    item.job.status = 'queued'
    item.job.progress = 0
    item.job.error = null
    item.job.outputPath = null
    item.job.outputSize = null
    item.job.startedAt = null
    item.job.finishedAt = null
    this.pump()
    this.emitNow()
  }

  async clearFinished(): Promise<void> {
    this.items = this.items.filter(
      (item) => !['completed', 'failed', 'canceled'].includes(item.job.status)
    )
    this.emitNow()
  }

  cancelAll(): void {
    for (const item of this.items) {
      if (item.job.status === 'queued') {
        item.job.status = 'canceled'
        item.canceled = true
      } else if (item.job.status === 'running') {
        item.canceled = true
        if (item.cancelState) {
          item.cancelState.canceled = true
          item.cancelState.child?.kill()
        }
      }
    }
  }

  refreshConcurrency(): void {
    this.pump()
  }

  dispose(): void {
    if (this.emitTimer) {
      clearTimeout(this.emitTimer)
      this.emitTimer = null
    }
    this.cancelAll()
  }

  private pump(): void {
    const settings = this.settings.get()
    while (this.running.image < settings.imageConcurrency) {
      const next = this.items.find(
        (item) => item.job.kind === 'image' && item.job.status === 'queued'
      )
      if (!next) break
      this.start(next, 'image')
    }
    while (this.running.audio < settings.audioConcurrency) {
      const next = this.items.find(
        (item) => item.job.kind === 'audio' && item.job.status === 'queued'
      )
      if (!next) break
      this.start(next, 'audio')
    }
  }

  private start(item: InternalJob, kind: JobKind): void {
    this.running[kind] += 1
    item.job.status = 'running'
    item.job.startedAt = Date.now()
    item.job.progress = 0.02
    item.cancelState = { canceled: false, child: null } as CancellationState
    this.emitNow()
    void this.execute(item, kind).finally(() => {
      this.running[kind] = Math.max(0, this.running[kind] - 1)
      this.pump()
      this.emitNow()
      this.maybeNotify()
    })
  }

  private async execute(item: InternalJob, kind: JobKind): Promise<void> {
    try {
      if (kind === 'image' && item.request.image) {
        await this.executeImage(item, item.request.image)
      } else if (kind === 'audio' && item.request.audio) {
        await this.executeAudio(item, item.request.audio.entry, item.request.audio.options)
      } else {
        throw new Error('Invalid job payload')
      }
    } catch (error) {
      if (item.canceled || error instanceof ConversionCanceledError) {
        await this.finishCanceled(item)
        return
      }
      const message = error instanceof Error ? error.message : String(error)
      log.error(`Job ${item.job.id} failed`, error)
      item.job.status = 'failed'
      item.job.error = message.slice(0, 800)
      item.job.finishedAt = Date.now()
      item.job.detail = item.job.detail.replace(/ · Canceling…$/, '')
      this.releaseReservation(item)
      this.emitNow()
      await this.addHistory(item, item.job.outputPath ?? '', 'failed', message.slice(0, 400))
    }
  }

  private async executeImage(item: InternalJob, request: ImageJobRequest): Promise<void> {
    const settings = this.settings.get()
    const sourceDir = chooseOutputDirectory(request.outputDir, settings, request.sourcePath)
    const ext = extensionFor(request.recipe.output.format)
    const stem = expandPattern(request.pattern, {
      name: stemOf(path.basename(request.sourcePath)),
      format: ext,
      index: item.batchIndex
    })
    const outputPath = await allocateOutputPath(sourceDir, stem, ext, this.reserved)
    item.job.outputPath = outputPath
    item.job.progress = 0.12
    this.emitSoon()
    if (item.canceled) throw new ConversionCanceledError()
    const result = await exportImageFile(request, outputPath)
    item.job.progress = 0.97
    this.emitSoon()
    if (item.canceled) {
      await unlink(outputPath).catch(() => undefined)
      await this.finishCanceled(item)
      return
    }
    await this.finishCompleted(item, outputPath, result.size)
  }

  private async executeAudio(
    item: InternalJob,
    entry: AudioBatchEntry,
    options: AudioOutputOptions
  ): Promise<void> {
    item.job.progress = 0.04
    this.emitSoon()
    const meta = await probeAudio(entry.path, getFfprobePath())
    const settings = this.settings.get()
    const directory = chooseOutputDirectory(options.outputDir, settings, entry.path)
    const ext = extensionFor(options.format)
    const stem = expandPattern(options.pattern, {
      name: stemOf(path.basename(entry.path)),
      format: ext,
      index: item.batchIndex
    })
    const outputPath = await allocateOutputPath(directory, stem, ext, this.reserved)
    item.job.outputPath = outputPath
    if (item.canceled) throw new ConversionCanceledError()
    const result = await convertAudio(
      {
        ffmpegPath: getFfmpegPath(),
        sourcePath: entry.path,
        outputPath,
        options,
        trim: entry.trim,
        durationMs: meta.durationMs
      },
      item.cancelState ?? { canceled: false, child: null },
      (progress) => {
        item.job.progress = Math.max(item.job.progress, 0.04 + progress * 0.94)
        this.emitSoon()
      }
    )
    if (item.canceled) {
      await unlink(outputPath).catch(() => undefined)
      await this.finishCanceled(item)
      return
    }
    await this.finishCompleted(item, outputPath, result.size)
  }

  private async finishCompleted(
    item: InternalJob,
    outputPath: string,
    outputSize: number
  ): Promise<void> {
    item.job.status = 'completed'
    item.job.progress = 1
    item.job.outputPath = outputPath
    item.job.outputSize = outputSize
    item.job.finishedAt = Date.now()
    this.successSinceIdle += 1
    this.lastOutput = outputPath
    this.releaseReservation(item)
    this.emitNow()
    await this.addHistory(item, outputPath, 'completed', null)
  }

  private async finishCanceled(item: InternalJob): Promise<void> {
    item.job.status = 'canceled'
    item.job.progress = 0
    item.job.finishedAt = Date.now()
    item.job.error = null
    this.releaseReservation(item)
    this.emitNow()
  }

  private async addHistory(
    item: InternalJob,
    outputPath: string,
    status: 'completed' | 'failed',
    error: string | null
  ): Promise<void> {
    try {
      const entry: HistoryEntry = {
        id: item.job.id,
        kind: item.job.kind,
        sourceName: item.job.sourceName,
        sourcePath: item.job.sourcePath,
        outputPath,
        format: outputPath ? path.extname(outputPath).slice(1).toLowerCase() : '',
        detail: item.job.detail,
        outputSize: item.job.outputSize,
        finishedAt: item.job.finishedAt ?? Date.now(),
        status,
        error
      }
      await this.history.add(entry)
    } catch (historyError) {
      log.warn('Could not record history entry', historyError)
    }
  }

  private maybeNotify(): void {
    if (this.isBusy()) return
    if (this.successSinceIdle <= 0) return
    const count = this.successSinceIdle
    const lastOutput = this.lastOutput
    this.successSinceIdle = 0
    this.lastOutput = null
    this.callbacks.notifyIdle(count, lastOutput)
  }

  private emitSoon(): void {
    if (this.emitTimer) return
    this.emitTimer = setTimeout(() => {
      this.emitTimer = null
      this.callbacks.emit(this.list())
    }, 110)
  }

  private emitNow(): void {
    if (this.emitTimer) {
      clearTimeout(this.emitTimer)
      this.emitTimer = null
    }
    this.callbacks.emit(this.list())
  }
}
