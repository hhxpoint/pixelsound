import { contextBridge, ipcRenderer, webUtils } from 'electron'
import type { PixelsoundApi } from '../shared/types'

interface SyncInfo {
  appVersion: string
}

let appVersion = ''
try {
  const info = ipcRenderer.sendSync('app:sync-info') as SyncInfo
  appVersion = info?.appVersion ?? ''
} catch {
  appVersion = ''
}

function subscribe<T>(channel: string, listener: (payload: T) => void): () => void {
  const wrapped = (_event: unknown, payload: T): void => listener(payload)
  ipcRenderer.on(channel, wrapped)
  return () => {
    ipcRenderer.removeListener(channel, wrapped)
  }
}

const api: PixelsoundApi = {
  platform: process.platform,
  versions: {
    app: appVersion,
    electron: process.versions.electron ?? '',
    chrome: process.versions.chrome ?? '',
    node: process.versions.node ?? ''
  },
  window: {
    minimize: () => ipcRenderer.send('window:minimize'),
    toggleMaximize: () => ipcRenderer.send('window:toggle-maximize'),
    close: () => ipcRenderer.send('window:close'),
    isMaximized: () => ipcRenderer.invoke('window:is-maximized'),
    onMaximizeChange: (listener) =>
      subscribe<boolean>('window:maximized', listener)
  },
  dialog: {
    openImages: () => ipcRenderer.invoke('dialog:open-images'),
    openAudio: () => ipcRenderer.invoke('dialog:open-audio'),
    openFolder: (title) => ipcRenderer.invoke('dialog:open-folder', title)
  },
  media: {
    probeImages: (paths) => ipcRenderer.invoke('media:probe-images', paths),
    probeAudio: (paths) => ipcRenderer.invoke('media:probe-audio', paths),
    analyzeAudio: (filePath) => ipcRenderer.invoke('media:analyze-audio', filePath),
    renderPreview: (request) => ipcRenderer.invoke('media:render-preview', request),
    filterThumbs: (filePath) => ipcRenderer.invoke('media:filter-thumbs', filePath)
  },
  jobs: {
    enqueueImages: (request) => ipcRenderer.invoke('jobs:enqueue-images', request),
    enqueueImage: (request) => ipcRenderer.invoke('jobs:enqueue-image', request),
    enqueueAudio: (request) => ipcRenderer.invoke('jobs:enqueue-audio', request),
    list: () => ipcRenderer.invoke('jobs:list'),
    cancel: (id) => ipcRenderer.invoke('jobs:cancel', id),
    retry: (id) => ipcRenderer.invoke('jobs:retry', id),
    clearFinished: () => ipcRenderer.invoke('jobs:clear-finished'),
    onUpdate: (listener) => subscribe('jobs:update', listener)
  },
  history: {
    list: () => ipcRenderer.invoke('history:list'),
    clear: () => ipcRenderer.invoke('history:clear'),
    remove: (id) => ipcRenderer.invoke('history:remove', id),
    onChange: (listener) => subscribe('history:update', listener)
  },
  settings: {
    get: () => ipcRenderer.invoke('settings:get'),
    update: (patch) => ipcRenderer.invoke('settings:update', patch),
    reset: () => ipcRenderer.invoke('settings:reset'),
    onChange: (listener) => subscribe('settings:update', listener)
  },
  presets: {
    list: () => ipcRenderer.invoke('presets:list'),
    saveImage: (input) => ipcRenderer.invoke('presets:save-image', input),
    saveAudio: (input) => ipcRenderer.invoke('presets:save-audio', input),
    remove: (kind, id) => ipcRenderer.invoke('presets:remove', kind, id),
    onChange: (listener) => subscribe('presets:update', listener)
  },
  system: {
    getPathForFile: (file: File) => {
      try {
        return webUtils.getPathForFile(file)
      } catch {
        return ''
      }
    },
    openExternal: (url) => ipcRenderer.invoke('system:open-external', url),
    showItemInFolder: (filePath) => ipcRenderer.invoke('system:show-item', filePath),
    openPath: (targetPath) => ipcRenderer.invoke('system:open-path', targetPath),
    openDataDir: () => ipcRenderer.invoke('system:open-data-dir'),
    appInfo: () => ipcRenderer.invoke('system:app-info')
  }
}

contextBridge.exposeInMainWorld('pixelsound', api)
