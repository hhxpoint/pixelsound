import { app } from 'electron'
import { execFile } from 'node:child_process'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)
// The installer packages are plain CommonJS and ship platform binaries, so
// they must be loaded through require even though this file is ESM-compiled.
const require = createRequire(__filename)
const ffmpegInstaller = require('@ffmpeg-installer/ffmpeg') as { path: string }
const ffprobeInstaller = require('@ffprobe-installer/ffprobe') as { path: string }

function unpacked(binaryPath: string): string {
  return app.isPackaged ? binaryPath.replace('app.asar', 'app.asar.unpacked') : binaryPath
}

function pick(envName: string, fallback: string): string {
  const override = process.env[envName]
  const candidate = unpacked(override && override.trim() ? override : fallback)
  if (!candidate || !fs.existsSync(candidate)) {
    throw new Error(
      `Media engine not found at "${candidate}". Reinstall Pixelsound or set ${envName}.`
    )
  }
  return candidate
}

let cachedFfmpeg: string | null = null
let cachedFfprobe: string | null = null

export function getFfmpegPath(): string {
  if (!cachedFfmpeg) cachedFfmpeg = pick('PIXELSOUND_FFMPEG_PATH', ffmpegInstaller.path)
  return cachedFfmpeg
}

export function getFfprobePath(): string {
  if (!cachedFfprobe) cachedFfprobe = pick('PIXELSOUND_FFPROBE_PATH', ffprobeInstaller.path)
  return cachedFfprobe
}

const versionCache = new Map<string, Promise<string>>()

export function getBinaryVersion(binaryPath: string): Promise<string> {
  let pending = versionCache.get(binaryPath)
  if (!pending) {
    pending = execFileAsync(binaryPath, ['-version'], {
      windowsHide: true,
      timeout: 15_000,
      maxBuffer: 2 * 1024 * 1024
    }).then(({ stdout }) => stdout.split(/\r?\n/)[0]?.trim() || 'unknown')
    versionCache.set(binaryPath, pending)
  }
  return pending
}
