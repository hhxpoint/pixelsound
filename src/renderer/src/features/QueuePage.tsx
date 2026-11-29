import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import {
  AlertTriangle,
  AudioWaveform,
  CheckCircle2,
  Clock3,
  FolderOpen,
  ImagePlus,
  ListChecks,
  Loader2,
  RotateCcw,
  Trash2,
  X,
  XCircle
} from 'lucide-react'
import type { Job, JobStatus } from '@shared/types'
import { useAppStore, useJobsStore } from '../stores'
import { useT } from '../lib/i18n'
import { formatBytes, formatRelativeTime, shortPath } from '../lib/format'
import { cn } from '../lib/cn'
import {
  Badge,
  Button,
  EmptyState,
  IconButton,
  PageHeader,
  Panel,
  ProgressBar,
  Tabs
} from '../components/primitives'

type QueueTab = 'all' | 'active' | 'finished'

const STATUS_LABELS: Record<JobStatus, string> = {
  queued: 'Queued',
  running: 'Processing',
  completed: 'Completed',
  failed: 'Failed',
  canceled: 'Canceled'
}

const STATUS_TONES: Record<JobStatus, 'neutral' | 'accent' | 'pos' | 'neg' | 'warn'> = {
  queued: 'neutral',
  running: 'accent',
  completed: 'pos',
  failed: 'neg',
  canceled: 'warn'
}

function StatusIcon({ status }: { status: JobStatus }): JSX.Element {
  if (status === 'running') return <Loader2 className="h-3 w-3 animate-spin" />
  if (status === 'completed') return <CheckCircle2 className="h-3 w-3" />
  if (status === 'failed') return <AlertTriangle className="h-3 w-3" />
  if (status === 'canceled') return <XCircle className="h-3 w-3" />
  return <Clock3 className="h-3 w-3" />
}

function JobRow({ job }: { job: Job }): JSX.Element {
  const t = useT()
  const locale = useAppStore((state) => state.locale)
  const cancel = useJobsStore((state) => state.cancel)
  const retry = useJobsStore((state) => state.retry)
  const active = job.status === 'queued' || job.status === 'running'
  const percent = Math.round(job.progress * 100)

  const handleCancel = async () => {
    try {
      await cancel(job.id)
    } catch (error) {
      toast.error(t('Could not cancel job'), {
        description: error instanceof Error ? error.message : String(error)
      })
    }
  }

  const handleRetry = async () => {
    try {
      await retry(job.id)
    } catch (error) {
      toast.error(t('Could not retry job'), {
        description: error instanceof Error ? error.message : String(error)
      })
    }
  }

  return (
    <div className="group px-4 py-3 transition-colors hover:bg-ink/[0.018]">
      <div className="flex items-center gap-3">
        <div
          className={cn(
            'relative flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border',
            job.kind === 'image'
              ? 'border-imageaccent/20 bg-imageaccent/[0.07] text-imageaccent'
              : 'border-audioaccent/20 bg-audioaccent/[0.07] text-audioaccent'
          )}
        >
          {job.kind === 'image' ? (
            <ImagePlus className="h-4 w-4" strokeWidth={1.7} />
          ) : (
            <AudioWaveform className="h-4 w-4" strokeWidth={1.7} />
          )}
          {job.status === 'running' ? (
            <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full border-2 border-canvas bg-accent" />
          ) : null}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="truncate text-[11.5px] font-medium text-ink">{job.sourceName}</span>
            <Badge tone={STATUS_TONES[job.status]}>
              <StatusIcon status={job.status} />
              {t(STATUS_LABELS[job.status])}
            </Badge>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 font-mono text-[8.5px] text-faint">
            <span>{job.detail}</span>
            <span className="h-2 w-px bg-line/70" />
            <span>{formatRelativeTime(job.finishedAt ?? job.createdAt, locale)}</span>
            {active ? (
              <>
                <span className="h-2 w-px bg-line/70" />
                <span className={job.status === 'running' ? 'text-accent/80' : ''}>
                  {job.status === 'running' ? `${percent}%` : t('Queued jobs will start when a slot is free.')}
                </span>
              </>
            ) : null}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {job.status === 'completed' && job.outputPath ? (
            <>
              <span className="hidden text-right sm:block">
                <span className="block font-mono text-[9px] text-muted">
                  {formatBytes(job.outputSize)}
                </span>
                <span className="block max-w-[170px] truncate text-[8px] text-faint" title={job.outputPath}>
                  {shortPath(job.outputPath)}
                </span>
              </span>
              <IconButton
                label={t('Reveal output')}
                size="sm"
                onClick={() => void window.pixelsound.system.showItemInFolder(job.outputPath!)}
              >
                <FolderOpen className="h-3.5 w-3.5" />
              </IconButton>
            </>
          ) : null}
          {active ? (
            <IconButton label={t('Cancel job')} size="sm" variant="danger" onClick={() => void handleCancel()}>
              <X className="h-3.5 w-3.5" />
            </IconButton>
          ) : null}
          {job.status === 'failed' || job.status === 'canceled' ? (
            <Button
              variant="ghost"
              size="xs"
              icon={<RotateCcw className="h-3 w-3" />}
              onClick={() => void handleRetry()}
            >
              {t('Retry')}
            </Button>
          ) : null}
        </div>
      </div>

      {job.status === 'running' || (job.status === 'queued' && job.progress > 0) ? (
        <div className="mt-2.5 flex items-center gap-2 pl-12">
          <ProgressBar
            className="h-1"
            tone={job.kind === 'audio' ? 'audio' : 'accent'}
            value={job.progress}
            indeterminate={job.status === 'running' && job.progress < 0.03}
          />
          <span className="w-8 shrink-0 text-right font-mono text-[8.5px] text-faint">
            {percent}%
          </span>
        </div>
      ) : null}

      {job.status === 'failed' && job.error ? (
        <div className="ml-12 mt-2 rounded-md border border-neg/15 bg-neg/[0.045] px-2.5 py-1.5 text-[9px] leading-relaxed text-neg/85">
          {job.error}
        </div>
      ) : null}
    </div>
  )
}

export default function QueuePage(): JSX.Element {
  const t = useT()
  const jobs = useJobsStore((state) => state.jobs)
  const clearFinished = useJobsStore((state) => state.clearFinished)
  const setView = useAppStore((state) => state.setView)
  const [tab, setTab] = useState<QueueTab>('all')

  const sorted = useMemo(
    () => [...jobs].sort((a, b) => b.createdAt - a.createdAt),
    [jobs]
  )
  const activeJobs = sorted.filter((job) => ['queued', 'running'].includes(job.status))
  const finishedJobs = sorted.filter((job) =>
    ['completed', 'failed', 'canceled'].includes(job.status)
  )
  const filtered =
    tab === 'active' ? activeJobs : tab === 'finished' ? finishedJobs : sorted
  const completedCount = sorted.filter((job) => job.status === 'completed').length

  const handleClear = async () => {
    await clearFinished()
    toast.success(t('Removed finished jobs.'))
  }

  return (
    <div className="page-scroll">
      <div className="page-inner">
        <PageHeader
          eyebrow={t('System')}
          title={t('Job queue')}
          description={t('Track every conversion with live progress.')}
          actions={
            <>
              {activeJobs.length > 0 ? (
                <span className="flex items-center gap-1.5 rounded-full border border-accent/20 bg-accent/[0.07] px-2.5 py-1 text-[9.5px] font-medium text-accent">
                  <span className="relative flex h-1.5 w-1.5">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent opacity-60" />
                    <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-accent" />
                  </span>
                  {t('{count} active', { count: activeJobs.length })}
                </span>
              ) : null}
              {finishedJobs.length > 0 ? (
                <Button
                  variant="ghost"
                  size="sm"
                  icon={<Trash2 className="h-3.5 w-3.5" />}
                  onClick={() => void handleClear()}
                >
                  {t('Clear finished')}
                </Button>
              ) : null}
            </>
          }
        />

        <div className="mb-4 grid gap-2.5 sm:grid-cols-3">
          {[
            { label: t('Active'), value: activeJobs.length, tone: 'text-accent' },
            { label: t('Completed'), value: completedCount, tone: 'text-pos' },
            { label: t('Total'), value: sorted.length, tone: 'text-muted' }
          ].map((stat) => (
            <Panel key={stat.label} className="flex items-center justify-between px-4 py-3">
              <span className="text-[10px] font-medium text-faint">{stat.label}</span>
              <span className={cn('stat-value text-[20px] font-semibold', stat.tone)}>
                {stat.value}
              </span>
            </Panel>
          ))}
        </div>

        <Panel className="overflow-hidden">
          <Tabs
            value={tab}
            onChange={setTab}
            className="px-2"
            tabs={[
              { value: 'all', label: t('All'), count: sorted.length },
              { value: 'active', label: t('Active'), count: activeJobs.length },
              { value: 'finished', label: t('Finished'), count: finishedJobs.length }
            ]}
          />
          {filtered.length === 0 ? (
            sorted.length === 0 ? (
              <EmptyState
                icon={ListChecks}
                title={t('Queue is empty')}
                description={t('Start a retouch or conversion and progress will show up here.')}
                action={
                  <div className="flex items-center gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      icon={<ImagePlus className="h-3.5 w-3.5" />}
                      onClick={() => setView('studio')}
                    >
                      {t('Image Studio')}
                    </Button>
                    <Button
                      variant="soft"
                      size="sm"
                      icon={<AudioWaveform className="h-3.5 w-3.5" />}
                      onClick={() => setView('audio')}
                    >
                      {t('Audio Studio')}
                    </Button>
                  </div>
                }
              />
            ) : (
              <EmptyState
                compact
                icon={ListChecks}
                title={t('No jobs in this view')}
                description={t('Switch tabs to see the rest of the queue.')}
              />
            )
          ) : (
            <div className="divide-y divide-line/40">
              {filtered.map((job) => (
                <JobRow key={job.id} job={job} />
              ))}
            </div>
          )}
        </Panel>
        {sorted.length > 0 ? (
          <p className="mt-3 px-1 text-[9px] leading-relaxed text-faint">
            {t('Queue will process files in the background.')} · {t('Canceled jobs keep their source files untouched.')}
          </p>
        ) : null}
      </div>
    </div>
  )
}
