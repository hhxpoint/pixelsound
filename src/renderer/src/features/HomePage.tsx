import {
  ArrowRight,
  ArrowUpRight,
  AudioWaveform,
  Check,
  Clock3,
  FolderOpen,
  HardDrive,
  History,
  ImagePlus,
  Layers3,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Waves
} from 'lucide-react'
import type { AppView } from '@shared/types'
import { useAppStore, useHistoryStore, useJobsStore, useResolvedTheme } from '../stores'
import { useT } from '../lib/i18n'
import { formatBytes, formatRelativeTime, shortPath } from '../lib/format'
import { cn } from '../lib/cn'
import OpticalBench3D, { OPTICAL_META } from './OpticalBench3D'
import {
  Badge,
  Button,
  EmptyState,
  GithubIcon,
  IconButton,
  Kbd,
  PageHeader,
  Panel
} from '../components/primitives'

function Stat({
  icon: Icon,
  label,
  value,
  sub,
  tone
}: {
  icon: typeof Clock3
  label: string
  value: string
  sub: string
  tone: 'accent' | 'image' | 'audio'
}): JSX.Element {
  const tones = {
    accent: 'border-accent/20 bg-accent/10 text-accent',
    image: 'border-imageaccent/20 bg-imageaccent/10 text-imageaccent',
    audio: 'border-audioaccent/20 bg-audioaccent/10 text-audioaccent'
  }
  return (
    <Panel className="flex items-center gap-3 px-4 py-3.5">
      <div className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border', tones[tone])}>
        <Icon className="h-4 w-4" strokeWidth={1.7} />
      </div>
      <div className="min-w-0">
        <div className="text-[10px] font-medium text-faint">{label}</div>
        <div className="mt-0.5 flex items-baseline gap-2">
          <span className="font-editorial text-[32px] font-normal leading-none tracking-[-0.01em] text-ink">{value}</span>
          <span className="truncate text-[10px] text-faint">{sub}</span>
        </div>
      </div>
    </Panel>
  )
}

function ToolCard({
  index,
  icon: Icon,
  title,
  description,
  action,
  tone,
  onClick
}: {
  index: string
  icon: typeof SlidersHorizontal
  title: string
  description: string
  action: string
  tone: 'image' | 'audio' | 'accent'
  onClick: () => void
}): JSX.Element {
  const toneMap = {
    image: {
      icon: 'border-imageaccent/25 bg-imageaccent/10 text-imageaccent',
      line: 'from-imageaccent/70',
      glow: 'bg-imageaccent/10'
    },
    audio: {
      icon: 'border-audioaccent/25 bg-audioaccent/10 text-audioaccent',
      line: 'from-audioaccent/70',
      glow: 'bg-audioaccent/10'
    },
    accent: {
      icon: 'border-accent/25 bg-accent/10 text-accent',
      line: 'from-accent/70',
      glow: 'bg-accent/10'
    }
  }
  const styles = toneMap[tone]
  return (
    <button
      type="button"
      onClick={onClick}
      className="group relative overflow-hidden rounded-2xl border border-line/70 bg-surface p-4 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-line hover:bg-raised/55 hover:shadow-card"
    >
      <div className={cn('absolute -right-8 -top-10 h-24 w-24 rounded-full blur-2xl transition-opacity group-hover:opacity-90', styles.glow)} />
      <div className="relative flex items-start justify-between">
        <div className={cn('flex h-9 w-9 items-center justify-center rounded-lg border', styles.icon)}>
          <Icon className="h-4 w-4" strokeWidth={1.7} />
        </div>
        <span className="font-mono text-[10px] tracking-[0.1em] text-faint/60">{index}</span>
      </div>
      <div className="relative mt-4">
        <h3 className="text-[13px] font-semibold text-ink">{title}</h3>
        <p className="mt-1.5 min-h-[34px] text-[10.5px] leading-relaxed text-muted">{description}</p>
        <div className="mt-3 flex items-center gap-1.5 text-[10.5px] font-medium text-faint transition-colors group-hover:text-ink">
          {action}
          <ArrowUpRight className="h-3 w-3 transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
        </div>
      </div>
      <div className={cn('absolute inset-x-4 bottom-0 h-px bg-gradient-to-r to-transparent opacity-0 transition-opacity group-hover:opacity-100', styles.line)} />
    </button>
  )
}

export default function HomePage(): JSX.Element {
  const t = useT()
  const locale = useAppStore((state) => state.locale)
  const setView = useAppStore((state) => state.setView)
  const entries = useHistoryStore((state) => state.entries)
  const jobs = useJobsStore((state) => state.jobs)

  const now = Date.now()
  const completed = entries.filter((entry) => entry.status === 'completed')
  const weekCount = completed.filter((entry) => now - entry.finishedAt < 7 * 24 * 3600 * 1000).length
  const totalBytes = completed.reduce((sum, entry) => sum + (entry.outputSize ?? 0), 0)
  const activeCount = jobs.filter((job) => ['queued', 'running'].includes(job.status)).length
  const recent = completed.slice(0, 5)
  const version = window.pixelsound.versions.app
  const resolvedTheme = useResolvedTheme()
  const modLabel = window.pixelsound.platform === 'darwin' ? '⌘' : 'Ctrl'
  const imageSlots = useAppStore((state) => state.settings?.imageConcurrency ?? 3)
  const audioSlots = useAppStore((state) => state.settings?.audioConcurrency ?? 2)
  const runningImage = jobs.filter((job) => job.kind === 'image' && job.status === 'running').length
  const runningAudio = jobs.filter((job) => job.kind === 'audio' && job.status === 'running').length
  const number = new Intl.NumberFormat(locale === 'zh' ? 'zh-CN' : 'en-US')

  const openImage = () => {
    setView('studio')
    setTimeout(() => window.dispatchEvent(new Event('ps:open-image')), 80)
  }
  const openAudio = () => {
    setView('audio')
    setTimeout(() => window.dispatchEvent(new Event('ps:import-audio')), 80)
  }
  const navigate = (target: AppView) => setView(target)

  return (
    <div className="page-scroll">
      <div className="page-inner">
        <PageHeader
          eyebrow={t('Workspace overview')}
          title={t('Studio overview')}
          description={t('Your tools, recent work, and a clear path into the studio.')}
          actions={
            <>
              <Button
                variant="secondary"
                size="sm"
                icon={<ImagePlus className="h-3.5 w-3.5" />}
                onClick={openImage}
              >
                {t('Open image')}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                icon={<AudioWaveform className="h-3.5 w-3.5" />}
                onClick={openAudio}
              >
                {t('Convert audio')}
              </Button>
            </>
          }
        />

        <div className="relative overflow-hidden rounded-2xl border border-line/80 bg-surface/85 shadow-card">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(700px_320px_at_18%_0%,rgb(var(--c-accent)/0.08),transparent_65%)]" />
          <div className="relative grid items-stretch lg:grid-cols-[minmax(0,1fr)_370px] xl:grid-cols-[minmax(0,1fr)_470px]">
            <div className="px-7 py-8 md:px-9 md:py-10">
              <div className="mb-4 inline-flex items-center gap-1.5 rounded-full border border-line/80 bg-raised/70 px-2.5 py-1 text-[10.5px] font-medium text-muted">
                <Sparkles className="h-3 w-3 text-accent" />
                {t('A studio without the noise')}
                <span className="mx-1 h-2.5 w-px bg-line" />
                <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-faint">v{version}</span>
              </div>
              <h2
                className={cn(
                  'max-w-xl text-balance text-ink',
                  locale === 'zh'
                    ? 'font-display text-[32px] font-semibold leading-[1.16] tracking-[-0.02em] xl:text-[36px]'
                    : 'font-editorial text-[50px] font-normal leading-[1.03] tracking-[-0.015em] xl:text-[54px]'
                )}
              >
                {t('Craft pixels. Shape sound.')}
              </h2>
              <p className="mt-4 max-w-[500px] text-[12px] leading-relaxed text-muted">
                {t(
                  'A quiet, precision desktop studio for retouching images and converting audio — built for people who care about the details.'
                )}
              </p>
              <div className="mt-6 flex flex-wrap items-center gap-2.5">
                <Button
                  variant="primary"
                  icon={<ImagePlus className="h-3.5 w-3.5" />}
                  trailing={<ArrowRight className="h-3.5 w-3.5" />}
                  onClick={openImage}
                >
                  {t('Retouch an image')}
                </Button>
                <Button
                  variant="secondary"
                  icon={<AudioWaveform className="h-3.5 w-3.5" />}
                  onClick={openAudio}
                >
                  {t('Convert audio')}
                </Button>
              </div>
              <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 text-[10.5px] text-faint">
                <span className="flex items-center gap-1.5 whitespace-nowrap">
                  <ShieldCheck className="h-3.5 w-3.5 text-pos/80" />
                  {t('On-device engine')}
                </span>
                <span className="flex items-center gap-1.5 whitespace-nowrap">
                  <GithubIcon className="h-3.5 w-3.5" />
                  {t('MIT licensed')}
                </span>
                <span className="flex items-center gap-1.5 whitespace-nowrap">
                  <Waves className="h-3.5 w-3.5 text-audioaccent/80" />
                  Sharp · FFmpeg
                </span>
              </div>
            </div>
            <div className={cn('relative min-h-[290px] overflow-hidden border-t border-line/60 lg:border-l lg:border-t-0', resolvedTheme === 'light' ? 'bg-[#F4F3EE]' : 'bg-[#0B0C0E]')}>
              <OpticalBench3D />
              <div className="pointer-events-none absolute inset-3 flex flex-col justify-between font-mono text-[10px] uppercase tracking-[0.12em] text-faint">
                <div className="flex items-start justify-between">
                  <span className="rounded border border-line/70 bg-surface/80 px-1.5 py-0.5 text-muted backdrop-blur-sm">
                    {`n ${OPTICAL_META.ior.toFixed(3)} · ${OPTICAL_META.incDeg.toFixed(1)}°`}
                  </span>
                  <span className="rounded border border-line/70 bg-surface/80 px-1.5 py-0.5 text-muted backdrop-blur-sm">
                    {activeCount > 0 ? `${activeCount} ${t('Active')}` : 'Optical · Acoustic'}
                  </span>
                </div>
                <div className="flex items-end justify-between">
                  <span className="rounded border border-line/70 bg-surface/80 px-1.5 py-0.5 text-muted backdrop-blur-sm">
                    IMG {runningImage}/{imageSlots} · AUD {runningAudio}/{audioSlots}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#F06449]" />
                    <span className="h-1.5 w-1.5 rounded-full bg-[#E5A84B]" />
                    <span className="h-1.5 w-1.5 rounded-full bg-[#F4E3BC]" />
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-4 grid gap-3 md:grid-cols-3">
          <Stat
            icon={FolderOpen}
            label={t('Files processed')}
            value={number.format(completed.length)}
            sub={t('All time')}
            tone="accent"
          />
          <Stat
            icon={Clock3}
            label={t('This week')}
            value={number.format(weekCount)}
            sub={t('Last 7 days')}
            tone="audio"
          />
          <Stat
            icon={HardDrive}
            label={t('Data written')}
            value={formatBytes(totalBytes)}
            sub={activeCount > 0 ? t('{count} active', { count: activeCount }) : t('All time')}
            tone="image"
          />
        </div>

        <div className="mt-8">
          <div className="mb-3 flex items-end justify-between">
            <div>
              <div className="eyebrow mb-1.5">{t('Tools')}</div>
              <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-ink">
                {t('Every tool in one quiet place.')}
              </h2>
            </div>
            <span className="flex items-center gap-1 text-[10px] text-faint">
              <Kbd>{modLabel}</Kbd>
              <Kbd>K</Kbd>
              <span>{t('to jump anywhere')}</span>
            </span>
          </div>
          <div className="grid gap-3 md:grid-cols-3">
            <ToolCard
              index="01"
              icon={SlidersHorizontal}
              title={t('Image retouch')}
              description={t('Non-destructive edits, film-grade color, watermarking and export.')}
              action={t('Open studio')}
              tone="image"
              onClick={() => navigate('studio')}
            />
            <ToolCard
              index="02"
              icon={Layers3}
              title={t('Batch conversion')}
              description={t('Resize and transcode hundreds of images with consistent naming.')}
              action={t('Start a batch')}
              tone="accent"
              onClick={() => navigate('batch')}
            />
            <ToolCard
              index="03"
              icon={AudioWaveform}
              title={t('Audio conversion')}
              description={t('Seven formats, waveform trimming, loudness normalization and speed.')}
              action={t('Open converter')}
              tone="audio"
              onClick={() => navigate('audio')}
            />
          </div>
        </div>

        <div className="mt-5 grid gap-3 xl:grid-cols-[minmax(0,1fr)_326px]">
          <Panel className="overflow-hidden">
            <div className="flex items-center justify-between border-b border-line/50 px-4 py-3">
              <div className="flex items-center gap-2">
                <History className="h-3.5 w-3.5 text-faint" />
                <span className="text-[11.5px] font-semibold text-ink">{t('Recent activity')}</span>
                {recent.length > 0 ? <Badge>{recent.length}</Badge> : null}
              </div>
              <Button variant="ghost" size="xs" onClick={() => navigate('history')}>
                {t('View all')}
                <ArrowUpRight className="h-3 w-3" />
              </Button>
            </div>
            {recent.length === 0 ? (
              <EmptyState
                compact
                icon={History}
                title={t('Nothing here yet')}
                description={t('Your processed files will appear here.')}
                action={
                  <Button size="sm" variant="soft" onClick={openImage}>
                    {t('Get started')}
                  </Button>
                }
              />
            ) : (
              <div className="divide-y divide-line/40">
                {recent.map((entry) => (
                  <div
                    key={entry.id}
                    className="group flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-ink/[0.022]"
                  >
                    <div
                      className={cn(
                        'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border',
                        entry.kind === 'image'
                          ? 'border-imageaccent/20 bg-imageaccent/10 text-imageaccent'
                          : 'border-audioaccent/20 bg-audioaccent/10 text-audioaccent'
                      )}
                    >
                      {entry.kind === 'image' ? (
                        <ImagePlus className="h-3.5 w-3.5" />
                      ) : (
                        <AudioWaveform className="h-3.5 w-3.5" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[11.5px] font-medium text-ink">{entry.sourceName}</div>
                      <div className="mt-0.5 flex items-center gap-1.5 truncate text-[10px] text-faint">
                        <span className="font-mono uppercase text-muted/70">{entry.format}</span>
                        <span className="h-2.5 w-px bg-line/70" />
                        <span className="truncate">{entry.detail}</span>
                      </div>
                    </div>
                    <div className="hidden text-right sm:block">
                      <div className="font-mono text-[10px] text-faint">{formatBytes(entry.outputSize)}</div>
                      <div className="mt-0.5 text-[10px] text-faint/70">
                        {formatRelativeTime(entry.finishedAt, locale)}
                      </div>
                    </div>
                    <IconButton
                      label={t('Reveal')}
                      size="sm"
                      className="opacity-0 transition-opacity group-hover:opacity-100"
                      onClick={() => void window.pixelsound.system.showItemInFolder(entry.outputPath)}
                    >
                      <FolderOpen className="h-3.5 w-3.5" />
                    </IconButton>
                  </div>
                ))}
              </div>
            )}
          </Panel>

          <div className="grid gap-3">
            <Panel className="relative overflow-hidden p-5">
              <div className="absolute -right-10 -top-12 h-32 w-32 rounded-full bg-pos/[0.06] blur-2xl" />
              <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-pos/20 bg-pos/10">
                <ShieldCheck className="h-4 w-4 text-pos" strokeWidth={1.7} />
              </div>
              <h3 className="mt-3 text-[13px] font-semibold text-ink">{t('Quality first')}</h3>
              <p className="mt-1.5 text-[10.5px] leading-relaxed text-muted">
                {t('A considered desktop app. No ads, no upsells, no uploads.')}
              </p>
              <div className="mt-4 space-y-2.5 border-t border-line/50 pt-4">
                {['Non-destructive by design', 'On-device, always', 'MIT licensed'].map((item) => (
                  <div key={item} className="flex items-center gap-2 text-[10.5px] text-muted">
                    <span className="flex h-3.5 w-3.5 items-center justify-center rounded-full bg-pos/10">
                      <Check className="h-2 w-2 text-pos" strokeWidth={3} />
                    </span>
                    {t(item)}
                  </div>
                ))}
              </div>
            </Panel>

            <Panel className="relative overflow-hidden p-5">
              <div className="absolute inset-x-0 top-0 h-14 bg-[linear-gradient(120deg,rgb(var(--c-accent)/0.1),transparent)]" />
              <div className="relative flex items-center justify-between">
                <div className="eyebrow">{t('Latest output')}</div>
                <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-faint">{t('Local')}</span>
              </div>
              {completed[0] ? (
                <div className="relative mt-3">
                  <div className="truncate text-[12px] font-medium text-ink">{completed[0].sourceName}</div>
                  <div className="mt-1 flex items-center gap-1.5 text-[10px] text-faint">
                    <span className="font-mono uppercase">{completed[0].format}</span>
                    <span>·</span>
                    <span>{formatRelativeTime(completed[0].finishedAt, locale)}</span>
                  </div>
                  <div className="mt-3 flex items-center justify-between rounded-lg border border-line/60 bg-sunken/40 px-2.5 py-2">
                    <span className="truncate text-[10px] text-faint">{shortPath(completed[0].outputPath)}</span>
                    <FolderOpen className="ml-2 h-3 w-3 shrink-0 text-faint" />
                  </div>
                </div>
              ) : (
                <div className="relative mt-4 flex items-center gap-3 rounded-lg border border-dashed border-line/70 px-3 py-4">
                  <div className="flex h-8 w-8 items-center justify-center rounded-full border border-line/70 bg-raised">
                    <History className="h-3.5 w-3.5 text-faint" />
                  </div>
                  <div>
                    <div className="text-[10.5px] font-medium text-muted">{t('No recent output')}</div>
                    <div className="mt-0.5 text-[10px] text-faint">{t('Your processed files will appear here.')}</div>
                  </div>
                </div>
              )}
            </Panel>
          </div>
        </div>

        <div className="mt-8 flex items-center justify-between border-t border-line/40 pt-4 text-[10px] text-faint">
          <span>{t('Built with Electron, React, Sharp and FFmpeg.')}</span>
          <button
            type="button"
            onClick={() =>
              void window.pixelsound.system.openExternal('https://github.com/hhxpoint/pixelsound')
            }
            className="flex items-center gap-1 transition-colors hover:text-ink"
          >
            <GithubIcon className="h-2.5 w-2.5" />
            {t('View on GitHub')}
          </button>
        </div>
      </div>
    </div>
  )
}
