import { create } from 'zustand'
import type {
  AppSettings,
  AppView,
  HistoryEntry,
  Job,
  Locale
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
  load: () => Promise<void>
  setView: (view: AppView) => void
  openPalette: () => void
  closePalette: () => void
  updateSettings: (patch: Partial<AppSettings>) => Promise<AppSettings>
  toggleTheme: () => Promise<void>
}

let settingsSubscribed = false

export const useAppStore = create<AppState>((set, get) => ({
  settings: null,
  locale: 'en',
  view: 'home',
  paletteOpen: false,
  booted: false,
  bootError: null,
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
  toggleTheme: async () => {
    const current = get().settings
    if (!current) return
    const prefersDark =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches
    const isDark = current.theme === 'dark' || (current.theme === 'system' && prefersDark)
    await get().updateSettings({ theme: isDark ? 'light' : 'dark' })
  }
}))

export function useResolvedTheme(): 'dark' | 'light' {
  const theme = useAppStore((state) => state.settings?.theme ?? 'dark')
  if (theme === 'dark' || theme === 'light') return theme
  if (typeof window === 'undefined') return 'dark'
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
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
