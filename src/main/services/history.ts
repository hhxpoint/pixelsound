import path from 'node:path'
import log from 'electron-log/main'
import type { HistoryEntry } from '../../shared/types'
import { MAX_HISTORY_ENTRIES } from '../../shared/constants'
import { readJson, writeJsonAtomic } from './jsonFile'

function isEntry(value: unknown): value is HistoryEntry {
  if (!value || typeof value !== 'object') return false
  const entry = value as HistoryEntry
  return (
    typeof entry.id === 'string' &&
    (entry.kind === 'image' || entry.kind === 'audio') &&
    typeof entry.outputPath === 'string' &&
    typeof entry.finishedAt === 'number'
  )
}

export class HistoryStore {
  private entries: HistoryEntry[] = []
  private filePath = ''
  private writeChain: Promise<void> = Promise.resolve()
  private listeners = new Set<(entries: HistoryEntry[]) => void>()

  async init(userDataDir: string): Promise<void> {
    this.filePath = path.join(userDataDir, 'history.json')
    const loaded = await readJson<unknown>(this.filePath)
    if (Array.isArray(loaded)) {
      this.entries = loaded.filter(isEntry).slice(0, MAX_HISTORY_ENTRIES)
    }
  }

  list(): HistoryEntry[] {
    return this.entries.map((entry) => ({ ...entry }))
  }

  onChange(listener: (entries: HistoryEntry[]) => void): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  async add(entry: HistoryEntry): Promise<void> {
    this.entries = [entry, ...this.entries.filter((item) => item.id !== entry.id)].slice(
      0,
      MAX_HISTORY_ENTRIES
    )
    await this.persist()
  }

  async remove(id: string): Promise<void> {
    this.entries = this.entries.filter((entry) => entry.id !== id)
    await this.persist()
  }

  async clear(): Promise<void> {
    this.entries = []
    await this.persist()
  }

  private async persist(): Promise<void> {
    const snapshot = this.list()
    // Same chain discipline as SettingsStore: serialize writes, never let a
    // failed write poison subsequent ones.
    this.writeChain = this.writeChain
      .then(() => writeJsonAtomic(this.filePath, this.entries))
      .catch((error) => log.error('Could not persist history', error))
    await this.writeChain
    for (const listener of this.listeners) listener(snapshot)
  }
}
