import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron'
import { mkdir, stat } from 'node:fs/promises'
import os from 'node:os'
import log from 'electron-log/main'
import {
  AUDIO_INPUT_EXTENSIONS,
  IMAGE_INPUT_EXTENSIONS
} from '../shared/constants'
import type {
  AppSettings,
  AudioAnalysis,
  AudioBatchJobRequest,
  AudioMeta,
  AudioOutputOptions,
  FilterThumb,
  ImageBatchJobRequest,
  ImageFileMeta,
  ImageJobRequest,
  ImageRecipe,
  ImageRenderRequest,
  PresetKind
} from '../shared/types'
import type { SettingsStore } from './services/settings'
import type { HistoryStore } from './services/history'
import type { PresetStore } from './services/presets'
import type { JobQueue } from './services/queue'
import { analyzeAudioFile, probeAudio } from './services/audioPipeline'
import {
  probeImage,
  renderFilterThumbs,
  renderImagePreview
} from './services/imagePipeline'
import {
  getBinaryVersion,
  getFfmpegPath,
  getFfprobePath
} from './services/binaries'
import { createMediaUrl } from './mediaProtocol'
import { isSupportedAudioInput, isSupportedImageInput } from '../shared/validation'
import { settleWithConcurrency } from '../shared/concurrency'

/** Bound for parallel image/audio probes: sharp/ffprobe each hold
 * decompressed buffers, so unbounded concurrency over 500 files spikes RSS
 * into the gigabytes. 4 keeps memory flat while saturating the pipelines. */
const PROBE_CONCURRENCY = 4

export interface IpcServices {
  settings: SettingsStore
  history: HistoryStore
  presets: PresetStore
  queue: JobQueue
  userDataDir: string
  mediaCacheDir: string
  getWindow: () => BrowserWindow | null
  broadcast: (channel: string, payload: unknown) => void
}

async function assertExistingFileAsync(value: unknown): Promise<string> {
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error('The selected file could not be found')
  }
  try {
    const info = await stat(value)
    if (!info.isFile()) throw new Error('not a file')
    return value
  } catch {
    throw new Error('The selected file could not be found')
  }
}

async function pathExists(target: string): Promise<boolean> {
  try {
    await stat(target)
    return true
  } catch {
    return false
  }
}

function assertObject(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Invalid request payload')
  }
  return value as Record<string, unknown>
}

const imageDialogFilter = {
  name: 'Images',
  extensions: [...IMAGE_INPUT_EXTENSIONS]
}

const audioDialogFilter = {
  name: 'Audio & video',
  extensions: [...AUDIO_INPUT_EXTENSIONS]
}

export function registerIpc(services: IpcServices): void {
  const { settings, history, presets, queue, userDataDir, mediaCacheDir, getWindow, broadcast } =
    services

  const analysisCache = new Map<string, AudioAnalysis>()
  const filterCache = new Map<string, { mtimeMs: number; thumbs: FilterThumb[] }>()

  settings.onChange((value) => broadcast('settings:update', value))
  history.onChange((entries) => broadcast('history:update', entries))
  presets.onChange((snapshot) => broadcast('presets:update', snapshot))

  ipcMain.on('app:sync-info', (event) => {
    event.returnValue = { appVersion: app.getVersion() }
  })

  ipcMain.on('window:minimize', (event) => {
    BrowserWindow.fromWebContents(event.sender)?.minimize()
  })
  ipcMain.on('window:toggle-maximize', (event) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    if (!win) return
    if (win.isMaximized()) win.unmaximize()
    else win.maximize()
  })
  ipcMain.on('window:close', (event) => {
    BrowserWindow.fromWebContents(event.sender)?.close()
  })
  ipcMain.handle('window:is-maximized', (event) => {
    return BrowserWindow.fromWebContents(event.sender)?.isMaximized() ?? false
  })

  ipcMain.handle('dialog:open-images', async (): Promise<string[]> => {
    const owner = getWindow()
    const options = {
      title: 'Open images',
      properties: ['openFile', 'multiSelections'] as const,
      filters: [
        imageDialogFilter,
        { name: 'All files', extensions: ['*'] }
      ]
    }
    const result = owner
      ? await dialog.showOpenDialog(owner, {
          ...options,
          properties: [...options.properties]
        })
      : await dialog.showOpenDialog({
          ...options,
          properties: [...options.properties]
        })
    return result.canceled ? [] : result.filePaths
  })

  ipcMain.handle('dialog:open-audio', async (): Promise<string[]> => {
    const owner = getWindow()
    const options = {
      title: 'Open audio or video',
      properties: ['openFile', 'multiSelections'] as const,
      filters: [
        audioDialogFilter,
        { name: 'All files', extensions: ['*'] }
      ]
    }
    const result = owner
      ? await dialog.showOpenDialog(owner, {
          ...options,
          properties: [...options.properties]
        })
      : await dialog.showOpenDialog({
          ...options,
          properties: [...options.properties]
        })
    return result.canceled ? [] : result.filePaths
  })

  ipcMain.handle('dialog:open-folder', async (_event, title?: string) => {
    const owner = getWindow()
    const options = {
      title: typeof title === 'string' && title ? title : 'Choose a folder',
      properties: ['openDirectory', 'createDirectory'] as const
    }
    const result = owner
      ? await dialog.showOpenDialog(owner, {
          ...options,
          properties: [...options.properties]
        })
      : await dialog.showOpenDialog({
          ...options,
          properties: [...options.properties]
        })
    return result.canceled ? null : result.filePaths[0] ?? null
  })

  ipcMain.handle('media:probe-images', async (_event, paths: unknown) => {
    if (!Array.isArray(paths)) throw new Error('Invalid image list')
    const unique = [...new Set(paths.filter((item): item is string => typeof item === 'string'))]
      .filter((file) => isSupportedImageInput(file))
    const settled = await settleWithConcurrency(
      unique.slice(0, 500),
      PROBE_CONCURRENCY,
      async (file) => {
        await assertExistingFileAsync(file)
        return probeImage(file)
      }
    )
    const items: ImageFileMeta[] = []
    for (const result of settled) {
      if (result.status === 'fulfilled') items.push(result.value)
      else log.warn('Image probe failed', result.reason)
    }
    return items
  })

  ipcMain.handle('media:probe-audio', async (_event, paths: unknown) => {
    if (!Array.isArray(paths)) throw new Error('Invalid audio list')
    const unique = [...new Set(paths.filter((item): item is string => typeof item === 'string'))]
      .filter((file) => isSupportedAudioInput(file))
    const settled = await settleWithConcurrency(
      unique.slice(0, 500),
      PROBE_CONCURRENCY,
      async (file) => {
        await assertExistingFileAsync(file)
        return probeAudio(file, getFfprobePath())
      }
    )
    const items: AudioMeta[] = []
    for (const result of settled) {
      if (result.status === 'fulfilled') items.push(result.value)
      else log.warn('Audio probe failed', result.reason)
    }
    return items
  })

  ipcMain.handle('media:analyze-audio', async (_event, filePath: unknown) => {
    const existingFile = await assertExistingFileAsync(filePath)
    if (!isSupportedAudioInput(existingFile)) {
      throw new Error('This audio or video format is not supported')
    }
    const cached = analysisCache.get(existingFile)
    if (cached) return cached
    const { meta, peaks, proxyPath } = await analyzeAudioFile(
      existingFile,
      getFfmpegPath(),
      getFfprobePath(),
      mediaCacheDir
    )
    const analysis: AudioAnalysis = {
      meta,
      peaks,
      previewUrl: createMediaUrl(proxyPath)
    }
    analysisCache.set(existingFile, analysis)
    while (analysisCache.size > 20) {
      const oldest = analysisCache.keys().next().value
      if (!oldest) break
      analysisCache.delete(oldest)
    }
    return analysis
  })

  ipcMain.handle('media:render-preview', async (_event, request: ImageRenderRequest) => {
    const payload = assertObject(request)
    const sourcePath = await assertExistingFileAsync(payload.sourcePath)
    if (!isSupportedImageInput(sourcePath)) throw new Error('Unsupported image')
    const rawMax = Number(payload.maxSize)
    const maxSize = Math.max(320, Math.min(4096, Number.isFinite(rawMax) ? rawMax : 1800))
    return renderImagePreview({
      sourcePath,
      recipe: payload.recipe as ImageRecipe,
      maxSize,
      includeCrop: payload.includeCrop !== false,
      watermark: payload.watermark !== false
    })
  })

  ipcMain.handle('media:filter-thumbs', async (_event, filePath: unknown) => {
    const existingFile = await assertExistingFileAsync(filePath)
    if (!isSupportedImageInput(existingFile)) throw new Error('Unsupported image')
    const fileStat = await stat(existingFile)
    const cached = filterCache.get(existingFile)
    if (cached && cached.mtimeMs === fileStat.mtimeMs) return cached.thumbs
    const thumbs = await renderFilterThumbs(existingFile)
    filterCache.set(existingFile, { mtimeMs: fileStat.mtimeMs, thumbs })
    while (filterCache.size > 10) {
      const oldest = filterCache.keys().next().value
      if (!oldest) break
      filterCache.delete(oldest)
    }
    return thumbs
  })

  ipcMain.handle('jobs:enqueue-images', async (_event, request: ImageBatchJobRequest) => {
    const payload = assertObject(request)
    if (!Array.isArray(payload.paths)) throw new Error('Invalid batch')
    assertObject(payload.options)
    const candidates = payload.paths
      .filter(
        (file): file is string =>
          typeof file === 'string' && isSupportedImageInput(file)
      )
      .slice(0, 500)
    const checked = await Promise.all(
      candidates.map(async (file) => ((await pathExists(file)) ? file : null))
    )
    const paths = checked.filter((file): file is string => Boolean(file))
    return queue.enqueueImages({
      paths,
      options: payload.options as unknown as ImageBatchJobRequest['options']
    })
  })

  ipcMain.handle('jobs:enqueue-image', async (_event, request: ImageJobRequest) => {
    const payload = assertObject(request)
    const sourcePath = await assertExistingFileAsync(payload.sourcePath)
    return queue.enqueueImage({
      sourcePath,
      recipe: payload.recipe as ImageRecipe,
      outputDir: (payload.outputDir as string | null | undefined) ?? null,
      pattern: typeof payload.pattern === 'string' ? payload.pattern : '{name}'
    })
  })

  ipcMain.handle('jobs:enqueue-audio', async (_event, request: AudioBatchJobRequest) => {
    const payload = assertObject(request)
    if (!Array.isArray(payload.entries)) throw new Error('Invalid batch')
    assertObject(payload.options)
    const candidates = payload.entries
      .filter(
        (entry): entry is AudioBatchJobRequest['entries'][number] =>
          Boolean(entry) &&
          typeof entry === 'object' &&
          typeof (entry as { path?: unknown }).path === 'string'
      )
      .slice(0, 500)
    const checked = await Promise.all(
      candidates.map(async (entry) =>
        (await pathExists(entry.path)) ? { path: entry.path, trim: entry.trim ?? null } : null
      )
    )
    const entries = checked.filter(
      (entry): entry is AudioBatchJobRequest['entries'][number] => Boolean(entry)
    )
    return queue.enqueueAudio({
      entries,
      options: payload.options as unknown as AudioOutputOptions
    })
  })

  ipcMain.handle('jobs:list', () => queue.list())
  ipcMain.handle('jobs:cancel', async (_event, id: unknown) => {
    if (typeof id === 'string' && id) await queue.cancel(id)
  })
  ipcMain.handle('jobs:retry', async (_event, id: unknown) => {
    if (typeof id === 'string' && id) await queue.retry(id)
  })
  ipcMain.handle('jobs:clear-finished', async () => queue.clearFinished())

  ipcMain.handle('history:list', () => history.list())
  ipcMain.handle('history:clear', async () => history.clear())
  ipcMain.handle('history:remove', async (_event, id: unknown) => {
    if (typeof id === 'string' && id) await history.remove(id)
  })

  ipcMain.handle('settings:get', () => settings.get())
  ipcMain.handle('settings:update', async (_event, patch: unknown) => {
    const value = await settings.update(assertObject(patch) as Partial<AppSettings>)
    queue.refreshConcurrency()
    return value
  })
  ipcMain.handle('settings:reset', async () => {
    const value = await settings.reset()
    queue.refreshConcurrency()
    return value
  })

  ipcMain.handle('presets:list', () => presets.list())
  ipcMain.handle('presets:save-image', async (_event, input: unknown) => {
    const payload = assertObject(input)
    return presets.saveImage({
      id: typeof payload.id === 'string' ? payload.id : undefined,
      name: typeof payload.name === 'string' ? payload.name : '',
      recipe: payload.recipe as ImageRecipe
    })
  })
  ipcMain.handle('presets:save-audio', async (_event, input: unknown) => {
    const payload = assertObject(input)
    return presets.saveAudio({
      id: typeof payload.id === 'string' ? payload.id : undefined,
      name: typeof payload.name === 'string' ? payload.name : '',
      options: payload.options as AudioOutputOptions
    })
  })
  ipcMain.handle('presets:remove', async (_event, kind: unknown, id: unknown) => {
    if (kind !== 'image' && kind !== 'audio') throw new Error('Invalid preset kind')
    if (typeof id !== 'string' || !id) throw new Error('Invalid preset id')
    return presets.remove(kind as PresetKind, id)
  })

  ipcMain.handle('system:app-info', async () => {
    const [ffmpeg, ffprobe] = await Promise.all([
      getBinaryVersion(getFfmpegPath()).catch(() => 'unavailable'),
      getBinaryVersion(getFfprobePath()).catch(() => 'unavailable')
    ])
    return {
      name: 'Pixelsound',
      version: app.getVersion(),
      electron: process.versions.electron ?? '',
      chrome: process.versions.chrome ?? '',
      node: process.versions.node ?? '',
      ffmpeg,
      ffprobe,
      os: `${os.type()} ${os.release()}`,
      arch: process.arch
    }
  })

  ipcMain.handle('system:open-external', async (_event, url: string) => {
    try {
      const parsed = new URL(url)
      if (!['https:', 'http:'].includes(parsed.protocol)) return
      await shell.openExternal(url)
    } catch {
      /* ignore malformed or unsafe links */
    }
  })

  ipcMain.handle('system:show-item', async (_event, filePath: unknown) => {
    if (typeof filePath === 'string' && filePath && (await pathExists(filePath))) {
      shell.showItemInFolder(filePath)
    }
  })

  ipcMain.handle('system:open-path', async (_event, targetPath: unknown) => {
    if (typeof targetPath !== 'string' || !targetPath || !(await pathExists(targetPath))) {
      throw new Error('Path does not exist')
    }
    const problem = await shell.openPath(targetPath)
    if (problem) throw new Error(problem)
  })

  ipcMain.handle('system:open-data-dir', async () => {
    await mkdir(userDataDir, { recursive: true })
    await shell.openPath(userDataDir)
  })
}
