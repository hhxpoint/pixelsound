import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { execFile } from 'node:child_process'
import { createRequire } from 'node:module'
import { mkdtemp, mkdir, readFile, rm, stat } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'
import sharp from 'sharp'
import {
  exportImageFile,
  probeImage,
  renderFilterThumbs,
  renderImagePreview
} from '../src/main/services/imagePipeline'
import {
  analyzeAudioFile,
  convertAudio,
  createCancellationState,
  probeAudio
} from '../src/main/services/audioPipeline'
import {
  DEFAULT_AUDIO_OPTIONS,
  DEFAULT_IMAGE_RECIPE
} from '../src/shared/constants'
import type {
  AudioFormat,
  AudioOutputOptions,
  ImageJobRequest
} from '../src/shared/types'

const require = createRequire(import.meta.url)
const ffmpegPath = (require('@ffmpeg-installer/ffmpeg') as { path: string }).path
const ffprobePath = (require('@ffprobe-installer/ffprobe') as { path: string }).path
const execFileAsync = promisify(execFile)

let workspace = ''
let imagePath = ''
let audioPath = ''

beforeAll(async () => {
  workspace = await mkdtemp(path.join(os.tmpdir(), 'pixelsound-test-'))
  imagePath = path.join(workspace, 'source.png')
  audioPath = path.join(workspace, 'tone.wav')

  const svg = `
    <svg width="1200" height="800" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#1B1F33"/>
          <stop offset="0.5" stop-color="#83536D"/>
          <stop offset="1" stop-color="#F0A06E"/>
        </linearGradient>
      </defs>
      <rect width="1200" height="800" fill="url(#sky)"/>
      <circle cx="840" cy="240" r="96" fill="#FFD7A2" opacity="0.9"/>
      <path d="M0 620 L300 420 L600 640 L900 440 L1200 610 L1200 800 L0 800 Z" fill="#1D1E2A"/>
      <text x="70" y="120" font-family="Segoe UI, sans-serif" font-size="46" fill="white" opacity="0.85">PIXELSOUND</text>
      <text x="70" y="170" font-family="Segoe UI, sans-serif" font-size="22" fill="white" opacity="0.55">image engine fixture</text>
    </svg>`
  await sharp(Buffer.from(svg)).png().toFile(imagePath)

  await execFileAsync(
    ffmpegPath,
    [
      '-hide_banner',
      '-loglevel',
      'error',
      '-y',
      '-f',
      'lavfi',
      '-i',
      'sine=frequency=440:sample_rate=44100:duration=2',
      '-ac',
      '2',
      audioPath
    ],
    { windowsHide: true }
  )
})

afterAll(async () => {
  if (workspace) {
    // Windows can briefly lock image files still held by libvips/AV scanners.
    // A leftover temp directory must never turn a green media suite red.
    await rm(workspace, { recursive: true, force: true, maxRetries: 6, retryDelay: 250 }).catch(
      () => undefined
    )
  }
})

describe('image pipeline', () => {
  it('probes an image and generates thumbnails', async () => {
    const meta = await probeImage(imagePath)
    expect(meta.width).toBe(1200)
    expect(meta.height).toBe(800)
    expect(meta.thumb).toMatch(/^data:image\/webp;base64,/)
    const thumbs = await renderFilterThumbs(imagePath)
    expect(thumbs).toHaveLength(8)
    expect(thumbs.every((thumb) => thumb.dataUrl.startsWith('data:image/webp;base64,'))).toBe(true)
  })

  it('renders a non-destructive preview with crop and watermark', async () => {
    const preview = await renderImagePreview({
      sourcePath: imagePath,
      recipe: {
        ...structuredClone(DEFAULT_IMAGE_RECIPE),
        rotate: 90,
        flipH: true,
        crop: { x: 0.1, y: 0.1, w: 0.8, h: 0.8 },
        adjust: { brightness: 12, contrast: 10, saturation: 14, temperature: 8, sharpen: 20 },
        watermark: {
          ...DEFAULT_IMAGE_RECIPE.watermark,
          enabled: true,
          text: 'PIXELSOUND',
          style: 'badge'
        }
      },
      maxSize: 1200
    })
    expect(preview.dataUrl).toMatch(/^data:image\/webp;base64,/)
    expect(preview.width).toBeGreaterThan(0)
    expect(preview.height).toBeGreaterThan(0)
    expect(Math.max(preview.width, preview.height)).toBeLessThanOrEqual(1200)
  })

  it.each([
    ['jpeg', 'jpeg'],
    ['png', 'png'],
    ['webp', 'webp'],
    ['avif', 'heif'],
    ['tiff', 'tiff']
  ] as const)('exports %s through the shared pipeline', async (format, expectedFormat) => {
    const outputPath = path.join(workspace, `format-${format}.${format}`)
    const request: ImageJobRequest = {
      sourcePath: imagePath,
      outputDir: null,
      pattern: '{name}',
      recipe: {
        ...structuredClone(DEFAULT_IMAGE_RECIPE),
        output: {
          format,
          quality: 84,
          resizeMode: 'longEdge',
          resizeValue: 640,
          stripMetadata: true
        }
      }
    }
    const result = await exportImageFile(request, outputPath)
    const info = await sharp(outputPath).metadata()
    expect(result.size).toBeGreaterThan(100)
    expect(Math.max(info.width ?? 0, info.height ?? 0)).toBe(640)
    expect(info.format).toBe(expectedFormat)
  })

  it('exports a full-resolution cropped, rotated, watermarked WebP', async () => {
    const request: ImageJobRequest = {
      sourcePath: imagePath,
      outputDir: null,
      pattern: '{name}-final',
      recipe: {
        ...structuredClone(DEFAULT_IMAGE_RECIPE),
        rotate: 90,
        flipH: true,
        crop: { x: 0.1, y: 0.1, w: 0.8, h: 0.8 },
        adjust: { brightness: 10, contrast: 12, saturation: 10, temperature: 5, sharpen: 18 },
        watermark: {
          ...DEFAULT_IMAGE_RECIPE.watermark,
          enabled: true,
          text: 'PIXELSOUND',
          position: 'bottom-right',
          style: 'badge'
        },
        output: {
          format: 'webp',
          quality: 82,
          resizeMode: 'longEdge',
          resizeValue: 800,
          stripMetadata: true
        }
      }
    }
    const outputPath = path.join(workspace, 'preview-final.webp')
    const result = await exportImageFile(request, outputPath)
    const fileStat = await stat(outputPath)
    const meta = await sharp(outputPath).metadata()
    expect(fileStat.size).toBeGreaterThan(1000)
    expect(result.size).toBe(fileStat.size)
    expect(Math.max(meta.width ?? 0, meta.height ?? 0)).toBe(800)
    expect(meta.format).toBe('webp')
    expect(result.width).toBe(meta.width)
    expect(result.height).toBe(meta.height)
  })
})

describe('audio pipeline', () => {
  it('probes the source tone', async () => {
    const meta = await probeAudio(audioPath, ffprobePath)
    expect(meta.durationMs).toBeGreaterThan(1800)
    expect(meta.durationMs).toBeLessThan(2300)
    expect(meta.sampleRate).toBe(44100)
    expect(meta.channels).toBe(2)
  })

  it('analyzes waveform peaks and creates a playable proxy', async () => {
    const cacheDir = path.join(workspace, 'cache')
    await mkdir(cacheDir, { recursive: true })
    const result = await analyzeAudioFile(audioPath, ffmpegPath, ffprobePath, cacheDir)
    expect(result.peaks).toHaveLength(1400)
    expect(Math.max(...result.peaks)).toBeGreaterThan(0.5)
    expect((await stat(result.proxyPath)).size).toBeGreaterThan(1000)
    const proxy = await readFile(result.proxyPath)
    expect(proxy.subarray(0, 3).toString('latin1')).not.toBe('')
  })

  const formats: AudioFormat[] = ['mp3', 'm4a', 'wav', 'flac', 'ogg', 'opus', 'aiff']
  it.each(formats)('converts to %s with audible output', async (format) => {
    const outputPath = path.join(workspace, `tone.${format}`)
    const options: AudioOutputOptions = {
      ...DEFAULT_AUDIO_OPTIONS,
      format,
      sampleRate: 44100,
      channels: 'stereo',
      normalize: false,
      outputDir: null,
      pattern: '{name}'
    }
    const cancellation = createCancellationState()
    let finalProgress = 0
    const result = await convertAudio(
      {
        ffmpegPath,
        sourcePath: audioPath,
        outputPath,
        options,
        trim: null,
        durationMs: 2000
      },
      cancellation,
      (progress) => {
        finalProgress = progress
      }
    )
    expect(finalProgress).toBe(1)
    expect(result.size).toBeGreaterThan(500)
    const meta = await probeAudio(outputPath, ffprobePath)
    expect(meta.durationMs).toBeGreaterThan(1500)
    expect(meta.durationMs).toBeLessThan(2600)
    if (format === 'opus') expect(meta.sampleRate).toBe(48000)
  })

  it('trims, normalizes and resamples to mono 48 kHz', async () => {
    const outputPath = path.join(workspace, 'trimmed.mp3')
    const options: AudioOutputOptions = {
      ...DEFAULT_AUDIO_OPTIONS,
      format: 'mp3',
      bitrate: 192,
      sampleRate: 48000,
      channels: 'mono',
      normalize: true,
      gainDb: -2,
      outputDir: null,
      pattern: '{name}'
    }
    await convertAudio(
      {
        ffmpegPath,
        sourcePath: audioPath,
        outputPath,
        options,
        trim: { start: 0.5, end: 1.5 },
        durationMs: 2000
      },
      createCancellationState(),
      () => undefined
    )
    const meta = await probeAudio(outputPath, ffprobePath)
    expect(meta.durationMs).toBeGreaterThan(750)
    expect(meta.durationMs).toBeLessThan(1300)
    expect(meta.sampleRate).toBe(48000)
    expect(meta.channels).toBe(1)
  })
})
