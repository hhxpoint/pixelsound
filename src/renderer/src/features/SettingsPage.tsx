import { useEffect, useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import {
  Check,
  Copy,
  Cpu,
  ExternalLink,
  FileText,
  FolderOpen,
  HardDrive,
  Info,
  Keyboard,
  Languages,
  MonitorSmartphone,
  Palette,
  RotateCcw,
  ShieldCheck,
  SunMoon
} from 'lucide-react'
import type { AppInfo, AppSettings, LanguageSetting, ThemeMode } from '@shared/types'
import { useAppStore } from '../stores'
import { useT } from '../lib/i18n'
import { shortPath, stripIpcError } from '../lib/format'
import { cn } from '../lib/cn'
import {
  Badge,
  Button,
  GithubIcon,
  Kbd,
  PageHeader,
  Panel,
  SegmentedControl,
  SliderField,
  SwitchRow
} from '../components/primitives'
import { BrandMark } from '../components/chrome'

function SettingCard({
  icon: Icon,
  title,
  description,
  children,
  accent = 'accent'
}: {
  icon: typeof Palette
  title: string
  description?: string
  children: ReactNode
  accent?: 'accent' | 'audio' | 'image' | 'pos'
}): JSX.Element {
  const tones = {
    accent: 'border-accent/20 bg-accent/[0.08] text-accent',
    audio: 'border-audioaccent/20 bg-audioaccent/[0.08] text-audioaccent',
    image: 'border-imageaccent/20 bg-imageaccent/[0.08] text-imageaccent',
    pos: 'border-pos/20 bg-pos/[0.08] text-pos'
  }
  return (
    <Panel className="p-4">
      <div className="flex items-start gap-3">
        <div className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border', tones[accent])}>
          <Icon className="h-3.5 w-3.5" strokeWidth={1.7} />
        </div>
        <div>
          <h2 className="text-[12.5px] font-semibold text-ink">{title}</h2>
          {description ? (
            <p className="mt-1 text-[10px] leading-relaxed text-faint">{description}</p>
          ) : null}
        </div>
      </div>
      <div className="mt-4">{children}</div>
    </Panel>
  )
}

function ThemePreview({ mode }: { mode: ThemeMode }): JSX.Element {
  if (mode === 'system') {
    return (
      <div className="relative h-[54px] w-full overflow-hidden rounded-md border border-line/70">
        <div className="absolute inset-y-0 left-0 w-1/2 bg-[#0B0C0E]">
          <div className="absolute inset-y-0 left-0 w-5 border-r border-white/[0.06] bg-[#121317]" />
          <div className="absolute left-7 top-2 h-1 w-8 rounded-full bg-[#F2F1EC]/25" />
          <div className="absolute left-7 top-4 h-4 w-14 rounded-[3px] border border-white/[0.06] bg-[#18191D]" />
          <div className="absolute left-2 top-2 h-1.5 w-1.5 rounded-full bg-[#D9A45B]" />
        </div>
        <div className="absolute inset-y-0 right-0 w-1/2 bg-[#F4F3EE]">
          <div className="absolute inset-y-0 right-0 w-5 border-l border-[#DBD9CF] bg-[#FCFBF8]" />
          <div className="absolute left-2 top-2 h-1.5 w-1.5 rounded-full bg-[#9A6212]" />
          <div className="absolute left-2 top-5 h-4 w-16 rounded-[3px] border border-[#DBD9CF] bg-[#FCFBF8]" />
        </div>
        <div className="absolute inset-y-0 left-1/2 w-px bg-line" />
      </div>
    )
  }
  const dark = mode === 'dark'
  return (
    <div
      className={cn(
        'relative h-[54px] w-full overflow-hidden rounded-md border',
        dark ? 'border-[#282B33] bg-[#0B0C0E]' : 'border-[#DBD9CF] bg-[#F4F3EE]'
      )}
    >
      <div
        className={cn(
          'absolute left-0 top-0 h-full w-8 border-r',
          dark ? 'border-white/[0.06] bg-[#121317]' : 'border-[#DBD9CF] bg-[#FCFBF8]'
        )}
      >
        <div
          className={cn(
            'absolute left-2 top-2 h-1.5 w-1.5 rounded-full',
            dark ? 'bg-[#D9A45B]' : 'bg-[#9A6212]'
          )}
        />
        <div className={cn('absolute left-2 top-5 h-1 w-4 rounded-full', dark ? 'bg-white/15' : 'bg-black/10')} />
        <div className={cn('absolute left-2 top-8 h-1 w-3 rounded-full', dark ? 'bg-white/10' : 'bg-black/[0.06]')} />
      </div>
      <div className={cn('absolute left-11 top-2.5 h-1.5 w-12 rounded-full', dark ? 'bg-[#F2F1EC]/25' : 'bg-[#1B1C20]/20')} />
      <div
        className={cn(
          'absolute left-11 top-6 h-6 w-[68px] rounded-[4px] border',
          dark ? 'border-[#282B33] bg-[#18191D]' : 'border-[#DBD9CF] bg-[#FCFBF8]'
        )}
      />
      <div
        className={cn(
          'absolute left-[114px] top-6 h-6 w-10 rounded-[4px]',
          dark ? 'bg-[#18191D] ring-1 ring-inset ring-white/[0.04]' : 'bg-[#EAE8E0]'
        )}
      />
      <div
        className={cn(
          'absolute bottom-1.5 left-[52px] h-1 w-10 rounded-full',
          dark ? 'bg-[#D9A45B]/70' : 'bg-[#9A6212]/60'
        )}
      />
      <div
        className={cn(
          'absolute right-3 bottom-1.5 h-1 w-4 rounded-full',
          dark ? 'bg-[#4FD1C5]/70' : 'bg-[#0C7C70]/60'
        )}
      />
    </div>
  )
}

export default function SettingsPage(): JSX.Element {
  const t = useT()
  const settings = useAppStore((state) => state.settings)
  const locale = useAppStore((state) => state.locale)
  const updateSettings = useAppStore((state) => state.updateSettings)
  const resetSettings = useAppStore((state) => state.resetSettings)
  const isMac = window.pixelsound.platform === 'darwin'
  const modLabel = isMac ? '⌘' : 'Ctrl'
  const [info, setInfo] = useState<AppInfo | null>(null)
  const [imageWorkers, setImageWorkers] = useState(settings?.imageConcurrency ?? 3)
  const [audioWorkers, setAudioWorkers] = useState(settings?.audioConcurrency ?? 2)

  useEffect(() => {
    void window.pixelsound.system.appInfo().then(setInfo).catch(() => undefined)
  }, [])

  useEffect(() => {
    if (!settings) return
    setImageWorkers(settings.imageConcurrency)
    setAudioWorkers(settings.audioConcurrency)
  }, [settings?.imageConcurrency, settings?.audioConcurrency])

  const apply = async (patch: Partial<AppSettings>) => {
    try {
      await updateSettings(patch)
    } catch (error) {
      toast.error(t('Could not save settings'), { description: stripIpcError(error) })
    }
  }

  if (!settings) return <div />

  const pickCustomFolder = async () => {
    const directory = await window.pixelsound.dialog.openFolder(t('Default destination'))
    if (directory) {
      await apply({ outputMode: 'custom', customOutputDir: directory })
    }
  }

  const changeOutputMode = (mode: 'source' | 'custom') => {
    if (mode === 'custom' && !settings.customOutputDir) {
      void pickCustomFolder()
      return
    }
    void apply({ outputMode: mode })
  }

  const copyDiagnostics = async () => {
    const text = JSON.stringify(
      {
        app: 'Pixelsound',
        version: info?.version,
        ffmpeg: info?.ffmpeg,
        ffprobe: info?.ffprobe,
        electron: info?.electron,
        chrome: info?.chrome,
        node: info?.node,
        os: info?.os,
        arch: info?.arch
      },
      null,
      2
    )
    try {
      await navigator.clipboard.writeText(text)
      toast.success(t('Copied to clipboard'))
    } catch {
      toast.error(t('Clipboard unavailable'))
    }
  }

  const themes: { id: ThemeMode; label: string }[] = [
    { id: 'dark', label: t('Dark') },
    { id: 'light', label: t('Light') },
    { id: 'system', label: t('System theme') }
  ]

  const handleResetAll = async () => {
    try {
      await resetSettings()
      toast.success(t('Settings reset'))
    } catch (error) {
      toast.error(t('Could not save settings'), { description: stripIpcError(error) })
    }
  }

  const shortcuts = [
    { keys: [modLabel, 'K'], label: t('Search commands…') },
    { keys: [modLabel, 'O'], label: t('Open a file') },
    { keys: [modLabel, ','], label: t('Settings') },
    { keys: [modLabel, '1–7'], label: t('Switch modules') },
    { keys: [modLabel, 'Z'], label: t('Undo') },
    { keys: isMac ? [modLabel, '⇧', 'Z'] : ['Ctrl', 'Y'], label: t('Redo') },
    { keys: ['Space'], label: t('Hold Space to view original') }
  ]

  const links = [
    {
      label: t('View on GitHub'),
      icon: GithubIcon,
      url: 'https://github.com/hhxpoint/pixelsound'
    },
    {
      label: t('MIT License'),
      icon: FileText,
      url: 'https://github.com/hhxpoint/pixelsound/blob/main/LICENSE'
    },
    {
      label: t('Third-party notices'),
      icon: ShieldCheck,
      url: 'https://github.com/hhxpoint/pixelsound/blob/main/THIRD_PARTY_NOTICES.md'
    }
  ]

  return (
    <div className="page-scroll">
      <div className="page-inner">
        <PageHeader
          eyebrow={t('System')}
          title={t('Settings')}
          description={t('Tune the studio to work the way you do.')}
          actions={
            <span className="flex items-center gap-1.5 text-[10px] text-faint">
              <Check className="h-2.5 w-2.5 text-pos" strokeWidth={3} />
              {t('Changes save automatically.')}
            </span>
          }
        />

        <div className="grid gap-4 xl:grid-cols-2">
          <SettingCard
            icon={Palette}
            title={t('Appearance')}
            description={t('Choose how the studio feels. Changes apply instantly.')}
            accent="image"
          >
            <div className="grid grid-cols-3 gap-2">
              {themes.map((theme) => {
                const active = settings.theme === theme.id
                return (
                  <button
                    key={theme.id}
                    type="button"
                    onClick={() => void apply({ theme: theme.id })}
                    className={cn(
                      'rounded-lg border p-1.5 text-left transition-all',
                      active
                        ? 'border-accent/60 bg-accent/[0.06] shadow-[0_0_0_1px_rgb(var(--c-accent)/0.2)]'
                        : 'border-line/70 bg-sunken/30 hover:border-line'
                    )}
                  >
                    <ThemePreview mode={theme.id} />
                    <div className="mt-2 flex items-center justify-between px-0.5 pb-0.5">
                      <span className={cn('text-[10px] font-medium', active ? 'text-ink' : 'text-muted')}>
                        {theme.label}
                      </span>
                      {active ? (
                        <span className="flex h-3.5 w-3.5 items-center justify-center rounded-full bg-accent text-canvas">
                          <Check className="h-2 w-2" strokeWidth={3} />
                        </span>
                      ) : null}
                    </div>
                  </button>
                )
              })}
            </div>
          </SettingCard>

          <SettingCard
            icon={Languages}
            title={t('Language & region')}
            description={t('The interface adapts to your language immediately.')}
            accent="accent"
          >
            <SegmentedControl
              fullWidth
              value={settings.language}
              onChange={(value) => void apply({ language: value as LanguageSetting })}
              options={[
                { value: 'auto', label: t('Auto') },
                { value: 'zh', label: '中文' },
                { value: 'en', label: 'English' }
              ]}
            />
            <div className="mt-3 flex items-center justify-between rounded-lg border border-line/50 bg-sunken/25 px-3 py-2">
              <div className="flex items-center gap-2 text-[10px] text-muted">
                <MonitorSmartphone className="h-3 w-3 text-faint" />
                {t('Resolved language')}
              </div>
              <Badge tone="accent">{locale === 'zh' ? '中文' : 'English'}</Badge>
            </div>
          </SettingCard>

          <SettingCard
            icon={SunMoon}
            title={t('Output behavior')}
            description={t('Decide where finished files land and how Pixelsound responds.')}
            accent="audio"
          >
            <div className="space-y-3">
              <div>
                <div className="mb-1.5 text-[11px] font-medium text-muted">{t('Default destination')}</div>
                <SegmentedControl
                  fullWidth
                  value={settings.outputMode}
                  onChange={changeOutputMode}
                  options={[
                    { value: 'source', label: t('Same folder as source') },
                    { value: 'custom', label: t('Custom') }
                  ]}
                />
                {settings.outputMode === 'custom' ? (
                  <div className="mt-1.5 flex items-center gap-1.5 rounded-lg border border-line/60 bg-sunken/45 p-1 pl-2.5">
                    <FolderOpen className="h-3 w-3 shrink-0 text-faint" />
                    <span
                      className="min-w-0 flex-1 truncate font-mono text-[10px] text-muted"
                      title={settings.customOutputDir ?? ''}
                    >
                      {settings.customOutputDir ? shortPath(settings.customOutputDir) : '—'}
                    </span>
                    <button
                      type="button"
                      onClick={() => void pickCustomFolder()}
                      className="shrink-0 rounded-md border border-line/70 bg-raised px-2 py-1 text-[10px] text-muted transition-colors hover:text-ink"
                    >
                      {t('Choose folder')}
                    </button>
                  </div>
                ) : null}
              </div>
              <div className="divide-y divide-line/40">
                <SwitchRow
                  label={t('Notifications')}
                  description={t('Notify when a batch is finished')}
                  checked={settings.notifications}
                  onCheckedChange={(checked) => void apply({ notifications: checked })}
                />
                <SwitchRow
                  label={t('Reveal outputs when finished')}
                  checked={settings.revealAfterExport}
                  onCheckedChange={(checked) => void apply({ revealAfterExport: checked })}
                />
                <SwitchRow
                  label={t('Confirm before quitting during a job')}
                  checked={settings.confirmOnClose}
                  onCheckedChange={(checked) => void apply({ confirmOnClose: checked })}
                />
              </div>
            </div>
          </SettingCard>

          <SettingCard
            icon={Cpu}
            title={t('Performance')}
            description={t('Balance throughput against CPU headroom.')}
            accent="accent"
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <SliderField
                label={t('Image workers')}
                value={imageWorkers}
                min={1}
                max={8}
                onChange={setImageWorkers}
                onCommit={() => void apply({ imageConcurrency: imageWorkers })}
                formatValue={(value) => `${value}`}
                hint={t('Concurrent image renders. Higher uses more CPU.')}
              />
              <SliderField
                label={t('Audio workers')}
                value={audioWorkers}
                min={1}
                max={6}
                onChange={setAudioWorkers}
                onCommit={() => void apply({ audioConcurrency: audioWorkers })}
                formatValue={(value) => `${value}`}
                hint={t('Concurrent FFmpeg conversions.')}
              />
            </div>
          </SettingCard>

          <SettingCard
            icon={HardDrive}
            title={t('Storage')}
            description={t('Everything is stored locally in your user profile.')}
            accent="pos"
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between rounded-lg border border-line/50 bg-sunken/25 px-3 py-2.5">
                <div>
                  <div className="text-[10.5px] font-medium text-ink">{t('Open app data')}</div>
                  <div className="mt-0.5 font-mono text-[10px] text-faint">settings.json · history.json · presets.json</div>
                </div>
                <Button
                  variant="secondary"
                  size="xs"
                  icon={<FolderOpen className="h-3 w-3" />}
                  onClick={() => void window.pixelsound.system.openDataDir()}
                >
                  {t('Open')}
                </Button>
              </div>
              <div className="flex items-center justify-between rounded-lg border border-line/50 bg-sunken/25 px-3 py-2.5">
                <div>
                  <div className="text-[10.5px] font-medium text-ink">{t('Reset settings')}</div>
                  <div className="mt-0.5 text-[10px] text-faint">{t('Restores defaults. Files are untouched.')}</div>
                </div>
                <Button
                  variant="ghost"
                  size="xs"
                  icon={<RotateCcw className="h-3 w-3" />}
                  onClick={() => void handleResetAll()}
                >
                  {t('Reset all')}
                </Button>
              </div>
            </div>
          </SettingCard>

          <SettingCard
            icon={Keyboard}
            title={t('Keyboard shortcuts')}
            description={t('Move at the speed of thought.')}
          >
            <div className="grid grid-cols-1 gap-x-4 gap-y-2.5">
              {shortcuts.map((shortcut) => (
                <div key={shortcut.label} className="flex items-center justify-between gap-2">
                  <span className="text-[10px] text-muted">{shortcut.label}</span>
                  <span className="flex shrink-0 gap-0.5">
                    {shortcut.keys.map((key) => (
                      <Kbd key={key}>{key}</Kbd>
                    ))}
                  </span>
                </div>
              ))}
            </div>
          </SettingCard>
        </div>

        <Panel className="mt-4 overflow-hidden">
          <div className="flex flex-col gap-5 p-5 md:flex-row md:items-start md:justify-between">
            <div className="flex items-start gap-4">
              <BrandMark size={48} />
              <div>
                <div className="flex items-center gap-2">
                  <span className="title-display text-[17px] font-semibold tracking-[-0.02em] text-ink">
                    Pixelsound
                  </span>
                  <Badge tone="accent">v{info?.version ?? window.pixelsound.versions.app}</Badge>
                  <Badge>MIT</Badge>
                </div>
                <p className="mt-1 max-w-md text-[10.5px] leading-relaxed text-muted">
                  {t('Precision tools for pixels & sound')} · {t(
                    'Built with Electron, React, Sharp and FFmpeg.'
                  )}
                </p>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {links.map((link) => {
                    const Icon = link.icon
                    return (
                      <button
                        key={link.label}
                        type="button"
                        onClick={() => void window.pixelsound.system.openExternal(link.url)}
                        className="flex items-center gap-1.5 rounded-md border border-line/60 bg-sunken/40 px-2 py-1 text-[10px] text-muted transition-colors hover:border-line hover:text-ink"
                      >
                        <Icon className="h-2.5 w-2.5" />
                        {link.label}
                        <ExternalLink className="h-2 w-2 text-faint/60" />
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>
            <div className="flex gap-2">
              <Button
                variant="ghost"
                size="xs"
                icon={<Copy className="h-3 w-3" />}
                onClick={() => void copyDiagnostics()}
              >
                {t('Copy diagnostics')}
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-px border-t border-line/50 bg-line/40 md:grid-cols-4">
            {[
              ['FFmpeg', info?.ffmpeg ?? '—'],
              ['FFprobe', info?.ffprobe ?? '—'],
              ['Electron', info?.electron ?? '—'],
              ['Chrome', info?.chrome ?? '—'],
              ['Node', info?.node ?? '—'],
              ['Operating system', info?.os ?? '—'],
              ['Architecture', info?.arch ?? '—'],
              ['Version', info?.version ?? window.pixelsound.versions.app]
            ].map(([label, value]) => (
              <div key={label} className="min-w-0 bg-surface px-4 py-2.5">
                <div className="text-[10px] uppercase tracking-[0.1em] text-faint">
                  {label === 'Operating system'
                    ? t('Operating system')
                    : label === 'Architecture'
                      ? t('Architecture')
                      : label === 'Version'
                        ? t('Version')
                        : label}
                </div>
                <div className="mt-0.5 truncate font-mono text-[10px] text-muted" title={value}>
                  {value}
                </div>
              </div>
            ))}
          </div>
          <div className="flex items-center justify-between border-t border-line/50 px-5 py-2.5 text-[10px] text-faint">
            <span className="flex items-center gap-1.5">
              <ShieldCheck className="h-2.5 w-2.5 text-pos/70" />
              {t('All processing stays on this machine.')}
            </span>
            <span>{t('Licensed under MIT.')}</span>
          </div>
        </Panel>

        <div className="mt-6 flex items-center justify-center gap-1.5 text-[10px] text-faint">
          <Info className="h-2.5 w-2.5" />
          {t('Pixelsound is an open-source project. No ads, no upsells, no uploads.')}
        </div>
      </div>
    </div>
  )
}
