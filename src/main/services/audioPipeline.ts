import { spawn, type ChildProcess } from 'node:child_process'
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { access, mkdir, stat, unlink } from 'node:fs/promises'
import path from 'node:path'
import { promisify } from 'node:util'
import type {
  AudioMeta,
  AudioOutputOptions,
  AudioSampleRate,
  AudioTrim
} from '../../shared/types'
import { extensionFor } from '../../shared/naming'
import { validateAudioOptions } from '../../shared/validation'
import { renameWithRetry } from './fsUtils'

const execFileAsync = promisify(execFile)

export class ConversionCanceledError extends Error {
  constructor() {
    super('Conversion canceled')
    this.name = 'ConversionCanceledError'
  }
}

interface FFProbeStream {
  codec_type?: string
  codec_name?: string
  sample_rate?: string
  channels?: number
  bit_rate?: string
  duration?: string
  disposition?: { attached_pic?: number }
}

interface FFProbeResult {
  streams?: FFProbeStream[]
  format?: {
    duration?: string
    bit_rate?: string
    size?: string
    tags?: Record<string, string>
  }
}

function tag(tags: Record<string, string> | undefined, name: string): string | null {
  if (!tags) return null
  const key = Object.keys(tags).find((item) => item.toLowerCase() === name)
  return key ? tags[key] : null
}

export async function probeAudio(
  inputPath: string,
  ffprobePath: string
): Promise<AudioMeta> {
  let stdout: string
  try {
    const result = await execFileAsync(
      ffprobePath,
      [
        '-v',
        'error',
        '-print_format',
        'json',
        '-show_format',
        '-show_streams',
        inputPath
      ],
      { windowsHide: true, timeout: 60_000, maxBuffer: 8 * 1024 * 1024 }
    )
    stdout = result.stdout
  } catch (error) {
    const err = error as NodeJS.ErrnoException & { killed?: boolean; signal?: string | null }
    if (err.killed || err.code === 'ETIMEDOUT' || err.signal === 'SIGTERM') {
      throw new Error(
        'Audio metadata probe timed out after 60s. The file may be extremely large or on a slow drive.'
      )
    }
    if (err.code === 'ENOENT') {
      throw new Error('ffprobe binary could not be started. Reinstall Pixelsound to restore it.')
    }
    throw error
  }
  let parsed: FFProbeResult
  try {
    parsed = JSON.parse(stdout) as FFProbeResult
  } catch {
    throw new Error('Could not read audio metadata')
  }
  const streams = parsed.streams ?? []
  const audio = streams.find((stream) => stream.codec_type === 'audio')
  if (!audio) throw new Error('No audio stream found in this file')
  const video = streams.some(
    (stream) =>
      stream.codec_type === 'video' && stream.disposition?.attached_pic !== 1
  )
  const durationSeconds =
    Number(parsed.format?.duration) || Number(audio.duration) || 0
  let fileSize = Number(parsed.format?.size) || 0
  if (!fileSize) {
    fileSize = (await stat(inputPath)).size
  }
  const bitRate = Number(audio.bit_rate) || Number(parsed.format?.bit_rate) || 0
  return {
    path: inputPath,
    name: path.basename(inputPath),
    ext: path.extname(inputPath).slice(1).toLowerCase(),
    durationMs: Math.max(0, Math.round(durationSeconds * 1000)),
    bitrate: bitRate ? Math.round(bitRate / 1000) : null,
    sampleRate: audio.sample_rate ? Number(audio.sample_rate) : null,
    channels: audio.channels ?? null,
    size: fileSize,
    codec: audio.codec_name ?? null,
    hasVideo: video,
    title: tag(parsed.format?.tags, 'title'),
    artist: tag(parsed.format?.tags, 'artist')
  }
}

interface SpawnCollectOptions {
  timeoutMs?: number
}

function runToCompletion(
  binary: string,
  args: string[],
  options: SpawnCollectOptions = {}
): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(binary, args, { windowsHide: true })
    let stderr = ''
    let timedOut = false
    const timer = options.timeoutMs
      ? setTimeout(() => {
          timedOut = true
          child.kill()
        }, options.timeoutMs)
      : null
    child.stderr.on('data', (chunk: Buffer) => {
      stderr = (stderr + chunk.toString()).slice(-6000)
    })
    child.on('error', (error) => {
      if (timer) clearTimeout(timer)
      reject(error)
    })
    child.on('close', (code) => {
      if (timer) clearTimeout(timer)
      if (code === 0) resolve()
      else {
        const reason = timedOut ? 'Media engine timed out' : lastLine(stderr)
        reject(new Error(reason || `Media engine exited with code ${code}`))
      }
    })
  })
}

function lastLine(value: string): string {
  const lines = value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
  return lines.slice(-3).join(' ')
}

async function exists(filePath: string): Promise<boolean> {
  try {
    await access(filePath)
    return true
  } catch {
    return false
  }
}

async function ensureProxy(
  inputPath: string,
  proxyPath: string,
  ffmpegPath: string
): Promise<void> {
  if (await exists(proxyPath)) return
  await runToCompletion(
    ffmpegPath,
    [
      '-hide_banner',
      '-loglevel',
      'error',
      '-nostdin',
      '-y',
      '-i',
      inputPath,
      '-vn',
      '-sn',
      '-dn',
      '-map',
      '0:a:0',
      '-c:a',
      'libmp3lame',
      '-b:a',
      '96k',
      '-ar',
      '44100',
      '-ac',
      '2',
      proxyPath
    ],
    { timeoutMs: 20 * 60_000 }
  )
}

async function computePeaks(
  proxyPath: string,
  durationMs: number,
  ffmpegPath: string
): Promise<number[]> {
  const bucketCount = 1400
  const sampleRate = 8000
  const durationSeconds = Math.max(0.05, durationMs / 1000)
  const totalSamples = Math.max(1, Math.round(durationSeconds * sampleRate))
  const peaks = new Float64Array(bucketCount)
  let sampleIndex = 0
  let carry: Buffer = Buffer.alloc(0)

  await new Promise<void>((resolve, reject) => {
    const child = spawn(
      ffmpegPath,
      ['-v', 'error', '-nostdin', '-i', proxyPath, '-ac', '1', '-ar', String(sampleRate), '-f', 's16le', 'pipe:1'],
      { windowsHide: true }
    )
    let stderr = ''
    child.stderr.on('data', (chunk: Buffer) => {
      stderr = (stderr + chunk.toString()).slice(-4000)
    })
    child.stdout.on('data', (chunk: Buffer) => {
      const buffer = carry.length ? Buffer.concat([carry, chunk]) : chunk
      const usable = buffer.length - (buffer.length % 2)
      // The stream is 8 kHz mono s16le: two bytes per sample. The +2 guard
      // keeps the final odd byte (if any) in `carry` for the next chunk.
      for (let offset = 0; offset + 2 <= usable; offset += 2) {
        const amp = Math.abs(buffer.readInt16LE(offset)) / 32768
        const bucket = Math.min(
          bucketCount - 1,
          Math.floor((sampleIndex / totalSamples) * bucketCount)
        )
        if (amp > peaks[bucket]) peaks[bucket] = amp
        sampleIndex += 1
      }
      carry = buffer.subarray(usable)
    })
    child.on('error', reject)
    child.on('close', (code) => {
      if (code === 0) resolve()
      else reject(new Error(lastLine(stderr) || `Waveform engine exited with code ${code}`))
    })
  })

  let max = 0
  for (const value of peaks) max = Math.max(max, value)
  if (max <= 0) return Array.from({ length: bucketCount }, () => 0)
  return Array.from(peaks, (value) => Math.pow(value / max, 0.72))
}

export async function analyzeAudioFile(
  inputPath: string,
  ffmpegPath: string,
  ffprobePath: string,
  cacheDir: string
): Promise<{ meta: AudioMeta; peaks: number[]; proxyPath: string }> {
  const meta = await probeAudio(inputPath, ffprobePath)
  if (!meta.durationMs) throw new Error('Could not determine the duration of this file')
  await mkdir(cacheDir, { recursive: true })
  const inputStat = await stat(inputPath)
  const digest = createHash('sha1')
    .update(`${path.resolve(inputPath)}|${inputStat.size}|${inputStat.mtimeMs}`)
    .digest('hex')
  const proxyPath = path.join(cacheDir, `${digest}.mp3`)
  await ensureProxy(inputPath, proxyPath, ffmpegPath)
  const peaks = await computePeaks(proxyPath, meta.durationMs, ffmpegPath)
  return { meta, peaks, proxyPath }
}

export interface AudioConversionRequest {
  ffmpegPath: string
  sourcePath: string
  outputPath: string
  options: AudioOutputOptions
  trim: AudioTrim | null
  durationMs: number
}

export interface CancellationState {
  canceled: boolean
  child: ChildProcess | null
}

export function createCancellationState(): CancellationState {
  return { canceled: false, child: null }
}

export function parseOutTimeSeconds(line: string): number | null {
  const match = /^out_time_(?:us|ms)=(\d+)$/.exec(line.trim())
  if (!match) return null
  const microseconds = Number(match[1])
  return Number.isFinite(microseconds) ? microseconds / 1_000_000 : null
}

export function buildAudioFilterChain(options: AudioOutputOptions): string {
  const filters: string[] = []
  if (Math.abs(options.gainDb) > 0.01) {
    filters.push(`volume=${options.gainDb.toFixed(1)}dB`)
  }
  if (options.normalize) {
    filters.push('loudnorm=I=-16:TP=-1.5:LRA=11')
  }
  return filters.join(',')
}

function codecArguments(options: AudioOutputOptions): string[] {
  const bitRate = `${options.bitrate}k`
  switch (options.format) {
    case 'mp3':
      return ['-c:a', 'libmp3lame', '-b:a', bitRate, '-write_xing', '1']
    case 'm4a':
      return ['-c:a', 'aac', '-b:a', bitRate]
    case 'wav':
      return [
        '-c:a',
        options.bitDepth === 24 ? 'pcm_s24le' : 'pcm_s16le'
      ]
    case 'flac':
      return [
        '-c:a',
        'flac',
        '-compression_level',
        options.flacCompression === 'fast' ? '0' : options.flacCompression === 'maximum' ? '8' : '5'
      ]
    case 'ogg':
      return ['-c:a', 'libvorbis', '-b:a', bitRate]
    case 'opus':
      return ['-c:a', 'libopus', '-b:a', bitRate, '-vbr', 'on']
    case 'aiff':
      return ['-c:a', options.bitDepth === 24 ? 'pcm_s24be' : 'pcm_s16be']
    default:
      return ['-c:a', 'libmp3lame', '-b:a', bitRate]
  }
}

function muxerFor(format: AudioOutputOptions['format']): string {
  if (format === 'm4a') return 'ipod'
  if (format === 'aiff') return 'aiff'
  if (format === 'opus') return 'opus'
  return format
}

export function buildAudioConversionArgs(
  request: AudioConversionRequest,
  tempPath: string
): string[] {
  const options = validateAudioOptions(request.options)
  const durationSeconds = Math.max(0, request.durationMs / 1000)
  const trimStart = request.trim ? Math.max(0, Math.min(request.trim.start, durationSeconds)) : 0
  const trimEnd = request.trim
    ? Math.min(durationSeconds || request.trim.end, Math.max(trimStart, request.trim.end))
    : durationSeconds
  const segmentDuration = Math.max(0, trimEnd - trimStart)
  if (request.trim && segmentDuration < 0.05) {
    throw new Error('The trim range is empty')
  }

  const args = [
    '-hide_banner',
    '-loglevel',
    'error',
    '-nostdin',
    '-y',
    '-progress',
    'pipe:1',
    '-nostats'
  ]
  if (trimStart > 0.001) args.push('-ss', trimStart.toFixed(3))
  args.push('-i', request.sourcePath)
  if (segmentDuration > 0 && (request.trim || segmentDuration < durationSeconds - 0.05)) {
    args.push('-t', Math.max(0.05, segmentDuration).toFixed(3))
  }
  args.push('-vn', '-sn', '-dn', '-map', '0:a:0')
  args.push('-map_metadata', options.stripMetadata ? '-1' : '0')
  const filters = buildAudioFilterChain(options)
  if (filters) args.push('-af', filters)
  args.push(...codecArguments(options))
  // libopus only supports 8/12/16/24/48 kHz. Always resample to a legal rate.
  let outputRate: AudioSampleRate = options.sampleRate
  if (options.format === 'opus') {
    const legal = [8000, 12000, 16000, 24000, 48000]
    if (outputRate === 'keep' || !legal.includes(outputRate)) outputRate = 48000
  }
  if (outputRate !== 'keep') args.push('-ar', String(outputRate))
  if (options.channels !== 'keep') args.push('-ac', options.channels === 'mono' ? '1' : '2')
  if (options.format === 'm4a') args.push('-movflags', '+faststart')
  args.push('-f', muxerFor(options.format), tempPath)
  return args
}

export async function convertAudio(
  request: AudioConversionRequest,
  cancellation: CancellationState,
  onProgress: (progress: number) => void
): Promise<{ size: number }> {
  if (cancellation.canceled) throw new ConversionCanceledError()
  const options = validateAudioOptions(request.options)
  const extension = extensionFor(options.format)
  const tempPath = `${request.outputPath}.part-${Date.now()}.${extension}`
  await mkdir(path.dirname(request.outputPath), { recursive: true })
  const args = buildAudioConversionArgs(request, tempPath)
  const durationSeconds = Math.max(
    0.05,
    (request.trim
      ? Math.min(request.trim.end, request.durationMs / 1000) -
        Math.max(0, request.trim.start)
      : request.durationMs / 1000)
  )

  try {
    await new Promise<void>((resolve, reject) => {
      const child = spawn(request.ffmpegPath, args, { windowsHide: true })
      cancellation.child = child
      let stderr = ''
      let progressBuffer = ''
      child.stdout.on('data', (chunk: Buffer) => {
        progressBuffer += chunk.toString()
        const lines = progressBuffer.split(/\r?\n/)
        progressBuffer = lines.pop() ?? ''
        for (const line of lines) {
          const seconds = parseOutTimeSeconds(line)
          if (seconds !== null) {
            onProgress(Math.min(0.995, Math.max(0.005, seconds / durationSeconds)))
          }
        }
      })
      child.stderr.on('data', (chunk: Buffer) => {
        stderr = (stderr + chunk.toString()).slice(-8000)
      })
      child.on('error', (error) => {
        cancellation.child = null
        reject(error)
      })
      child.on('close', (code) => {
        cancellation.child = null
        if (cancellation.canceled) {
          reject(new ConversionCanceledError())
        } else if (code === 0) {
          resolve()
        } else {
          reject(new Error(lastLine(stderr) || `FFmpeg exited with code ${code}`))
        }
      })
    })
    if (cancellation.canceled) throw new ConversionCanceledError()
    await renameWithRetry(tempPath, request.outputPath)
    onProgress(1)
    const fileStat = await stat(request.outputPath)
    return { size: fileStat.size }
  } catch (error) {
    await unlink(tempPath).catch(() => undefined)
    throw error
  }
}
