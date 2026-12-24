import { useSyncExternalStore } from 'react'
import { create } from 'zustand'
import type {
  AppSettings,
  AppView,
  AudioOutputOptions,
  AudioPreset,
  HistoryEntry,
  ImagePreset,
  ImageRecipe,
  Job,
  Locale,
  PresetKind,
  PresetSnapshot
} from '@shared/types'

function resolveLocale(settings: AppSettings): Locale {
  if (settings.language === 'zh' || settings.language === 'en') return settings.language
  const candidate =
    typeof navigator !== 'undefined' ? navigator.language : 'en'
  return candidate.toLowerCase().startsWith('zh') ? 'zh' : 'en'
}

interface AppState {
  settings: AppSettings | null
  locale: Locale
  view: AppView
  paletteOpen: boolean
  booted: boolean
  bootError: string | null
  studioRecipeForBatch: ImageRecipe | null
  studioRecipeLabel: string | null
  load: () => Promise<void>
  setView: (view: AppView) => void
  openPalette: () => void
  closePalette: () => void
  updateSettings: (patch: Partial<AppSettings>) => Promise<AppSettings>
  resetSettings: () => Promise<AppSettings>
  toggleTheme: () => Promise<void>
  setStudioRecipeForBatch: (recipe: ImageRecipe | null, label?: string | null) => void
}

let settingsSubscribed = false

export const useAppStore = create<AppState>((set, get) => ({
  settings: null,
  locale: 'en',
  view: 'home',
  paletteOpen: false,
  booted: false,
  bootError: null,
  studioRecipeForBatch: null,
  studioRecipeLabel: null,
  load: async () => {
    try {
      const settings = await window.pixelsound.settings.get()
      set({
        settings,
        locale: resolveLocale(settings),
        booted: true,
        bootError: null
      })
      if (!settingsSubscribed) {
        settingsSubscribed = true
        window.pixelsound.settings.onChange((next) => {
          set({ settings: next, locale: resolveLocale(next) })
        })
      }
    } catch (error) {
      set({
        booted: true,
        bootError: error instanceof Error ? error.message : String(error)
      })
    }
  },
  setView: (view) => set({ view, paletteOpen: false }),
  openPalette: () => set({ paletteOpen: true }),
  closePalette: () => set({ paletteOpen: false }),
  updateSettings: async (patch) => {
    const next = await window.pixelsound.settings.update(patch)
    set({ settings: next, locale: resolveLocale(next) })
    return next
  },
  resetSettings: async () => {
    const next = await window.pixelsound.settings.reset()
    set({ settings: next, locale: resolveLocale(next) })
    return next
  },
  toggleTheme: async () => {
    const current = get().settings
    if (!current) return
    const prefersDark =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches
    const isDark = current.theme === 'dark' || (current.theme === 'system' && prefersDark)
    await get().updateSettings({ theme: isDark ? 'light' : 'dark' })
  },
  setStudioRecipeForBatch: (recipe, label = null) =>
    set({ studioRecipeForBatch: recipe, studioRecipeLabel: label })
}))

function subscribeSystemDark(onStoreChange: () => void): () => void {
  if (typeof window === 'undefined') return () => undefined
  const media = window.matchMedia('(prefers-color-scheme: dark)')
  media.addEventListener('change', onStoreChange)
  return () => media.removeEventListener('change', onStoreChange)
}

function getSystemDarkSnapshot(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches
}

export function useResolvedTheme(): 'dark' | 'light' {
  const theme = useAppStore((state) => state.settings?.theme ?? 'dark')
  const systemDark = useSyncExternalStore(
    subscribeSystemDark,
    getSystemDarkSnapshot,
    () => true
  )
  return theme === 'dark' || theme === 'light' ? theme : systemDark ? 'dark' : 'light'
}

interface JobsState {
  jobs: Job[]
  init: () => void
  cancel: (id: string) => Promise<void>
  retry: (id: string) => Promise<void>
  clearFinished: () => Promise<void>
}

let jobsSubscribed = false

export const useJobsStore = create<JobsState>((set, get) => ({
  jobs: [],
  init: () => {
    if (jobsSubscribed) return
    jobsSubscribed = true
    void window.pixelsound.jobs
      .list()
      .then((jobs) => set({ jobs }))
      .catch(() => undefined)
    window.pixelsound.jobs.onUpdate((jobs) => set({ jobs }))
  },
  cancel: async (id) => {
    await window.pixelsound.jobs.cancel(id)
  },
  retry: async (id) => {
    await window.pixelsound.jobs.retry(id)
  },
  clearFinished: async () => {
    await window.pixelsound.jobs.clearFinished()
    set({ jobs: get().jobs.filter((job) => !['completed', 'failed', 'canceled'].includes(job.status)) })
  }
}))

interface HistoryState {
  entries: HistoryEntry[]
  init: () => void
  remove: (id: string) => Promise<void>
  clear: () => Promise<void>
}

let historySubscribed = false

export const useHistoryStore = create<HistoryState>((set) => ({
  entries: [],
  init: () => {
    if (historySubscribed) return
    historySubscribed = true
    void window.pixelsound.history
      .list()
      .then((entries) => set({ entries }))
      .catch(() => undefined)
    window.pixelsound.history.onChange((entries) => set({ entries }))
  },
  remove: async (id) => {
    await window.pixelsound.history.remove(id)
  },
  clear: async () => {
    await window.pixelsound.history.clear()
  }
}))

interface PresetsState {
  snapshot: PresetSnapshot
  loaded: boolean
  init: () => void
  saveImage: (input: { id?: string; name: string; recipe: ImageRecipe }) => Promise<ImagePreset>
  saveAudio: (input: { id?: string; name: string; options: AudioOutputOptions }) => Promise<AudioPreset>
  remove: (kind: PresetKind, id: string) => Promise<void>
}

let presetsSubscribed = false

export const usePresetsStore = create<PresetsState>((set, get) => ({
  snapshot: { image: [], audio: [] },
  loaded: false,
  init: () => {
    if (presetsSubscribed) return
    presetsSubscribed = true
    void window.pixelsound.presets
      .list()
      .then((snapshot) => set({ snapshot, loaded: true }))
      .catch(() => set({ loaded: true }))
    window.pixelsound.presets.onChange((snapshot) => set({ snapshot, loaded: true }))
  },
  saveImage: async (input) => {
    const beforeIds = new Set(get().snapshot.image.map((item) => item.id))
    const snapshot = await window.pixelsound.presets.saveImage(input)
    set({ snapshot, loaded: true })
    const saved =
      (input.id ? snapshot.image.find((item) => item.id === input.id) : undefined) ??
      snapshot.image.find((item) => !beforeIds.has(item.id)) ??
      snapshot.image.find((item) => item.name === input.name)
    if (!saved) throw new Error('Preset was not persisted')
    return saved
  },
  saveAudio: async (input) => {
    const beforeIds = new Set(get().snapshot.audio.map((item) => item.id))
    const snapshot = await window.pixelsound.presets.saveAudio(input)
    set({ snapshot, loaded: true })
    const saved =
      (input.id ? snapshot.audio.find((item) => item.id === input.id) : undefined) ??
      snapshot.audio.find((item) => !beforeIds.has(item.id)) ??
      snapshot.audio.find((item) => item.name === input.name)
    if (!saved) throw new Error('Preset was not persisted')
    return saved
  },
  remove: async (kind, id) => {
    const snapshot = await window.pixelsound.presets.remove(kind, id)
    set({ snapshot, loaded: true })
  }
}))
