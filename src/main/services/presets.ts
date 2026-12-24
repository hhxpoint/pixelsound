import { randomUUID } from 'node:crypto'
import path from 'node:path'
import type {
  AudioOutputOptions,
  ImageRecipe,
  PresetKind,
  PresetSnapshot
} from '../../shared/types'
import {
  buildAudioPreset,
  buildImagePreset,
  parsePresetFile,
  type PresetStoreState
} from '../../shared/presets'
import { readJson } from './jsonFile'
import { StagedJsonStore } from './stagedJsonStore'

export class PresetStore {
  private store = new StagedJsonStore<PresetStoreState>(
    { image: [], audio: [] },
    (value) => structuredClone(value),
    'presets'
  )
  private listeners = new Set<(snapshot: PresetSnapshot) => void>()

  async init(userDataDir: string): Promise<void> {
    const filePath = path.join(userDataDir, 'presets.json')
    const loaded = parsePresetFile(await readJson<unknown>(filePath))
    this.store.attachFile(filePath, loaded)
  }

  list(): PresetSnapshot {
    return this.store.getCommitted()
  }

  onChange(listener: (snapshot: PresetSnapshot) => void): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  async saveImage(input: {
    id?: string
    name: string
    recipe: ImageRecipe
  }): Promise<PresetSnapshot> {
    const entry = buildImagePreset(
      { id: input?.id, name: input?.name, recipe: input?.recipe as ImageRecipe },
      this.list().image,
      Date.now(),
      () => randomUUID()
    )
    const { commit } = this.store.stage((current) => ({
      ...current,
      image: [entry, ...current.image.filter((item) => item.id !== entry.id)]
    }))
    return commit((snapshot) => this.emit(snapshot))
  }

  async saveAudio(input: {
    id?: string
    name: string
    options: AudioOutputOptions
  }): Promise<PresetSnapshot> {
    const entry = buildAudioPreset(
      { id: input?.id, name: input?.name, options: input?.options as AudioOutputOptions },
      this.list().audio,
      Date.now(),
      () => randomUUID()
    )
    const { commit } = this.store.stage((current) => ({
      ...current,
      audio: [entry, ...current.audio.filter((item) => item.id !== entry.id)]
    }))
    return commit((snapshot) => this.emit(snapshot))
  }

  async remove(kind: PresetKind, id: string): Promise<PresetSnapshot> {
    if (kind !== 'image' && kind !== 'audio') throw new Error('Invalid preset kind')
    if (typeof id !== 'string' || !id) throw new Error('Invalid preset id')
    const { commit } = this.store.stage((current) => ({
      ...current,
      [kind]: current[kind].filter((item) => item.id !== id)
    }))
    return commit((snapshot) => this.emit(snapshot))
  }

  private emit(snapshot: PresetSnapshot): void {
    for (const listener of this.listeners) listener(snapshot)
  }
}
