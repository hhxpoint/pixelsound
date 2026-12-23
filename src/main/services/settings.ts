import os from 'node:os'
import path from 'node:path'
import log from 'electron-log/main'
import type { AppSettings } from '../../shared/types'
import { readJson, writeJsonAtomic } from './jsonFile'

const DEFAULT_SETTINGS: AppSettings = {
  language: 'auto',
  theme: 'dark',
  outputMode: 'source',
  customOutputDir: null,
  imageConcurrency: Math.max(1, Math.min(4, Math.floor(os.cpus().length / 2))),
  audioConcurrency: Math.max(1, Math.min(3, Math.floor(os.cpus().length / 4))),
  notifications: true,
  revealAfterExport: false,
  confirmOnClose: true
}

function sanitize(input: Partial<AppSettings> | null): AppSettings {
  const merged = { ...DEFAULT_SETTINGS, ...(input ?? {}) }
  return {
    language: ['auto', 'zh', 'en'].includes(merged.language) ? merged.language : 'auto',
    theme: ['dark', 'light', 'system'].includes(merged.theme) ? merged.theme : 'dark',
    outputMode: merged.outputMode === 'custom' ? 'custom' : 'source',
    customOutputDir:
      typeof merged.customOutputDir === 'string' && merged.customOutputDir.trim()
        ? merged.customOutputDir
        : null,
    imageConcurrency: Math.max(1, Math.min(8, Math.round(Number(merged.imageConcurrency) || 3))),
    audioConcurrency: Math.max(1, Math.min(6, Math.round(Number(merged.audioConcurrency) || 2))),
    notifications: Boolean(merged.notifications),
    revealAfterExport: Boolean(merged.revealAfterExport),
    confirmOnClose: Boolean(merged.confirmOnClose)
  }
}

export class SettingsStore {
  private data: AppSettings = { ...DEFAULT_SETTINGS }
  private filePath = ''
  private writeChain: Promise<void> = Promise.resolve()
  private listeners = new Set<(settings: AppSettings) => void>()

  async init(userDataDir: string): Promise<void> {
    this.filePath = path.join(userDataDir, 'settings.json')
    this.data = sanitize(await readJson<Partial<AppSettings>>(this.filePath))
  }

  get(): AppSettings {
    return { ...this.data }
  }

  onChange(listener: (settings: AppSettings) => void): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  async update(patch: Partial<AppSettings>): Promise<AppSettings> {
    this.data = sanitize({ ...this.data, ...patch })
    const snapshot = this.get()
    // Chain writes so concurrent updates cannot interleave. A failed disk
    // write is logged and does not poison later writes in the chain.
    this.writeChain = this.writeChain
      .then(() => writeJsonAtomic(this.filePath, this.data))
      .catch((error) => log.error('Could not persist settings', error))
    await this.writeChain
    for (const listener of this.listeners) listener(snapshot)
    return snapshot
  }

  async reset(): Promise<AppSettings> {
    return this.update(DEFAULT_SETTINGS)
  }
}

export { DEFAULT_SETTINGS }
