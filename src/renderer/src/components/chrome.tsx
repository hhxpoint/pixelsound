import { useEffect, useMemo, useRef, useState, useId } from 'react'
import {
  AudioWaveform,
  CheckCircle2,
  ChevronRight,
  Command,
  Code2,
  Heart,
  History,
  Image as ImageIcon,
  Layers3,
  LayoutDashboard,
  ListChecks,
  LockKeyhole,
  Maximize2,
  Minimize2,
  Minus,
  Moon,
  Search,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Trash2,
  X,
  FolderOpen,
  Palette
} from 'lucide-react'
import type { AppView } from '@shared/types'
import { useAppStore, useJobsStore, useResolvedTheme } from '../stores'
import { useT } from '../lib/i18n'
import { cn } from '../lib/cn'
import { GithubIcon, Kbd, Tip } from './primitives'

/* ------------------------------------------------------------------ */
/* Brand                                                               */
/* ------------------------------------------------------------------ */

export function BrandMark({
  size = 26,
  className,
  glow = true
}: {
  size?: number
  className?: string
  glow?: boolean
}): JSX.Element {
  const rawId = useId().replace(/:/g, '')
  const tile = `tile-${rawId}`
  const wave = `wave-${rawId}`
  return (
    <span
      className={cn('relative inline-flex shrink-0 items-center justify-center', className)}
      style={{ width: size, height: size }}
    >
      {glow ? (
        <span
          className="absolute inset-0 rounded-[30%] bg-accent/30 blur-lg"
          aria-hidden="true"
        />
      ) : null}
      <svg
        width={size}
        height={size}
        viewBox="0 0 40 40"
        fill="none"
        className="relative"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={tile} x1="3" y1="1" x2="37" y2="39" gradientUnits="userSpaceOnUse">
            <stop stopColor="#1B1E2C" />
            <stop offset="0.6" stopColor="#0C0E16" />
            <stop offset="1" stopColor="#080A0F" />
          </linearGradient>
          <linearGradient id={wave} x1="12" y1="11" x2="28" y2="30" gradientUnits="userSpaceOnUse">
            <stop stopColor="#B7ADFF" />
            <stop offset="0.52" stopColor="#7C6CFF" />
            <stop offset="1" stopColor="#5EEAD4" />
          </linearGradient>
        </defs>
        <rect width="40" height="40" rx="10.5" fill={`url(#${tile})`} />
        <rect x="0.6" y="0.6" width="38.8" height="38.8" rx="10" stroke="white" strokeOpacity="0.09" strokeWidth="1.2" />
        <rect x="11.6" y="17.1" width="2.5" height="6.4" rx="1.25" fill={`url(#${wave})`} />
        <rect x="15.9" y="13" width="2.5" height="14" rx="1.25" fill={`url(#${wave})`} />
        <rect x="20.2" y="10.3" width="2.5" height="19.4" rx="1.25" fill={`url(#${wave})`} />
        <rect x="24.5" y="13.7" width="2.5" height="12.6" rx="1.25" fill={`url(#${wave})`} />
        <rect x="28.8" y="16.9" width="2.5" height="6.8" rx="1.25" fill={`url(#${wave})`} />
        <circle cx="31.1" cy="10.1" r="1.9" fill="#FF8A66" />
      </svg>
    </span>
  )
}

/* ------------------------------------------------------------------ */
/* Title bar                                                           */
/* ------------------------------------------------------------------ */

const WINDOW_VIEW_LABELS: Record<AppView, string> = {
  home: 'Home',
  studio: 'Image Studio',
  batch: 'Batch Convert',
  audio: 'Audio Studio',
  queue: 'Queue',
  history: 'History',
  settings: 'Settings'
}

export function Titlebar(): JSX.Element {
  const t = useT()
  const view = useAppStore((state) => state.view)
  const openPalette = useAppStore((state) => state.openPalette)
  const [maximized, setMaximized] = useState(false)
  const [isMac, setIsMac] = useState(false)

  useEffect(() => {
    setIsMac(window.pixelsound.platform === 'darwin')
    void window.pixelsound.window.isMaximized().then(setMaximized)
    return window.pixelsound.window.onMaximizeChange(setMaximized)
  }, [])

  return (
    <header className="relative z-30 flex h-[46px] shrink-0 items-stretch border-b border-line/60 bg-canvas/60 backdrop-blur-xl">
      <div
        className="drag-region flex min-w-0 flex-1 items-center gap-3 pl-4"
        onDoubleClick={() => window.pixelsound.window.toggleMaximize()}
      >
        <BrandMark size={23} />
        <div className="flex items-baseline gap-2">
          <span className="font-display text-[13px] font-semibold tracking-[-0.02em] text-ink">
            Pixelsound
          </span>
          <span className="rounded border border-line/80 bg-raised/70 px-1 py-px font-mono text-[8px] font-semibold uppercase tracking-[0.16em] text-faint">
            Studio
          </span>
        </div>
        <ChevronRight className="h-3 w-3 text-faint/50" />
        <span className="truncate text-[11px] font-medium text-muted">{t(WINDOW_VIEW_LABELS[view])}</span>
      </div>

      <div className="no-drag flex items-center gap-1.5 px-2">
        <button
          type="button"
          onClick={openPalette}
          className="btn-press focus-ring group flex h-7 items-center gap-2 rounded-lg border border-line/60 bg-raised/40 px-2.5 text-[11px] text-faint transition hover:border-line hover:bg-raised hover:text-muted"
        >
          <Search className="h-3 w-3" />
          <span className="hidden lg:inline">{t('Search or jump to…')}</span>
          <span className="ml-1 hidden items-center gap-1 lg:flex">
            <Kbd>{isMac ? '⌘' : 'Ctrl'}</Kbd>
            <Kbd>K</Kbd>
          </span>
        </button>
      </div>

      <div className="no-drag flex items-stretch border-l border-line/40">
        <button
          type="button"
          aria-label="Minimize"
          onClick={() => window.pixelsound.window.minimize()}
          className="group flex w-[46px] items-center justify-center text-muted transition-colors hover:bg-ink/[0.06] hover:text-ink"
        >
          <Minus className="h-3.5 w-3.5" strokeWidth={1.6} />
        </button>
        <button
          type="button"
          aria-label={maximized ? 'Restore' : 'Maximize'}
          onClick={() => window.pixelsound.window.toggleMaximize()}
          className="group flex w-[46px] items-center justify-center text-muted transition-colors hover:bg-ink/[0.06] hover:text-ink"
        >
          {maximized ? (
            <Minimize2 className="h-3 w-3" strokeWidth={1.6} />
          ) : (
            <Maximize2 className="h-3 w-3" strokeWidth={1.6} />
          )}
        </button>
        <button
          type="button"
          aria-label="Close"
          onClick={() => window.pixelsound.window.close()}
          className="flex w-[46px] items-center justify-center text-muted transition-colors hover:bg-[#e5484d] hover:text-white"
        >
          <X className="h-3.5 w-3.5" strokeWidth={1.6} />
        </button>
      </div>
    </header>
  )
}

/* ------------------------------------------------------------------ */
/* Sidebar                                                             */
/* ------------------------------------------------------------------ */

const NAV_GROUP_ONE: { view: AppView; label: string; icon: typeof ImageIcon }[] = [
  { view: 'studio', label: 'Image Studio', icon: SlidersHorizontal },
  { view: 'batch', label: 'Batch Convert', icon: Layers3 }
]

const NAV_GROUP_TWO: { view: AppView; label: string; icon: typeof ImageIcon }[] = [
  { view: 'audio', label: 'Audio Studio', icon: AudioWaveform }
]

const NAV_GROUP_THREE: { view: AppView; label: string; icon: typeof ImageIcon }[] = [
  { view: 'queue', label: 'Queue', icon: ListChecks },
  { view: 'history', label: 'History', icon: History }
]

function NavItem({
  view,
  label,
  icon: Icon
}: {
  view: AppView
  label: string
  icon: typeof ImageIcon
}): JSX.Element {
  const t = useT()
  const active = useAppStore((state) => state.view === view)
  const setView = useAppStore((state) => state.setView)
  const jobs = useJobsStore((state) => state.jobs)
  const activeJobs = jobs.filter((job) => ['queued', 'running'].includes(job.status)).length
  const showBadge = view === 'queue' && activeJobs > 0

  return (
    <button
      type="button"
      onClick={() => setView(view)}
      className={cn(
        'group relative flex h-[34px] w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-[12px] font-medium transition-all duration-150',
        active
          ? 'bg-ink/[0.06] text-ink'
          : 'text-muted hover:bg-ink/[0.035] hover:text-ink'
      )}
    >
      {active ? (
        <span className="absolute left-0 top-1/2 h-3.5 w-[2px] -translate-y-1/2 rounded-full bg-accent shadow-[0_0_10px_rgb(var(--c-accent)/0.8)]" />
      ) : null}
      <Icon
        className={cn(
          'h-[15px] w-[15px] shrink-0 transition-colors',
          active ? 'text-accent' : 'text-faint group-hover:text-muted'
        )}
        strokeWidth={1.7}
      />
      <span className="min-w-0 flex-1 truncate">{t(label)}</span>
      {showBadge ? (
        <span className="flex h-[17px] min-w-[17px] items-center justify-center rounded-full bg-accent/15 px-1 font-mono text-[9px] font-semibold text-accent">
          {activeJobs}
        </span>
      ) : null}
    </button>
  )
}

export function Sidebar(): JSX.Element {
  const t = useT()
  const view = useAppStore((state) => state.view)
  const setView = useAppStore((state) => state.setView)
  const settings = useAppStore((state) => state.settings)
  const updateSettings = useAppStore((state) => state.updateSettings)
  const toggleTheme = useAppStore((state) => state.toggleTheme)
  const locale = useAppStore((state) => state.locale)
  const theme = useResolvedTheme()
  const version = window.pixelsound.versions.app

  return (
    <aside className="relative z-20 flex w-[236px] shrink-0 flex-col border-r border-line/50 bg-canvas/40">
      <div className="flex-1 overflow-y-auto px-3 pb-4 pt-4">
        <button
          type="button"
          onClick={() => setView('home')}
          className={cn(
            'group relative flex h-[36px] w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-[12px] font-medium transition-colors',
            view === 'home' ? 'bg-ink/[0.06] text-ink' : 'text-muted hover:bg-ink/[0.035] hover:text-ink'
          )}
        >
          {view === 'home' ? (
            <span className="absolute left-0 top-1/2 h-3.5 w-[2px] -translate-y-1/2 rounded-full bg-accent shadow-[0_0_10px_rgb(var(--c-accent)/0.8)]" />
          ) : null}
          <LayoutDashboard
            className={cn('h-[15px] w-[15px]', view === 'home' ? 'text-accent' : 'text-faint')}
            strokeWidth={1.7}
          />
          {t('Home')}
        </button>

        <div className="mt-5">
          <div className="eyebrow mb-2 px-2.5">{t('Workspace')}</div>
          <div className="space-y-0.5">
            {NAV_GROUP_ONE.map((item) => (
              <NavItem key={item.view} {...item} />
            ))}
          </div>
        </div>

        <div className="mt-5">
          <div className="eyebrow mb-2 px-2.5">{t('Sound')}</div>
          <div className="space-y-0.5">
            {NAV_GROUP_TWO.map((item) => (
              <NavItem key={item.view} {...item} />
            ))}
          </div>
        </div>

        <div className="mt-5">
          <div className="eyebrow mb-2 px-2.5">{t('System')}</div>
          <div className="space-y-0.5">
            {NAV_GROUP_THREE.map((item) => (
              <NavItem key={item.view} {...item} />
            ))}
          </div>
        </div>

        <div className="mt-6 px-0.5">
          <div className="relative overflow-hidden rounded-xl border border-line/60 bg-raised/60 p-3">
            <div className="absolute -right-6 -top-7 h-16 w-16 rounded-full bg-pos/10 blur-2xl" />
            <div className="flex items-center gap-2">
              <span className="relative flex h-1.5 w-1.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-pos opacity-50" />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-pos" />
              </span>
              <span className="text-[10.5px] font-semibold text-ink">{t('On-device engine')}</span>
            </div>
            <p className="mt-1.5 text-[9.5px] leading-relaxed text-faint">
              {t('No uploads. No tracking.')}
            </p>
            <div className="mt-2 flex items-center gap-1 font-mono text-[8.5px] uppercase tracking-[0.08em] text-faint/70">
              <LockKeyhole className="h-2.5 w-2.5" />
              Sharp · FFmpeg · Local
            </div>
          </div>
        </div>
      </div>

      <div className="shrink-0 border-t border-line/50 p-3">
        <button
          type="button"
          onClick={() => setView('settings')}
          className={cn(
            'group flex h-[32px] w-full items-center gap-2.5 rounded-lg px-2.5 text-[11.5px] font-medium transition-colors',
            view === 'settings' ? 'bg-ink/[0.06] text-ink' : 'text-muted hover:bg-ink/[0.035] hover:text-ink'
          )}
        >
          <Settings className={cn('h-[15px] w-[15px]', view === 'settings' ? 'text-accent' : 'text-faint')} strokeWidth={1.7} />
          {t('Settings')}
          <span className="ml-auto font-mono text-[9px] text-faint">v{version || '0.1.0'}</span>
        </button>

        <div className="mt-1.5 flex items-center gap-1 px-1">
          <div className="flex h-6 items-center rounded-md border border-line/60 bg-raised/40 p-0.5">
            <button
              type="button"
              onClick={() => void updateSettings({ language: 'zh' })}
              className={cn(
                'flex h-5 items-center rounded px-1.5 text-[9.5px] font-medium transition-colors',
                locale === 'zh' ? 'bg-ink/[0.07] text-ink' : 'text-faint hover:text-muted'
              )}
            >
              中
            </button>
            <button
              type="button"
              onClick={() => void updateSettings({ language: 'en' })}
              className={cn(
                'flex h-5 items-center rounded px-1.5 text-[9.5px] font-medium transition-colors',
                locale === 'en' ? 'bg-ink/[0.07] text-ink' : 'text-faint hover:text-muted'
              )}
            >
              EN
            </button>
          </div>
          <div className="ml-auto flex items-center gap-0.5">
            <Tip label={t('Toggle theme')}>
              <button
                type="button"
                onClick={() => void toggleTheme()}
                aria-label={t('Toggle theme')}
                className="btn-press flex h-6 w-6 items-center justify-center rounded-md text-faint transition-colors hover:bg-ink/[0.05] hover:text-ink"
              >
                {theme === 'dark' ? <Sun className="h-3 w-3" /> : <Moon className="h-3 w-3" />}
              </button>
            </Tip>
            <Tip label={t('View on GitHub')}>
              <button
                type="button"
                onClick={() =>
                  void window.pixelsound.system.openExternal('https://github.com/hhxpoint/pixelsound')
                }
                aria-label={t('View on GitHub')}
                className="btn-press flex h-6 w-6 items-center justify-center rounded-md text-faint transition-colors hover:bg-ink/[0.05] hover:text-ink"
              >
                <GithubIcon className="h-3 w-3" />
              </button>
            </Tip>
          </div>
        </div>
        <div className="mt-1.5 flex items-center gap-1.5 px-1 text-[8.5px] text-faint/60">
          <Sparkles className="h-2.5 w-2.5" />
          <span>{t('Studio · Build 0.1')}</span>
        </div>
      </div>
    </aside>
  )
}

/* ------------------------------------------------------------------ */
/* Command palette                                                     */
/* ------------------------------------------------------------------ */

interface CommandItem {
  id: string
  label: string
  group: string
  icon: typeof Search
  shortcut?: string
  run: () => void | Promise<void>
}

export function CommandPalette(): JSX.Element | null {
  const t = useT()
  const open = useAppStore((state) => state.paletteOpen)
  const close = useAppStore((state) => state.closePalette)
  const setView = useAppStore((state) => state.setView)
  const view = useAppStore((state) => state.view)
  const toggleTheme = useAppStore((state) => state.toggleTheme)
  const clearFinished = useJobsStore((state) => state.clearFinished)
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    setQuery('')
    setActiveIndex(0)
    const timer = setTimeout(() => inputRef.current?.focus(), 30)
    return () => clearTimeout(timer)
  }, [open])

  const commands = useMemo<CommandItem[]>(() => {
    const navigate = (target: AppView) => () => setView(target)
    const openImage = () => {
      setView('studio')
      setTimeout(() => window.dispatchEvent(new Event('ps:open-image')), 80)
    }
    const addImages = () => {
      setView('batch')
      setTimeout(() => window.dispatchEvent(new Event('ps:add-images')), 80)
    }
    const openAudio = () => {
      setView('audio')
      setTimeout(() => window.dispatchEvent(new Event('ps:import-audio')), 80)
    }
    return [
      { id: 'home', label: t('Home'), group: t('Navigation'), icon: LayoutDashboard, shortcut: 'Ctrl 1', run: navigate('home') },
      { id: 'studio', label: t('Image Studio'), group: t('Navigation'), icon: SlidersHorizontal, shortcut: 'Ctrl 2', run: navigate('studio') },
      { id: 'batch', label: t('Batch Convert'), group: t('Navigation'), icon: Layers3, shortcut: 'Ctrl 3', run: navigate('batch') },
      { id: 'audio', label: t('Audio Studio'), group: t('Navigation'), icon: AudioWaveform, shortcut: 'Ctrl 4', run: navigate('audio') },
      { id: 'queue', label: t('Queue'), group: t('Navigation'), icon: ListChecks, shortcut: 'Ctrl 5', run: navigate('queue') },
      { id: 'history', label: t('History'), group: t('Navigation'), icon: History, shortcut: 'Ctrl 6', run: navigate('history') },
      { id: 'settings', label: t('Settings'), group: t('Navigation'), icon: Settings, shortcut: 'Ctrl 7', run: navigate('settings') },
      { id: 'open-image', label: t('Open an image'), group: t('Actions'), icon: ImageIcon, shortcut: 'Ctrl O', run: openImage },
      { id: 'add-images', label: t('Add images'), group: t('Actions'), icon: Layers3, run: addImages },
      { id: 'open-audio', label: t('Open audio or video'), group: t('Actions'), icon: AudioWaveform, run: openAudio },
      { id: 'theme', label: t('Toggle theme'), group: t('Actions'), icon: Palette, run: toggleTheme },
      { id: 'clear-jobs', label: t('Clear finished jobs'), group: t('Actions'), icon: Trash2, run: clearFinished },
      { id: 'data-folder', label: t('Open data folder'), group: t('System'), icon: FolderOpen, run: () => window.pixelsound.system.openDataDir() },
      { id: 'github', label: t('View on GitHub'), group: t('System'), icon: Code2, run: () => window.pixelsound.system.openExternal('https://github.com/hhxpoint/pixelsound') },
      { id: 'about', label: t('About Pixelsound'), group: t('System'), icon: CheckCircle2, run: navigate('settings') }
    ]
  }, [t, setView, toggleTheme, clearFinished])

  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase()
    const list = normalized
      ? commands.filter(
          (command) =>
            command.label.toLowerCase().includes(normalized) ||
            command.group.toLowerCase().includes(normalized)
        )
      : commands
    return list.slice(0, 12)
  }, [commands, query])

  useEffect(() => {
    setActiveIndex((index) => Math.min(index, Math.max(0, filtered.length - 1)))
  }, [filtered.length])

  useEffect(() => {
    if (!open) return
    const node = listRef.current?.querySelector<HTMLElement>(`[data-command-index="${activeIndex}"]`)
    node?.scrollIntoView({ block: 'nearest' })
  }, [activeIndex, open])

  const execute = (command: CommandItem | undefined) => {
    if (!command) return
    close()
    setTimeout(() => {
      void command.run()
    }, 10)
  }

  if (!open) return null

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActiveIndex((index) => (index + 1) % Math.max(1, filtered.length))
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActiveIndex((index) => (index - 1 + Math.max(1, filtered.length)) % Math.max(1, filtered.length))
    } else if (event.key === 'Enter') {
      event.preventDefault()
      execute(filtered[activeIndex])
    } else if (event.key === 'Escape') {
      close()
    }
  }

  let lastGroup = ''

  return (
    <div
      className="fixed inset-0 z-[70] flex items-start justify-center bg-black/55 px-4 pt-[12vh] backdrop-blur-[3px]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) close()
      }}
    >
      <div className="glass-panel w-full max-w-[590px] overflow-hidden rounded-2xl shadow-float">
        <div className="flex h-[52px] items-center gap-3 border-b border-line/60 px-4">
          <Search className="h-4 w-4 shrink-0 text-faint" />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              setActiveIndex(0)
            }}
            onKeyDown={handleKeyDown}
            placeholder={t('Search commands…')}
            className="h-full flex-1 bg-transparent text-[13px] text-ink outline-none placeholder:text-faint/70"
          />
          <span className="flex items-center gap-1">
            <Kbd>Esc</Kbd>
          </span>
        </div>
        <div ref={listRef} className="max-h-[392px] overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-10 text-center">
              <Command className="mb-2 h-5 w-5 text-faint" />
              <div className="text-[12px] text-muted">{t('No results')}</div>
            </div>
          ) : (
            filtered.map((command, index) => {
              const Icon = command.icon
              const showGroup = command.group !== lastGroup
              lastGroup = command.group
              return (
                <div key={command.id}>
                  {showGroup ? (
                    <div className="eyebrow px-2.5 pb-1.5 pt-2.5">{command.group}</div>
                  ) : null}
                  <button
                    type="button"
                    data-command-index={index}
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => execute(command)}
                    className={cn(
                      'flex h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-[12px] transition-colors',
                      index === activeIndex
                        ? 'bg-accent/10 text-ink'
                        : 'text-muted hover:bg-ink/[0.04]'
                    )}
                  >
                    <Icon
                      className={cn('h-3.5 w-3.5', index === activeIndex ? 'text-accent' : 'text-faint')}
                      strokeWidth={1.7}
                    />
                    <span className="flex-1 truncate">{command.label}</span>
                    {command.shortcut ? (
                      <span className="font-mono text-[9px] text-faint/80">{command.shortcut}</span>
                    ) : null}
                    {index === activeIndex ? (
                      <ChevronRight className="h-3 w-3 text-accent" />
                    ) : null}
                  </button>
                </div>
              )
            })
          )}
        </div>
        <div className="flex items-center justify-between border-t border-line/60 px-4 py-2 text-[9.5px] text-faint">
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1">
              <Kbd>↑</Kbd>
              <Kbd>↓</Kbd>
              {t('Next item')}
            </span>
            <span className="flex items-center gap-1">
              <Kbd>↵</Kbd>
              {t('Run')}
            </span>
          </div>
          <span className="flex items-center gap-1.5">
            <Heart className="h-2.5 w-2.5 text-imageaccent" />
            {t('Precision tools for pixels & sound')}
          </span>
        </div>
      </div>
    </div>
  )
}
