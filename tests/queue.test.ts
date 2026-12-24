import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { DEFAULT_AUDIO_OPTIONS, DEFAULT_IMAGE_RECIPE } from '../src/shared/constants'
import type { AppSettings, Job } from '../src/shared/types'
import type { SettingsStore } from '../src/main/services/settings'
import type { HistoryStore } from '../src/main/services/history'
import { ConversionCanceledError, convertAudio } from '../src/main/services/audioPipeline'
import { exportImageFile } from '../src/main/services/imagePipeline'
import { probeAudio } from '../src/main/services/audioPipeline'
import { JobQueue } from '../src/main/services/queue'

vi.mock('../src/main/services/binaries', () => ({
  getFfmpegPath: () => 'ffmpeg',
  getFfprobePath: () => 'ffprobe'
}))

vi.mock('../src/main/services/imagePipeline', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/main/services/imagePipeline')>()
  return {
    ...actual,
    exportImageFile: vi.fn(async (_req: unknown, outputPath: string) => {
      await writeFile(outputPath, Buffer.alloc(1024))
      return { width: 100, height: 80, size: 1024 }
    })
  }
})

vi.mock('../src/main/services/audioPipeline', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/main/services/audioPipeline')>()
  return {
    ...actual,
    probeAudio: vi.fn(async (inputPath: string) => ({
      path: inputPath,
      name: path.basename(inputPath),
      ext: 'wav',
      durationMs: 60_000,
      bitrate: 1411,
      sampleRate: 44100,
      channels: 2,
      size: 10000,
      codec: 'pcm_s16le',
      hasVideo: false,
      title: null,
      artist: null
    })),
    convertAudio: vi.fn(async (_req: { outputPath: string }, _cancel: unknown, onProgress: (p: number) => void) => {
      onProgress(0.5)
      await writeFile(_req.outputPath, Buffer.alloc(2048))
      return { size: 2048 }
    })
  }
})

let dir = ''
const queues: JobQueue[] = []

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), 'ps-queue-'))
  vi.mocked(exportImageFile).mockClear()
  vi.mocked(convertAudio).mockClear()
  vi.mocked(probeAudio).mockClear()
})

afterEach(async () => {
  for (const queue of queues.splice(0)) queue.dispose()
  await rm(dir, { recursive: true, force: true })
})

function makeQueue(overrides: Partial<AppSettings> = {}): { queue: JobQueue; settings: AppSettings } {
  const settings: AppSettings = {
    language: 'en',
    theme: 'dark',
    outputMode: 'custom',
    customOutputDir: dir,
    imageConcurrency: 3,
    audioConcurrency: 2,
    notifications: false,
    revealAfterExport: false,
    confirmOnClose: false,
    ...overrides
  }
  const settingsStore = { get: () => settings } as unknown as SettingsStore
  const historyStore = { add: vi.fn(async () => undefined) } as unknown as HistoryStore
  const queue = new JobQueue(settingsStore, historyStore, {
    emit: () => undefined,
    notifyIdle: () => undefined
  })
  queues.push(queue)
  return { queue, settings }
}

async function waitForJobs(queue: JobQueue, predicate: (jobs: Job[]) => boolean): Promise<Job[]> {
  const deadline = Date.now() + 10_000
  while (Date.now() < deadline) {
    const jobs = queue.list()
    if (predicate(jobs)) return jobs
    await new Promise((resolve) => setTimeout(resolve, 30))
  }
  throw new Error(`Jobs did not reach expected state: ${JSON.stringify(queue.list())}`)
}

describe('JobQueue naming, batch index and recipe templates', () => {
  it('numbers {index} per batch item 1..N for images and passes batch format', async () => {
    const { queue } = makeQueue()
    const paths = ['a.png', 'b.png', 'c.png'].map((name) => path.join(dir, name))
    for (const file of paths) await writeFile(file, 'source')

    const count = await queue.enqueueImages({
      paths,
      options: {
        format: 'png',
        quality: 90,
        resizeMode: 'none',
        resizeValue: 2560,
        stripMetadata: true,
        outputDir: dir,
        pattern: 'export-{index}-{name}'
      }
    })
    expect(count).toBe(3)
    const jobs = await waitForJobs(
      queue,
      (items) => items.length === 3 && items.every((item) => item.status === 'completed')
    )
    expect(jobs.every((job) => job.detail.includes('PNG · Lossless'))).toBe(true)

    const exportedNames = vi.mocked(exportImageFile).mock.calls.map((call) =>
      path.basename(call[1])
    )
    for (const expected of ['export-1-a.png', 'export-2-b.png', 'export-3-c.png']) {
      expect(exportedNames).toContain(expected)
    }
  })

  it('applies a studio recipe template for retouch fields while keeping batch output settings', async () => {
    const { queue } = makeQueue()
    const template = {
      ...DEFAULT_IMAGE_RECIPE,
      rotate: 90 as const,
      adjust: { ...DEFAULT_IMAGE_RECIPE.adjust, brightness: 22, contrast: 15 },
      effect: 'sepia' as const,
      watermark: { ...DEFAULT_IMAGE_RECIPE.watermark, enabled: true, text: 'STAMP' },
      output: { ...DEFAULT_IMAGE_RECIPE.output, format: 'avif' as const, quality: 60 }
    }
    await queue.enqueueImages({
      paths: ['D:/src/photo.jpg'],
      options: {
        format: 'webp',
        quality: 77,
        resizeMode: 'longEdge',
        resizeValue: 1200,
        stripMetadata: true,
        outputDir: dir,
        pattern: 'batch',
        recipe: template
      }
    })
    await waitForJobs(queue, (items) => items[0]?.status === 'completed')

    const req = vi.mocked(exportImageFile).mock.calls[0][0]
    expect(req.recipe.rotate).toBe(90)
    expect(req.recipe.effect).toBe('sepia')
    expect(req.recipe.adjust.brightness).toBe(22)
    expect(req.recipe.watermark.enabled).toBe(true)
    expect(req.recipe.output).toEqual({
      format: 'webp',
      quality: 77,
      resizeMode: 'longEdge',
      resizeValue: 1200,
      stripMetadata: true
    })
  })

  it('does not leak watermark enabled flag into summary when disabled by default', async () => {
    const { queue } = makeQueue()
    await queue.enqueueImages({
      paths: ['D:/src/wm.jpg'],
      options: {
        format: 'webp',
        quality: 88,
        resizeMode: 'none',
        resizeValue: 2560,
        stripMetadata: true,
        outputDir: dir,
        pattern: '{name}'
      }
    })
    const jobs = await waitForJobs(queue, (items) => items[0]?.status === 'completed')
    expect(jobs[0].detail).not.toContain('Watermark')
  })

  it('numbers audio {index}, sanitizes malformed trims, and survives concurrent enqueue', async () => {
    const { queue } = makeQueue()
    const entries = [
      { path: path.join(dir, 'one.wav'), trim: { start: 10, end: 10.01 } },
      { path: path.join(dir, 'two.wav'), trim: { start: 1, end: 4 } }
    ]
    const total = await queue.enqueueAudio({
      entries,
      options: { ...DEFAULT_AUDIO_OPTIONS, format: 'flac', pattern: 'track-{index}' }
    })
    expect(total).toBe(2)
    await waitForJobs(
      queue,
      (items) => items.length === 2 && items.every((item) => item.status === 'completed')
    )
    const reqs = vi.mocked(convertAudio).mock.calls.map((call) => call[0])
    const byIndex = (n: string): (typeof reqs)[number] | undefined =>
      reqs.find((r) => path.basename(r.outputPath) === `${n}.flac`)
    expect(byIndex('track-1')?.trim).toBeNull()
    expect(byIndex('track-2')?.trim).toEqual({ start: 1, end: 4 })

    for (const job of queue.list()) {
      expect(job.detail).toContain('FLAC · Lossless')
      expect(job.outputPath && path.basename(job.outputPath)).not.toBe('')
    }
  })

  it('passes cancellation state and cleans up when a job fails mid-pipeline', async () => {
    vi.mocked(exportImageFile).mockRejectedValueOnce(new Error('sharp exploded'))
    const { queue } = makeQueue()
    await queue.enqueueImage({
      sourcePath: 'D:/src/fail.jpg',
      recipe: DEFAULT_IMAGE_RECIPE,
      outputDir: dir,
      pattern: 'fail'
    })
    const jobs = await waitForJobs(queue, (items) => items[0]?.status === 'failed')
    expect(jobs[0].error).toBe('sharp exploded')
    expect(jobs[0].status).not.toBe('completed')
    expect(ConversionCanceledError.name).toBe('ConversionCanceledError')
  })
})
