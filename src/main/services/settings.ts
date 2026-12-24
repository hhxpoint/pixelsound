import os from 'node:os'
import path from 'node:path'
import type { AppSettings } from '../../shared/types'
import { readJson } from './jsonFile'
import { StagedJsonStore } from './stagedJsonStore'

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

function intInRange(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === 'number' ? value : Number.NaN
  if (!Number.isFinite(n)) return fallback
  return Math.max(min, Math.min(max, Math.round(n)))
}

export function sanitizeSettings(input: Partial<AppSettings> | null | undefined): AppSettings {
  const raw = input && typeof input === 'object' && !Array.isArray(input) ? input : {}
  const merged: Record<string, unknown> = { ...DEFAULT_SETTINGS, ...raw }
  return {
    language: ['auto', 'zh', 'en'].includes(merged.language as string)
      ? (merged.language as AppSettings['language'])
      : 'auto',
    theme: ['dark', 'light', 'system'].includes(merged.theme as string)
      ? (merged.theme as AppSettings['theme'])
      : 'dark',
    outputMode: merged.outputMode === 'custom' ? 'custom' : 'source',
    customOutputDir:
      typeof merged.customOutputDir === 'string' && merged.customOutputDir.trim()
        ? merged.customOutputDir.trim().slice(0, 1024)
        : null,
    imageConcurrency: intInRange(
      merged.imageConcurrency,
      1,
      8,
      DEFAULT_SETTINGS.imageConcurrency
    ),
    audioConcurrency: intInRange(
      merged.audioConcurrency,
      1,
      6,
      DEFAULT_SETTINGS.audioConcurrency
    ),
    notifications:
      typeof merged.notifications === 'boolean'
        ? merged.notifications
        : DEFAULT_SETTINGS.notifications,
    revealAfterExport:
      typeof merged.revealAfterExport === 'boolean'
        ? merged.revealAfterExport
        : DEFAULT_SETTINGS.revealAfterExport,
    confirmOnClose:
      typeof merged.confirmOnClose === 'boolean'
        ? merged.confirmOnClose
        : DEFAULT_SETTINGS.confirmOnClose
  }
}

export class SettingsStore {
  private store = new StagedJsonStore<AppSettings>(
    DEFAULT_SETTINGS,
    (value) => ({ ...value }),
    'settings'
  )
  private listeners = new Set<(settings: AppSettings) => void>()

  async init(userDataDir: string): Promise<void> {
    const filePath = path.join(userDataDir, 'settings.json')
    this.store.attachFile(filePath, sanitizeSettings(await readJson<Partial<AppSettings>>(filePath)))
  }

  get(): AppSettings {
    return this.store.getCommitted()
  }

  onChange(listener: (settings: AppSettings) => void): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  async update(patch: Partial<AppSettings>): Promise<AppSettings> {
    if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
      throw new Error('Invalid settings patch')
    }
    const { commit } = this.store.stage((current) => sanitizeSettings({ ...current, ...patch }))
    return commit((snapshot) => {
      for (const listener of this.listeners) listener(snapshot)
    })
  }

  async reset(): Promise<AppSettings> {
    return this.update(DEFAULT_SETTINGS)
  }
}

export { DEFAULT_SETTINGS }
