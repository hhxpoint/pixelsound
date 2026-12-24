import {
  app,
  BrowserWindow,
  dialog,
  Menu,
  Notification,
  session,
  shell
} from 'electron'
import { mkdir, readdir, stat, unlink } from 'node:fs/promises'
import path from 'node:path'
import log from 'electron-log/main'
import { APP_ID } from '../shared/constants'
import type { Job } from '../shared/types'
import { SettingsStore } from './services/settings'
import { HistoryStore } from './services/history'
import { PresetStore } from './services/presets'
import { JobQueue } from './services/queue'
import {
  registerMediaProtocol,
  registerMediaSchemePrivileges
} from './mediaProtocol'
import { registerIpc } from './ipc'

log.initialize()
log.transports.file.level = 'info'
log.transports.console.level = process.env.NODE_ENV === 'development' ? 'info' : 'warn'

app.setName('Pixelsound')
if (process.platform === 'win32') app.setAppUserModelId(APP_ID)
if (process.env.PIXELSOUND_USER_DATA) {
  app.setPath('userData', process.env.PIXELSOUND_USER_DATA)
}

registerMediaSchemePrivileges()

let mainWindow: BrowserWindow | null = null
let queue: JobQueue | null = null
let settingsStore: SettingsStore | null = null
let forceClose = false
let booting = false

const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return
    if (mainWindow.isMinimized()) mainWindow.restore()
    mainWindow.show()
    mainWindow.focus()
  })

  void app.whenReady().then(bootstrap)
}

const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "media-src 'self' data: blob: ps-media:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'"
].join('; ')

function broadcast(channel: string, payload: unknown): void {
  for (const window of BrowserWindow.getAllWindows()) {
    if (!window.isDestroyed()) window.webContents.send(channel, payload)
  }
}

function updateTaskbar(jobs: Job[]): void {
  if (!mainWindow || mainWindow.isDestroyed()) return
  const active = jobs.filter((job) => job.status === 'running')
  const queued = jobs.filter((job) => job.status === 'queued')
  if (!active.length) {
    mainWindow.setProgressBar(queued.length ? 0 : -1)
    return
  }
  const average = active.reduce((sum, job) => sum + Math.max(0.02, job.progress), 0) / active.length
  mainWindow.setProgressBar(Math.min(0.99, average), { mode: 'normal' })
}

function useChinese(): boolean {
  return app.getLocale().toLowerCase().startsWith('zh')
}

async function cleanupMediaCache(directory: string): Promise<void> {
  try {
    await mkdir(directory, { recursive: true })
    const entries = await readdir(directory, { withFileTypes: true })
    const cutoff = Date.now() - 3 * 24 * 60 * 60 * 1000
    await Promise.all(
      entries
        .filter((entry) => entry.isFile())
        .map(async (entry) => {
          const filePath = path.join(directory, entry.name)
          const info = await stat(filePath).catch(() => null)
          if (info && info.mtimeMs < cutoff) await unlink(filePath).catch(() => undefined)
        })
    )
  } catch (error) {
    log.warn('Could not clean media cache', error)
  }
}

/**
 * Removes orphaned `.part-*` temp files left behind by conversions that were
 * interrupted before their atomic rename (crash, power loss, forced kill).
 * Only files older than 24h are removed so a currently-running export in a
 * watched folder is never touched.
 */
async function sweepPartFiles(
  mediaCacheDir: string,
  customOutputDir: string | null
): Promise<void> {
  const roots = new Set(
    [path.dirname(mediaCacheDir), customOutputDir].filter(
      (dir): dir is string => Boolean(dir && dir.trim())
    )
  )
  const cutoff = Date.now() - 24 * 60 * 60 * 1000
  for (const root of roots) {
    try {
      const entries = await readdir(root, { withFileTypes: true })
      await Promise.all(
        entries
          .filter(
            (entry) =>
              entry.isFile() &&
              /\.part-\d+/.test(entry.name) &&
              // Pipelines stamp temp names with Date.now(); the timestamp is
              // embedded in the file name itself.
              Number(/\.part-(\d+)/.exec(entry.name)?.[1] ?? Number.MAX_SAFE_INTEGER) < cutoff
          )
          .map((entry) => {
            const filePath = path.join(root, entry.name)
            return unlink(filePath).catch(() => undefined)
          })
      )
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code
      if (code !== 'ENOENT') log.warn('Could not sweep temp files in', root, error)
    }
  }
}

async function bootstrap(): Promise<void> {
  if (booting) return
  booting = true
  const userDataDir = app.getPath('userData')
  const mediaCacheDir = path.join(app.getPath('temp'), 'pixelsound-media')

  const settings = new SettingsStore()
  const history = new HistoryStore()
  const presets = new PresetStore()
  settingsStore = settings
  await Promise.all([
    settings.init(userDataDir),
    history.init(userDataDir),
    presets.init(userDataDir),
    cleanupMediaCache(mediaCacheDir)
  ])
  // The source-folder sweep runs async after boot; it must not delay startup.
  void sweepPartFiles(mediaCacheDir, settings.get().customOutputDir)
  queue = new JobQueue(
    settings,
    history,
    {
      emit: (jobs) => {
        broadcast('jobs:update', jobs)
        updateTaskbar(jobs)
      },
      notifyIdle: (count, lastOutput) => {
        const current = settings.get()
        const zh = current.language === 'zh' || (current.language === 'auto' && useChinese())
        if (current.notifications && Notification.isSupported() && mainWindow && !mainWindow.isFocused()) {
          new Notification({
            title: 'Pixelsound',
            body: zh
              ? `${count} 个文件已完成处理`
              : `${count} file${count === 1 ? '' : 's'} finished processing`,
            silent: false
          }).show()
        }
        if (current.revealAfterExport && lastOutput) {
          shell.showItemInFolder(lastOutput)
        }
      }
    }
  )

  registerMediaProtocol()
  Menu.setApplicationMenu(null)

  session.defaultSession.setPermissionRequestHandler((_webContents, _permission, callback) => {
    callback(false)
  })

  if (app.isPackaged) {
    session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
      callback({
        responseHeaders: {
          ...details.responseHeaders,
          'Content-Security-Policy': [CONTENT_SECURITY_POLICY]
        }
      })
    })
  }

  registerIpc({
    settings,
    history,
    presets,
    queue,
    userDataDir,
    mediaCacheDir,
    getWindow: () => mainWindow,
    broadcast
  })

  app.on('web-contents-created', (_event, contents) => {
    contents.setWindowOpenHandler(({ url }) => {
      if (url.startsWith('https://') || url.startsWith('http://')) {
        void shell.openExternal(url)
      }
      return { action: 'deny' }
    })
    contents.on('will-navigate', (event, url) => {
      const current = contents.getURL()
      // Dev server URLs are only legitimate in unpackaged builds; packaged
      // builds load from file:// and must never navigate to any http URL.
      const devServer = !app.isPackaged && url.startsWith('http://localhost:')
      if (url !== current && !devServer) {
        event.preventDefault()
      }
    })
  })

  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
}

function createWindow(): void {
  const win = new BrowserWindow({
    width: 1480,
    height: 940,
    minWidth: 1120,
    minHeight: 720,
    show: false,
    frame: false,
    backgroundColor: '#0B0C0E',
    autoHideMenuBar: true,
    title: 'Pixelsound',
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      devTools: !app.isPackaged
    }
  })
  mainWindow = win

  win.on('maximize', () => win.webContents.send('window:maximized', true))
  win.on('unmaximize', () => win.webContents.send('window:maximized', false))

  win.once('ready-to-show', () => {
    win.show()
  })

  win.on('close', (event) => {
    if (forceClose || !queue || !queue.isBusy()) return
    const current = settingsStore?.get()
    if (current && !current.confirmOnClose) return
    event.preventDefault()
    const zh =
      current?.language === 'zh' ||
      ((!current || current.language === 'auto') && useChinese())
    void dialog
      .showMessageBox(win, {
        type: 'warning',
        title: 'Pixelsound',
        message: zh ? '仍有任务正在处理' : 'Jobs are still running',
        detail: zh
          ? '退出会取消尚未完成的任务。确定要退出吗？'
          : 'Quitting will cancel unfinished jobs. Are you sure?',
        buttons: zh ? ['取消', '退出'] : ['Keep working', 'Quit anyway'],
        defaultId: 0,
        cancelId: 0,
        noLink: true
      })
      .then(({ response }) => {
        if (response === 1) {
          queue?.cancelAll()
          forceClose = true
          win.close()
        }
      })
  })

  win.webContents.setVisualZoomLevelLimits(1, 1).catch(() => undefined)

  win.webContents.on('before-input-event', (event, input) => {
    if (!app.isPackaged && input.key === 'F12' && input.type === 'keyDown') {
      win.webContents.toggleDevTools()
      event.preventDefault()
    }
  })

  if (process.env.ELECTRON_RENDERER_URL) {
    void win.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    void win.loadFile(path.join(__dirname, '../renderer/index.html'))
  }
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

app.on('before-quit', () => {
  queue?.cancelAll()
})

process.on('uncaughtException', (error) => {
  log.error('Uncaught exception', error)
})
process.on('unhandledRejection', (reason) => {
  log.error('Unhandled rejection', reason)
})
