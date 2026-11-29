import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import {
  AudioWaveform,
  FileImage,
  FolderOpen,
  History,
  Search,
  Trash2,
  X
} from 'lucide-react'
import type { HistoryEntry } from '@shared/types'
import { useAppStore, useHistoryStore } from '../stores'
import { useT } from '../lib/i18n'
import { formatBytes, formatRelativeTime, shortPath } from '../lib/format'
import { cn } from '../lib/cn'
import {
  Badge,
  Button,
  EmptyState,
  IconButton,
  Input,
  PageHeader,
  Panel,
  SegmentedControl
} from '../components/primitives'

type KindFilter = 'all' | 'image' | 'audio'

function EntryRow({ entry }: { entry: HistoryEntry }): JSX.Element {
  const t = useT()
  const locale = useAppStore((state) => state.locale)
  const remove = useHistoryStore((state) => state.remove)

  return (
    <div
      className={cn(
        'grid grid-cols-[minmax(0,1fr)_72px_90px_92px] items-center gap-3 px-4 py-3 transition-colors hover:bg-ink/[0.018] md:grid-cols-[minmax(0,1fr)_minmax(150px,0.7fr)_72px_96px_112px_54px]'
      )}
    >
      <div className="flex min-w-0 items-center gap-3">
        <div
          className={cn(
            'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border',
            entry.kind === 'image'
              ? 'border-imageaccent/20 bg-imageaccent/[0.07] text-imageaccent'
              : 'border-audioaccent/20 bg-audioaccent/[0.07] text-audioaccent'
          )}
        >
          {entry.kind === 'image' ? (
            <FileImage className="h-3.5 w-3.5" />
          ) : (
            <AudioWaveform className="h-3.5 w-3.5" />
          )}
        </div>
        <div className="min-w-0">
          <div className="truncate text-[11px] font-medium text-ink">{entry.sourceName}</div>
          <div className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[8.5px] text-faint">
            <span className="font-mono uppercase">{entry.format || '—'}</span>
            <span className="h-2 w-px bg-line/70" />
            <span className="truncate">{entry.detail}</span>
          </div>
          {entry.status === 'failed' && entry.error ? (
            <div className="mt-1 truncate text-[8.5px] text-neg/85">{entry.error}</div>
          ) : null}
        </div>
      </div>
      <div className="hidden min-w-0 md:block">
        <div className="truncate font-mono text-[8.5px] text-faint" title={entry.outputPath || entry.sourcePath}>
          {entry.outputPath ? shortPath(entry.outputPath) : '—'}
        </div>
        <div className="mt-0.5 text-[8px] text-faint/70">{entry.status === 'completed' ? t('Completed') : t('Failed')}</div>
      </div>
      <div className="text-right">
        <span
          className={cn(
            'inline-flex h-5 items-center rounded border px-1.5 text-[9px] font-semibold',
            entry.status === 'completed'
              ? 'border-pos/20 bg-pos/[0.07] text-pos'
              : 'border-neg/20 bg-neg/[0.07] text-neg'
          )}
        >
          {entry.status === 'completed' ? t('Completed') : t('Failed')}
        </span>
      </div>
      <div className="text-right font-mono text-[9px] text-muted">
        {formatBytes(entry.outputSize ?? 0)}
      </div>
      <div className="hidden text-right text-[9px] text-faint md:block">
        {formatRelativeTime(entry.finishedAt, locale)}
      </div>
      <div className="flex items-center justify-end gap-0.5">
        {entry.status === 'completed' && entry.outputPath ? (
          <IconButton
            label={t('Reveal')}
            size="sm"
            onClick={() => void window.pixelsound.system.showItemInFolder(entry.outputPath)}
          >
            <FolderOpen className="h-3.5 w-3.5" />
          </IconButton>
        ) : null}
        <IconButton
          label={t('Delete entry')}
          size="sm"
          onClick={() => void remove(entry.id)}
        >
          <X className="h-3.5 w-3.5" />
        </IconButton>
      </div>
    </div>
  )
}

export default function HistoryPage(): JSX.Element {
  const t = useT()
  const entries = useHistoryStore((state) => state.entries)
  const clear = useHistoryStore((state) => state.clear)
  const [query, setQuery] = useState('')
  const [kind, setKind] = useState<KindFilter>('all')

  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase()
    return entries.filter((entry) => {
      if (kind !== 'all' && entry.kind !== kind) return false
      if (!normalized) return true
      return (
        entry.sourceName.toLowerCase().includes(normalized) ||
        entry.format.toLowerCase().includes(normalized) ||
        entry.detail.toLowerCase().includes(normalized) ||
        entry.outputPath.toLowerCase().includes(normalized)
      )
    })
  }, [entries, kind, query])

  const totalBytes = entries.reduce((sum, entry) => sum + (entry.outputSize ?? 0), 0)

  const handleClear = async () => {
    await clear()
    toast.success(t('History cleared'))
  }

  return (
    <div className="page-scroll">
      <div className="page-inner">
        <PageHeader
          eyebrow={t('System')}
          title={t('History')}
          description={t('A permanent record of every finished output.')}
          actions={
            entries.length > 0 ? (
              <Button
                variant="ghost"
                size="sm"
                icon={<Trash2 className="h-3.5 w-3.5" />}
                onClick={() => void handleClear()}
              >
                {t('Clear history')}
              </Button>
            ) : null
          }
        />

        <Panel className="overflow-hidden">
          <div className="flex flex-col gap-3 border-b border-line/50 p-3 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-faint" />
              <Input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t('Search by file name or format…')}
                className="pl-9"
              />
            </div>
            <SegmentedControl
              value={kind}
              onChange={setKind}
              options={[
                { value: 'all', label: t('All'), icon: <History className="h-3 w-3" /> },
                { value: 'image', label: t('Images'), icon: <FileImage className="h-3 w-3" /> },
                { value: 'audio', label: t('Audio'), icon: <AudioWaveform className="h-3 w-3" /> }
              ]}
            />
            <div className="hidden items-center gap-3 border-l border-line/50 pl-3 text-[9px] text-faint lg:flex">
              <Badge>{entries.length}</Badge>
              <span>{formatBytes(totalBytes)}</span>
            </div>
          </div>

          {entries.length === 0 ? (
            <EmptyState
              icon={History}
              title={t('No history yet')}
              description={t('Complete a conversion to build your archive.')}
            />
          ) : filtered.length === 0 ? (
            <EmptyState
              compact
              icon={Search}
              title={t('No matching entries')}
              description={t('Try a different search or filter.')}
            />
          ) : (
            <>
              <div className="hidden grid-cols-[minmax(0,1fr)_minmax(150px,0.7fr)_72px_96px_112px_54px] gap-3 border-b border-line/40 px-4 py-2 md:grid">
                {['File', 'Output', 'Status', 'Size', 'When', ''].map((label, index) => (
                  <span
                    key={`${label}-${index}`}
                    className={cn('eyebrow text-[8.5px]', index >= 2 && 'text-right')}
                  >
                    {index === 0 ? t('File') : index === 1 ? t('Output') : index === 2 ? t('Status') : index === 3 ? t('Size') : index === 4 ? t('When') : ''}
                  </span>
                ))}
              </div>
              <div className="divide-y divide-line/40">
                {filtered.map((entry) => (
                  <EntryRow key={entry.id} entry={entry} />
                ))}
              </div>
            </>
          )}
        </Panel>
        {entries.length > 0 ? (
          <p className="mt-3 px-1 text-[9px] text-faint">
            {t('Full outputs stay on disk. History only remembers where they are.')}
          </p>
        ) : null}
      </div>
    </div>
  )
}
