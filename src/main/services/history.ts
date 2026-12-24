import path from 'node:path'
import type { HistoryEntry } from '../../shared/types'
import { MAX_HISTORY_ENTRIES } from '../../shared/constants'
import { readJson } from './jsonFile'
import { StagedJsonStore } from './stagedJsonStore'

export function isHistoryEntry(value: unknown): value is HistoryEntry {
  if (!value || typeof value !== 'object') return false
  const entry = value as Record<string, unknown>
  return (
    typeof entry.id === 'string' &&
    entry.id.length > 0 &&
    (entry.kind === 'image' || entry.kind === 'audio') &&
    typeof entry.sourceName === 'string' &&
    typeof entry.sourcePath === 'string' &&
    typeof entry.outputPath === 'string' &&
    typeof entry.format === 'string' &&
    typeof entry.detail === 'string' &&
    (entry.outputSize === null ||
      (typeof entry.outputSize === 'number' && Number.isFinite(entry.outputSize))) &&
    typeof entry.finishedAt === 'number' &&
    Number.isFinite(entry.finishedAt) &&
    (entry.status === 'completed' || entry.status === 'failed') &&
    (entry.error === null || typeof entry.error === 'string')
  )
}

export class HistoryStore {
  private store = new StagedJsonStore<HistoryEntry[]>(
    [],
    (value) => value.map((entry) => ({ ...entry })),
    'history'
  )
  private listeners = new Set<(entries: HistoryEntry[]) => void>()

  async init(userDataDir: string): Promise<void> {
    const filePath = path.join(userDataDir, 'history.json')
    const loaded = await readJson<unknown>(filePath)
    const entries = Array.isArray(loaded)
      ? loaded.filter(isHistoryEntry).slice(0, MAX_HISTORY_ENTRIES)
      : []
    this.store.attachFile(filePath, entries)
  }

  list(): HistoryEntry[] {
    return this.store.getCommitted()
  }

  onChange(listener: (entries: HistoryEntry[]) => void): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  async add(entry: HistoryEntry): Promise<void> {
    if (!isHistoryEntry(entry)) throw new Error('Invalid history entry')
    const { commit } = this.store.stage((current) =>
      [entry, ...current.filter((item) => item.id !== entry.id)].slice(0, MAX_HISTORY_ENTRIES)
    )
    await commit((snapshot) => {
      for (const listener of this.listeners) listener(snapshot)
    })
  }

  async remove(id: string): Promise<void> {
    if (typeof id !== 'string' || !id) return
    const { commit } = this.store.stage((current) =>
      current.filter((entry) => entry.id !== id)
    )
    await commit((snapshot) => {
      for (const listener of this.listeners) listener(snapshot)
    })
  }

  async clear(): Promise<void> {
    const { commit } = this.store.stage(() => [])
    await commit((snapshot) => {
      for (const listener of this.listeners) listener(snapshot)
    })
  }
}
