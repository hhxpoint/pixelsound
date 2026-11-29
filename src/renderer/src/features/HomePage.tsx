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
  Play,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Waves
} from 'lucide-react'
import type { AppView } from '@shared/types'
import { useAppStore, useHistoryStore, useJobsStore } from '../stores'
import { useT } from '../lib/i18n'
import { formatBytes, formatRelativeTime, shortPath } from '../lib/format'
import { cn } from '../lib/cn'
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

function HeroArt(): JSX.Element {
  const bars = [18, 34, 52, 28, 68, 44, 82, 58, 96, 42, 72, 30, 60, 38, 76, 22, 48, 32, 58, 24, 40, 16, 30, 12]
  return (
    <div className="relative hidden h-[272px] select-none lg:block">
      <div className="absolute left-2 top-3 w-[290px] -rotate-[4.5deg] overflow-hidden rounded-2xl border border-white/10 bg-[#0c0e15] shadow-[0_30px_80px_-30px_rgba(0,0,0,0.9)]">
        <div className="relative h-[168px] overflow-hidden">
          <div className="absolute inset-0 bg-[linear-gradient(180deg,#1A1D30_0%,#343252_40%,#7A536B_64%,#DA886C_82%,#191C28_100%)]" />
          <div className="absolute left-[62%] top-[26%] h-12 w-12 rounded-full bg-[#FFD9A1]/90 blur-[1px]" />
          <div className="absolute left-[48%] top-[22%] h-16 w-16 rounded-full bg-[#FFC27A]/30 blur-xl" />
          <div className="absolute -left-[8%] top-[52%] h-[72px] w-[70%] -skew-y-[13deg] rounded-t-[100%] bg-[linear-gradient(180deg,#4A4058,#262838)]" />
          <div className="absolute -right-[12%] top-[46%] h-[86px] w-[72%] skew-y-[9deg] rounded-t-[100%] bg-[linear-gradient(180deg,#332F45,#151722)]" />
          <div className="absolute inset-x-0 bottom-0 h-[48px] bg-[linear-gradient(180deg,rgba(24,26,38,0.1),#171923)]" />
          <div className="absolute inset-x-0 bottom-[46px] h-px bg-white/15" />
          <div className="absolute left-3 top-3 flex items-center gap-1.5 rounded-md border border-white/10 bg-black/25 px-1.5 py-0.5 font-mono text-[7px] uppercase tracking-[0.12em] text-white/80 backdrop-blur-sm">
            <ImagePlus className="h-2 w-2" />
            Lumen_04.raw
          </div>
          <div className="pointer-events-none absolute inset-3 border border-white/20">
            {[
              'left-0 top-0 border-l border-t',
              'right-0 top-0 border-r border-t',
              'left-0 bottom-0 border-l border-b',
              'right-0 bottom-0 border-r border-b'
            ].map((position) => (
              <span key={position} className={cn('absolute h-3 w-3 border-white/80', position)} />
            ))}
          </div>
          <div className="absolute bottom-3 left-3 rounded-md border border-white/10 bg-black/35 px-2 py-1 backdrop-blur-sm">
            <div className="font-mono text-[8px] tracking-[0.08em] text-white/90">4096 × 2732</div>
          </div>
          <div className="absolute bottom-3 right-3 flex gap-1">
            <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[7px] text-white/70">RAW</span>
            <span className="rounded bg-[#FF8A66]/20 px-1.5 py-0.5 font-mono text-[7px] text-[#FFB39B]">18.2 MB</span>
          </div>
        </div>
        <div className="flex items-center justify-between border-t border-white/[0.06] px-3 py-2">
          <div>
            <div className="text-[9.5px] font-medium text-white/90">Golden hour / study 04</div>
            <div className="mt-0.5 font-mono text-[7.5px] text-white/35">Capture · 2026</div>
          </div>
          <div className="flex gap-1">
            {['--', '--', '--'].map((tone, index) => (
              <span
                key={index}
                className="h-3.5 w-3.5 rounded-full border border-white/20"
                style={{ background: ['#D98A6A', '#5F5876', '#262A38'][index] }}
              />
            ))}
          </div>
        </div>
      </div>

      <div
        className="absolute bottom-0 right-0 w-[264px] rotate-[2.5deg] overflow-hidden rounded-2xl border border-line/80 bg-surface/95 p-3 shadow-[0_26px_70px_-26px_rgba(0,0,0,0.85)] backdrop-blur-xl"
        style={{ animation: 'floaty 7s ease-in-out infinite', animationDelay: '400ms' }}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="flex h-6 w-6 items-center justify-center rounded-md bg-audioaccent/10 text-audioaccent">
              <AudioWaveform className="h-3 w-3" />
            </div>
            <div>
              <div className="text-[9.5px] font-semibold text-ink">ambient-drift.wav</div>
              <div className="font-mono text-[7.5px] text-faint">48 kHz · 24 bit</div>
            </div>
          </div>
          <Badge tone="audio">FLAC</Badge>
        </div>
        <div className="mt-3 flex h-[62px] items-center gap-[2px] overflow-hidden mask-fade-r">
          {bars.map((height, index) => (
            <span
              key={index}
              className="w-[3px] shrink-0 rounded-full bg-gradient-to-t from-audioaccent/25 via-audioaccent/80 to-audioaccent"
              style={{ height: `${height * 0.6}px`, opacity: 0.45 + (index % 5) * 0.1 }}
            />
          ))}
        </div>
        <div className="mt-2 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-audioaccent text-[#03231f]">
              <Play className="ml-0.5 h-2.5 w-2.5 fill-current" />
            </span>
            <span className="font-mono text-[8px] text-faint">01:42 / 03:18</span>
          </div>
          <span className="font-mono text-[7.5px] text-audioaccent/80">−16 LUFS</span>
        </div>
      </div>

      <div className="absolute left-[-6px] top-[-14px] h-20 w-20 rounded-full bg-accent/25 blur-3xl" />
      <div className="absolute right-4 top-4 h-2 w-2 rounded-full bg-[#FF8A66]/80 shadow-[0_0_16px_4px_rgba(255,138,102,0.25)]" />
      <div className="absolute left-[240px] top-[34px] h-1 w-1 rounded-full bg-white/50" />
    </div>
  )
}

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
          <span className="stat-value text-[20px] font-semibold leading-none text-ink">{value}</span>
          <span className="truncate text-[9px] text-faint">{sub}</span>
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
        <span className="font-mono text-[9px] tracking-[0.1em] text-faint/60">{index}</span>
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

        <div className="relative overflow-hidden rounded-3xl border border-line/70 bg-surface/75 shadow-card">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(1000px_400px_at_10%_-20%,rgb(var(--c-accent)/0.16),transparent_60%),radial-gradient(600px_340px_at_85%_20%,rgb(var(--c-image)/0.09),transparent_60%),radial-gradient(500px_400px_at_60%_120%,rgb(var(--c-audio)/0.07),transparent_60%)]" />
          <div
            className="pointer-events-none absolute inset-0 dot-grid opacity-25"
            style={{ maskImage: 'linear-gradient(110deg, black, transparent 60%)' }}
          />
          <div className="relative grid items-center gap-8 px-7 py-8 md:px-9 md:py-10 lg:grid-cols-[minmax(0,1.05fr)_410px]">
            <div>
              <div className="mb-4 inline-flex items-center gap-1.5 rounded-full border border-line/80 bg-raised/70 px-2.5 py-1 text-[9.5px] font-medium text-muted">
                <Sparkles className="h-2.5 w-2.5 text-accent" />
                {t('A studio without the noise')}
                <span className="mx-1 h-2.5 w-px bg-line" />
                <span className="font-mono text-[8.5px] uppercase tracking-[0.1em] text-faint">v0.1</span>
              </div>
              <h2 className="title-display max-w-xl text-[40px] font-semibold leading-[1.03] tracking-[-0.045em] text-ink">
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
              <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-[9.5px] text-faint">
                <span className="flex items-center gap-1.5">
                  <ShieldCheck className="h-3 w-3 text-pos/80" />
                  {t('On-device engine')}
                </span>
                <span className="flex items-center gap-1.5">
                  <GithubIcon className="h-3 w-3" />
                  {t('MIT licensed')}
                </span>
                <span className="flex items-center gap-1.5">
                  <Waves className="h-3 w-3 text-audioaccent/80" />
                  Sharp · FFmpeg
                </span>
              </div>
            </div>
            <HeroArt />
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
            <span className="flex items-center gap-1 text-[9.5px] text-faint">
              <Kbd>Ctrl</Kbd>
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
                      <div className="mt-0.5 flex items-center gap-1.5 truncate text-[9.5px] text-faint">
                        <span className="font-mono uppercase text-muted/70">{entry.format}</span>
                        <span className="h-2.5 w-px bg-line/70" />
                        <span className="truncate">{entry.detail}</span>
                      </div>
                    </div>
                    <div className="hidden text-right sm:block">
                      <div className="font-mono text-[9px] text-faint">{formatBytes(entry.outputSize)}</div>
                      <div className="mt-0.5 text-[9px] text-faint/70">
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
              <div className="absolute inset-x-0 top-0 h-14 bg-[linear-gradient(120deg,rgb(var(--c-accent)/0.12),rgb(var(--c-audio)/0.05),transparent)]" />
              <div className="relative flex items-center justify-between">
                <div className="eyebrow">{t('Latest output')}</div>
                <span className="font-mono text-[8px] text-faint">LOCAL</span>
              </div>
              {completed[0] ? (
                <div className="relative mt-3">
                  <div className="truncate text-[12px] font-medium text-ink">{completed[0].sourceName}</div>
                  <div className="mt-1 flex items-center gap-1.5 text-[9.5px] text-faint">
                    <span className="font-mono uppercase">{completed[0].format}</span>
                    <span>·</span>
                    <span>{formatRelativeTime(completed[0].finishedAt, locale)}</span>
                  </div>
                  <div className="mt-3 flex items-center justify-between rounded-lg border border-line/60 bg-sunken/40 px-2.5 py-2">
                    <span className="truncate text-[9px] text-faint">{shortPath(completed[0].outputPath)}</span>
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
                    <div className="mt-0.5 text-[9px] text-faint">{t('Your processed files will appear here.')}</div>
                  </div>
                </div>
              )}
            </Panel>
          </div>
        </div>

        <div className="mt-8 flex items-center justify-between border-t border-line/40 pt-4 text-[9px] text-faint">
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
