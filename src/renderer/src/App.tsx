import { useEffect, useState, type ReactNode } from 'react'
import { Toaster } from 'sonner'
import { AlertTriangle, RotateCcw } from 'lucide-react'
import type { AppView } from '@shared/types'
import { useAppStore, useHistoryStore, useJobsStore } from './stores'
import { useT } from './lib/i18n'
import { cn } from './lib/cn'
import { BrandMark, CommandPalette, Sidebar, Titlebar } from './components/chrome'
import { Button, TooltipProvider } from './components/primitives'
import HomePage from './features/HomePage'
import ImageStudio from './features/ImageStudio'
import BatchImages from './features/BatchImages'
import AudioStudio from './features/AudioStudio'
import QueuePage from './features/QueuePage'
import HistoryPage from './features/HistoryPage'
import SettingsPage from './features/SettingsPage'

const VIEW_KEYS: Record<AppView, string> = {
  home: 'Home',
  studio: 'Image Studio',
  batch: 'Batch Convert',
  audio: 'Audio Studio',
  queue: 'Queue',
  history: 'History',
  settings: 'Settings'
}

const ORDERED_VIEWS: AppView[] = ['home', 'studio', 'batch', 'audio', 'queue', 'history', 'settings']

function Splash(): JSX.Element {
  return (
    <div className="relative flex h-full items-center justify-center overflow-hidden bg-canvas">
      <div className="ambient-bg" />
      <div className="relative z-10 flex flex-col items-center">
        <BrandMark size={58} />
        <div className="mt-5 font-display text-[15px] font-semibold tracking-[0.18em] text-ink">
          PIXELSOUND
        </div>
        <div className="mt-2 h-[2px] w-24 overflow-hidden rounded-full bg-line">
          <div className="h-full w-1/2 animate-[shimmer_1.2s_linear_infinite] rounded-full bg-gradient-to-r from-transparent via-accent to-transparent" />
        </div>
      </div>
    </div>
  )
}

function PageFrame({ active, children }: { active: boolean; children: ReactNode }): JSX.Element {
  return (
    <section
      className={cn('h-full', active ? 'page-enter block' : 'hidden')}
      aria-hidden={!active}
    >
      {children}
    </section>
  )
}

export default function App(): JSX.Element {
  const booted = useAppStore((state) => state.booted)
  const bootError = useAppStore((state) => state.bootError)
  const settings = useAppStore((state) => state.settings)
  const load = useAppStore((state) => state.load)
  const view = useAppStore((state) => state.view)
  const setView = useAppStore((state) => state.setView)
  const locale = useAppStore((state) => state.locale)
  const paletteOpen = useAppStore((state) => state.paletteOpen)
  const openPalette = useAppStore((state) => state.openPalette)
  const closePalette = useAppStore((state) => state.closePalette)
  const t = useT()
  const jobsInit = useJobsStore((state) => state.init)
  const historyInit = useHistoryStore((state) => state.init)
  const theme = settings?.theme ?? 'dark'
  const [systemDark, setSystemDark] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : true
  )
  const [visited, setVisited] = useState<AppView[]>(['home'])
  const resolvedTheme = theme === 'system' ? (systemDark ? 'dark' : 'light') : theme

  useEffect(() => {
    void load()
    jobsInit()
    historyInit()
  }, [load, jobsInit, historyInit])

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const listener = (event: MediaQueryListEvent) => setSystemDark(event.matches)
    media.addEventListener('change', listener)
    return () => media.removeEventListener('change', listener)
  }, [])

  useEffect(() => {
    const preventFileNavigation = (event: DragEvent) => {
      if (event.dataTransfer?.types.includes('Files')) event.preventDefault()
    }
    window.addEventListener('dragover', preventFileNavigation)
    window.addEventListener('drop', preventFileNavigation)
    return () => {
      window.removeEventListener('dragover', preventFileNavigation)
      window.removeEventListener('drop', preventFileNavigation)
    }
  }, [])

  useEffect(() => {
    const root = document.documentElement
    root.classList.toggle('light', resolvedTheme === 'light')
    root.classList.toggle('dark', resolvedTheme === 'dark')
    root.lang = locale === 'zh' ? 'zh-CN' : 'en'
    document.title = `Pixelsound — ${t(VIEW_KEYS[view])}`
  }, [resolvedTheme, locale, view, t])

  useEffect(() => {
    if (!visited.includes(view)) {
      setVisited((current) => [...current, view])
    }
  }, [view, visited])

  useEffect(() => {
    if (!booted || !settings) return
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      const typing =
        target?.closest('input, textarea, select, [contenteditable="true"]') !== null
      const mod = event.ctrlKey || event.metaKey
      if (mod && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        if (paletteOpen) closePalette()
        else openPalette()
        return
      }
      if (typing || paletteOpen) return
      if (mod && event.key === ',') {
        event.preventDefault()
        setView('settings')
        return
      }
      if (mod && event.key.toLowerCase() === 'o') {
        event.preventDefault()
        if (view === 'audio') {
          setView('audio')
          setTimeout(() => window.dispatchEvent(new Event('ps:import-audio')), 60)
        } else if (view === 'batch') {
          setView('batch')
          setTimeout(() => window.dispatchEvent(new Event('ps:add-images')), 60)
        } else {
          setView('studio')
          setTimeout(() => window.dispatchEvent(new Event('ps:open-image')), 60)
        }
        return
      }
      if (mod && /^[1-7]$/.test(event.key)) {
        event.preventDefault()
        setView(ORDERED_VIEWS[Number(event.key) - 1])
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [booted, settings, paletteOpen, view, openPalette, closePalette, setView])

  if (!booted) return <Splash />

  if (!settings) {
    return (
      <div className="flex h-full items-center justify-center bg-canvas">
        <div className="panel w-[420px] p-6 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-neg/25 bg-neg/10">
            <AlertTriangle className="h-5 w-5 text-neg" />
          </div>
          <div className="text-[14px] font-semibold text-ink">{t('Something went wrong')}</div>
          <p className="mt-2 text-[11.5px] leading-relaxed text-muted">{bootError}</p>
          <Button
            className="mt-5"
            variant="secondary"
            icon={<RotateCcw className="h-3.5 w-3.5" />}
            onClick={() => void load()}
          >
            {t('Retry')}
          </Button>
        </div>
      </div>
    )
  }

  const renderPage = (page: AppView): ReactNode => {
    switch (page) {
      case 'home':
        return <HomePage />
      case 'studio':
        return <ImageStudio />
      case 'batch':
        return <BatchImages />
      case 'audio':
        return <AudioStudio />
      case 'queue':
        return <QueuePage />
      case 'history':
        return <HistoryPage />
      case 'settings':
        return <SettingsPage />
      default:
        return null
    }
  }

  return (
    <TooltipProvider>
      <div className="relative flex h-full flex-col overflow-hidden bg-canvas">
        <div className="ambient-bg" />
        <div className="relative z-10 flex min-h-0 flex-1 flex-col">
          <Titlebar />
          <div className="flex min-h-0 flex-1">
            <Sidebar />
            <main className="relative min-w-0 flex-1 overflow-hidden bg-canvas/20">
              {ORDERED_VIEWS.filter((page) => visited.includes(page)).map((page) => (
                <PageFrame key={page} active={page === view}>
                  {renderPage(page)}
                </PageFrame>
              ))}
            </main>
          </div>
        </div>
        <CommandPalette />
        <Toaster
          position="bottom-right"
          theme={resolvedTheme}
          gap={8}
          offset={20}
          toastOptions={{
            classNames: {
              toast: 'ps-toast',
              title: 'text-ink',
              description: 'text-muted'
            }
          }}
        />
      </div>
    </TooltipProvider>
  )
}
