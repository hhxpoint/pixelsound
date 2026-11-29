import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type DragEvent
} from 'react'
import { toast } from 'sonner'
import {
  ArrowRight,
  AudioWaveform,
  Check,
  FileAudio,
  FolderOpen,
  ListChecks,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Trash2,
  X
} from 'lucide-react'
import type {
  AudioAnalysis,
  AudioFormat,
  AudioMeta,
  AudioOutputOptions,
  AudioTrim
} from '@shared/types'
import {
  AUDIO_FORMATS,
  AUDIO_PRESETS,
  DEFAULT_AUDIO_OPTIONS,
  SAMPLE_RATES
} from '@shared/constants'
import { expandPattern, extensionFor, stemOf } from '@shared/naming'
import { useAppStore } from '../stores'
import { useT } from '../lib/i18n'
import {
  formatBytes,
  formatDuration,
  shortPath,
  stripIpcError
} from '../lib/format'
import { cn } from '../lib/cn'
import { droppedFilePaths, hasFileDrag } from '../lib/files'
import {
  Badge,
  Button,
  Field,
  IconButton,
  Input,
  PageHeader,
  Panel,
  SectionLabel,
  SegmentedControl,
  Select,
  SliderField,
  SwitchRow
} from '../components/primitives'
import Waveform from './Waveform'

interface AudioEntry {
  meta: AudioMeta
  analysis: AudioAnalysis | null
  analyzing: boolean
  trim: AudioTrim | null
  error?: string | null
}

const PRESET_LABELS: Record<string, string> = {
  podcast: 'Podcast',
  streaming: 'Streaming',
  lossless: 'Lossless',
  voice: 'Voice'
}

function formatShort(seconds: number): string {
  const total = Math.max(0, Math.round(seconds))
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}

export default function AudioStudio(): JSX.Element {
  const t = useT()
  const setView = useAppStore((state) => state.setView)
  const settings = useAppStore((state) => state.settings)
  const [entries, setEntries] = useState<AudioEntry[]>([])
  const [selectedPath, setSelectedPath] = useState<string | null>(null)
  const [options, setOptions] = useState<AudioOutputOptions>(() => ({
    ...DEFAULT_AUDIO_OPTIONS
  }))
  const [loading, setLoading] = useState(false)
  const [starting, setStarting] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const audioRef = useRef<HTMLAudioElement>(null)
  const entriesRef = useRef(entries)
  entriesRef.current = entries

  const selectedEntry = entries.find((entry) => entry.meta.path === selectedPath) ?? null
  const selectedMeta = selectedEntry?.meta ?? null
  const analysis = selectedEntry?.analysis ?? null

  const patchOptions = (patch: Partial<AudioOutputOptions>) =>
    setOptions((previous) => ({ ...previous, ...patch }))

  const ensureAnalysis = useCallback(
    async (path: string) => {
      const entry = entriesRef.current.find((item) => item.meta.path === path)
      if (!entry || entry.analysis || entry.analyzing) return
      setEntries((current) =>
        current.map((item) =>
          item.meta.path === path ? { ...item, analyzing: true, error: null } : item
        )
      )
      try {
        const nextAnalysis = await window.pixelsound.media.analyzeAudio(path)
        setEntries((current) =>
          current.map((item) =>
            item.meta.path === path
              ? { ...item, analysis: nextAnalysis, analyzing: false }
              : item
          )
        )
      } catch (error) {
        const message = stripIpcError(error)
        setEntries((current) =>
          current.map((item) =>
            item.meta.path === path
              ? { ...item, analyzing: false, error: message }
              : item
          )
        )
        toast.error(t('Could not analyze audio'), { description: message })
      }
    },
    [t]
  )

  useEffect(() => {
    if (selectedPath) void ensureAnalysis(selectedPath)
  }, [selectedPath, ensureAnalysis])

  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return
    audio.pause()
    audio.currentTime = 0
    setPlaying(false)
    setCurrentTime(0)
  }, [selectedPath, analysis?.previewUrl])

  const addPaths = useCallback(
    async (paths: string[]) => {
      if (!paths.length) return
      setLoading(true)
      try {
        const metas = await window.pixelsound.media.probeAudio(paths)
        if (!metas.length) {
          toast.error(t('No supported audio files were found.'))
          return
        }
        const existing = new Set(entriesRef.current.map((entry) => entry.meta.path))
        const nextEntries: AudioEntry[] = metas
          .filter((meta) => !existing.has(meta.path))
          .map((meta) => ({ meta, analysis: null, analyzing: false, trim: null }))
        if (!nextEntries.length) return
        setEntries((current) => [...current, ...nextEntries])
        setSelectedPath((current) => current ?? nextEntries[0].meta.path)
        toast.success(t('audio files added', { count: nextEntries.length }))
      } catch (error) {
        toast.error(t('Could not add audio'), { description: stripIpcError(error) })
      } finally {
        setLoading(false)
      }
    },
    [t]
  )

  const openPicker = useCallback(async () => {
    try {
      const paths = await window.pixelsound.dialog.openAudio()
      await addPaths(paths)
    } catch (error) {
      toast.error(t('Could not add audio'), { description: stripIpcError(error) })
    }
  }, [addPaths, t])

  useEffect(() => {
    const handler = () => void openPicker()
    window.addEventListener('ps:import-audio', handler)
    return () => window.removeEventListener('ps:import-audio', handler)
  }, [openPicker])

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setDragging(false)
    const paths = droppedFilePaths(event, 'audio')
    if (!paths.length) {
      toast.error(t('No supported audio files were found.'))
      return
    }
    void addPaths(paths)
  }

  const dragHandlers = {
    onDragOver: (event: DragEvent<HTMLDivElement>) => {
      if (!hasFileDrag(event)) return
      event.preventDefault()
      setDragging(true)
    },
    onDragLeave: (event: DragEvent<HTMLDivElement>) => {
      if (event.currentTarget === event.target) setDragging(false)
    },
    onDrop: handleDrop
  }

  const removeEntry = (path: string) => {
    const index = entries.findIndex((entry) => entry.meta.path === path)
    const next = entries.filter((entry) => entry.meta.path !== path)
    setEntries(next)
    if (selectedPath === path) {
      setSelectedPath(next[Math.min(index, next.length - 1)]?.meta.path ?? null)
    }
    if (audioRef.current) audioRef.current.pause()
  }

  const setTrim = (trim: AudioTrim | null) => {
    if (!selectedPath) return
    setEntries((current) =>
      current.map((entry) =>
        entry.meta.path === selectedPath ? { ...entry, trim } : entry
      )
    )
    const audio = audioRef.current
    if (audio && trim && (audio.currentTime < trim.start || audio.currentTime > trim.end)) {
      audio.currentTime = trim.start
      setCurrentTime(trim.start)
    }
  }

  const togglePlay = async () => {
    const audio = audioRef.current
    if (!audio || !analysis) return
    if (audio.paused) {
      const trim = selectedEntry?.trim
      if (trim && (audio.currentTime < trim.start || audio.currentTime >= trim.end - 0.03)) {
        audio.currentTime = trim.start
      }
      try {
        await audio.play()
      } catch {
        /* the proxy may still be loading */
      }
    } else {
      audio.pause()
    }
  }

  const seek = (seconds: number) => {
    const audio = audioRef.current
    if (!audio) return
    audio.currentTime = Math.min(seconds, audio.duration || Infinity)
    setCurrentTime(seconds)
  }

  const changeFormat = (format: AudioFormat) => {
    const spec = AUDIO_FORMATS.find((item) => item.id === format)
    setOptions((previous) => ({
      ...previous,
      format,
      sampleRate: format === 'opus' ? 48000 : previous.sampleRate,
      bitrate:
        spec && spec.bitrates.length
          ? spec.bitrates.includes(192)
            ? 192
            : spec.bitrates[Math.floor(spec.bitrates.length / 2)]
          : previous.bitrate,
      bitDepth: spec?.bitDepths?.[spec.bitDepths.length - 1] ?? previous.bitDepth
    }))
  }

  const applyPreset = (values: Partial<AudioOutputOptions>) => {
    setOptions((previous) => ({ ...previous, ...values }))
  }

  const ext = extensionFor(options.format)
  const previewName = selectedMeta
    ? `${expandPattern(options.pattern || '{name}', {
        name: stemOf(selectedMeta.name),
        format: ext
      })}.${ext}`
    : `audio.${ext}`
  const defaultDir =
    settings?.outputMode === 'custom' && settings.customOutputDir
      ? shortPath(settings.customOutputDir)
      : t('Next to source')
  const outputDirLabel = options.outputDir ? shortPath(options.outputDir) : defaultDir
  const formatSpec = AUDIO_FORMATS.find((item) => item.id === options.format)
  const totalDuration = entries.reduce((sum, entry) => sum + entry.meta.durationMs, 0)
  const selectedDuration = selectedMeta ? selectedMeta.durationMs / 1000 : 0
  const trim = selectedEntry?.trim ?? null
  const effectiveDuration = trim ? trim.end - trim.start : selectedDuration

  const chooseFolder = async () => {
    const directory = await window.pixelsound.dialog.openFolder(t('Output folder'))
    if (directory) patchOptions({ outputDir: directory })
  }

  const startConversion = async () => {
    if (!entries.length) return
    if (!options.pattern.trim()) {
      toast.error(t('Name pattern cannot be empty.'))
      return
    }
    setStarting(true)
    try {
      const count = await window.pixelsound.jobs.enqueueAudio({
        entries: entries.map((entry) => ({
          path: entry.meta.path,
          trim: entry.trim
        })),
        options
      })
      toast.success(t('audio queued', { count }), {
        description: t('Queue will process files in the background.')
      })
      setView('queue')
    } catch (error) {
      toast.error(t('Conversion failed to start'), { description: stripIpcError(error) })
    } finally {
      setStarting(false)
    }
  }

  if (!entries.length) {
    return (
      <div className="page-scroll" {...dragHandlers}>
        <div className="page-inner">
          <PageHeader
            eyebrow={t('Sound')}
            title={t('Audio format conversion')}
            description={t('Seven formats, waveform trimming, loudness normalization.')}
            actions={
              <Button
                variant="primary"
                size="sm"
                icon={<AudioWaveform className="h-3.5 w-3.5" />}
                onClick={() => void openPicker()}
                loading={loading}
              >
                {t('Add audio')}
              </Button>
            }
          />
          <div
            className={cn(
              'relative overflow-hidden rounded-3xl border bg-surface/60 transition-all',
              dragging
                ? 'border-audioaccent/70 bg-audioaccent/[0.04] shadow-glow'
                : 'border-line/70 shadow-card'
            )}
          >
            <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(700px_380px_at_50%_-10%,rgb(var(--c-audio)/0.12),transparent_60%),radial-gradient(520px_300px_at_90%_110%,rgb(var(--c-accent)/0.08),transparent_60%)]" />
            <div
              className="pointer-events-none absolute inset-0 opacity-20 dot-grid"
              style={{ maskImage: 'radial-gradient(circle at center, black, transparent 70%)' }}
            />
            <div className="relative flex min-h-[480px] flex-col items-center justify-center px-8 py-14 text-center">
              <div className="relative mb-6">
                <div className="absolute inset-0 scale-[2] rounded-full bg-audioaccent/10 blur-3xl" />
                <div className="flex h-[76px] w-[76px] items-center justify-center rounded-3xl border border-line/80 bg-raised/85 shadow-card backdrop-blur">
                  <AudioWaveform className="h-7 w-7 text-audioaccent" strokeWidth={1.5} />
                </div>
                <div className="absolute -bottom-2 -right-2 flex h-7 w-7 items-center justify-center rounded-xl border border-line bg-surface shadow-card">
                  <Play className="ml-0.5 h-3 w-3 fill-audioaccent text-audioaccent" />
                </div>
              </div>
              <div className="mb-4 flex h-8 items-end gap-[3px]">
                {[12, 22, 34, 18, 42, 28, 50, 36, 62, 30, 48, 24, 40, 17, 32, 20, 44, 26, 36, 14].map(
                  (height, index) => (
                    <span
                      key={index}
                      className="w-[3px] rounded-full bg-gradient-to-t from-audioaccent/15 via-audioaccent/70 to-audioaccent"
                      style={{ height }}
                    />
                  )
                )}
              </div>
              <h2 className="title-display text-[25px] font-semibold tracking-[-0.03em] text-ink">
                {t('Drop audio or video files here.')}
              </h2>
              <p className="mt-2 max-w-md text-[11.5px] leading-relaxed text-muted">
                {t('Extracting audio from video is supported automatically.')}
              </p>
              <div className="mt-6 flex gap-2">
                <Button
                  variant="primary"
                  icon={<AudioWaveform className="h-3.5 w-3.5" />}
                  onClick={() => void openPicker()}
                  loading={loading}
                >
                  {t('Add audio')}
                </Button>
              </div>
              <div className="mt-7 flex flex-wrap justify-center gap-2">
                {AUDIO_FORMATS.map((format) => (
                  <span
                    key={format.id}
                    className="rounded-md border border-line/60 bg-sunken/50 px-2 py-1 font-mono text-[8.5px] text-faint"
                  >
                    {format.label}
                  </span>
                ))}
              </div>
              <div className="mt-8 grid w-full max-w-xl grid-cols-3 gap-3 border-t border-line/40 pt-5 text-left">
                {[
                  ['Waveform trim', 'Frame-accurate trims are written into every export.'],
                  ['Loudness ready', 'One switch to normalize to −16 LUFS.'],
                  ['Codecs built in', 'FFmpeg handles seven output formats locally.']
                ].map(([title, description]) => (
                  <div key={title}>
                    <div className="flex items-center gap-1.5 text-[10px] font-semibold text-ink">
                      <Check className="h-2.5 w-2.5 text-pos" strokeWidth={3} />
                      {t(title)}
                    </div>
                    <p className="mt-1 text-[9px] leading-relaxed text-faint">{t(description)}</p>
                  </div>
                ))}
              </div>
            </div>
            {dragging ? (
              <div className="pointer-events-none absolute inset-3 flex items-center justify-center rounded-2xl border-2 border-dashed border-audioaccent/60 bg-canvas/55 backdrop-blur-sm">
                <div className="flex items-center gap-2 rounded-xl border border-audioaccent/30 bg-audioaccent/10 px-4 py-2 text-[12px] font-medium text-audioaccent">
                  <AudioWaveform className="h-4 w-4" />
                  {t('Drop audio')}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden" {...dragHandlers}>
      <div className="flex h-[72px] shrink-0 items-center justify-between border-b border-line/50 px-6">
        <div>
          <div className="eyebrow mb-1">{t('Sound')}</div>
          <h1 className="title-display text-[20px] font-semibold tracking-[-0.03em] text-ink">
            {t('Audio Studio')}
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            icon={<AudioWaveform className="h-3.5 w-3.5" />}
            onClick={() => void openPicker()}
            loading={loading}
          >
            {t('Add audio')}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            icon={<Trash2 className="h-3.5 w-3.5" />}
            onClick={() => {
              setEntries([])
              setSelectedPath(null)
              audioRef.current?.pause()
            }}
          >
            {t('Remove all')}
          </Button>
        </div>
      </div>

      <div className="flex min-h-0 flex-1">
        <aside className="flex w-[278px] shrink-0 flex-col border-r border-line/50 bg-canvas/30">
          <div className="flex h-10 items-center justify-between border-b border-line/40 px-3">
            <div className="flex items-center gap-1.5">
              <Badge tone="audio">{entries.length}</Badge>
              <span className="text-[10px] font-semibold text-muted">{t('Files')}</span>
            </div>
            <span className="font-mono text-[8.5px] text-faint">{formatDuration(totalDuration)}</span>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-1.5">
            {entries.map((entry) => {
              const selected = entry.meta.path === selectedPath
              return (
                <div
                  key={entry.meta.path}
                  className={cn(
                    'group relative mb-0.5 flex h-[52px] items-center gap-2 rounded-lg px-2 transition-colors',
                    selected ? 'bg-audioaccent/[0.07]' : 'hover:bg-ink/[0.03]'
                  )}
                >
                  {selected ? (
                    <span className="absolute left-0 top-1/2 h-5 w-[2px] -translate-y-1/2 rounded-full bg-audioaccent" />
                  ) : null}
                  <button
                    type="button"
                    onClick={() => setSelectedPath(entry.meta.path)}
                    className="flex min-w-0 flex-1 items-center gap-2 text-left"
                  >
                    <div
                      className={cn(
                        'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border',
                        selected
                          ? 'border-audioaccent/25 bg-audioaccent/10 text-audioaccent'
                          : 'border-line/60 bg-raised text-faint'
                      )}
                    >
                      {entry.analyzing ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <FileAudio className="h-3.5 w-3.5" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div
                        className={cn(
                          'truncate text-[10.5px] font-medium',
                          selected ? 'text-ink' : 'text-muted'
                        )}
                      >
                        {entry.meta.name}
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[8px] text-faint">
                        <span className="uppercase">{entry.meta.ext}</span>
                        <span>·</span>
                        <span>{formatDuration(entry.meta.durationMs)}</span>
                        {entry.meta.hasVideo ? (
                          <>
                            <span>·</span>
                            <span className="text-accent/80">VIDEO</span>
                          </>
                        ) : null}
                        {entry.trim ? (
                          <>
                            <span>·</span>
                            <span className="text-audioaccent/90">TRIM</span>
                          </>
                        ) : null}
                      </div>
                    </div>
                  </button>
                  <IconButton
                    label={t('Remove file')}
                    size="sm"
                    className="h-6 w-6 opacity-0 transition-opacity group-hover:opacity-100"
                    onClick={() => removeEntry(entry.meta.path)}
                  >
                    <X className="h-3 w-3" />
                  </IconButton>
                </div>
              )
            })}
          </div>
          <div className="border-t border-line/40 px-3 py-2.5">
            <Button
              variant="soft"
              size="xs"
              className="w-full"
              icon={<AudioWaveform className="h-3 w-3" />}
              onClick={() => void openPicker()}
            >
              {t('Add audio')}
            </Button>
          </div>
        </aside>

        <div className="min-w-0 flex-1 overflow-y-auto">
          {selectedMeta && selectedEntry ? (
            <div className="mx-auto max-w-[1020px] space-y-4 p-5">
              <div className="flex items-start justify-between gap-4">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-audioaccent/25 bg-audioaccent/10 text-audioaccent">
                    <FileAudio className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h2 className="truncate text-[14px] font-semibold text-ink">{selectedMeta.name}</h2>
                      <Badge tone="audio">{selectedMeta.ext.toUpperCase()}</Badge>
                      {selectedMeta.hasVideo ? <Badge tone="accent">VIDEO</Badge> : null}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[8.5px] text-faint">
                      <span>{formatDuration(selectedMeta.durationMs)}</span>
                      {selectedMeta.sampleRate ? <span>{selectedMeta.sampleRate} Hz</span> : null}
                      {selectedMeta.channels ? (
                        <span>
                          {selectedMeta.channels === 1 ? t('Mono channel') : t('Stereo channel')}
                        </span>
                      ) : null}
                      {selectedMeta.bitrate ? <span>{selectedMeta.bitrate} kbps</span> : null}
                      <span>{formatBytes(selectedMeta.size)}</span>
                      {selectedMeta.title ? (
                        <span className="max-w-[260px] truncate text-muted/70">
                          {selectedMeta.title}
                          {selectedMeta.artist ? ` — ${selectedMeta.artist}` : ''}
                        </span>
                      ) : null}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <Badge tone="pos">LOCAL</Badge>
                  <IconButton
                    label={t('Remove file')}
                    size="sm"
                    onClick={() => removeEntry(selectedMeta.path)}
                  >
                    <X className="h-3.5 w-3.5" />
                  </IconButton>
                </div>
              </div>

              <Panel className="p-4">
                <div className="mb-3 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      aria-label={playing ? t('Pause') : t('Play')}
                      onClick={() => void togglePlay()}
                      disabled={!analysis}
                      className="flex h-9 w-9 items-center justify-center rounded-full bg-audioaccent text-[#04231f] transition hover:brightness-110 disabled:opacity-40"
                    >
                      {playing ? (
                        <Pause className="h-4 w-4 fill-current" />
                      ) : (
                        <Play className="ml-0.5 h-4 w-4 fill-current" />
                      )}
                    </button>
                    <div className="font-mono text-[10px] text-muted">
                      {formatShort(currentTime)}
                      <span className="mx-1 text-faint">/</span>
                      <span className="text-faint">{formatShort(selectedDuration)}</span>
                    </div>
                    {trim ? (
                      <Badge tone="audio">
                        {t('Trim')} {formatShort(trim.start)}–{formatShort(trim.end)}
                      </Badge>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-1.5">
                    {trim ? (
                      <Button
                        variant="ghost"
                        size="xs"
                        icon={<RotateCcw className="h-3 w-3" />}
                        onClick={() => setTrim(null)}
                      >
                        {t('Full track')}
                      </Button>
                    ) : null}
                    <span className="rounded-md border border-line/60 bg-sunken/40 px-2 py-1 font-mono text-[8px] text-faint">
                      −16 LUFS ready
                    </span>
                  </div>
                </div>

                {selectedEntry.analyzing ? (
                  <div className="flex h-[128px] flex-col items-center justify-center gap-2 rounded-xl border border-line/60 bg-sunken/40">
                    <Loader2 className="h-4 w-4 animate-spin text-audioaccent" />
                    <span className="text-[10px] text-faint">{t('Analyzing waveform…')}</span>
                  </div>
                ) : analysis ? (
                  <Waveform
                    peaks={analysis.peaks}
                    duration={selectedDuration}
                    trim={trim}
                    currentTime={currentTime}
                    onTrimChange={setTrim}
                    onSeek={seek}
                  />
                ) : (
                  <div className="flex h-[128px] flex-col items-center justify-center gap-2 rounded-xl border border-line/60 bg-sunken/40">
                    <AudioWaveform className="h-5 w-5 text-faint" />
                    <span className="max-w-sm text-center text-[9.5px] text-faint">
                      {selectedEntry.error ?? t('Waveform unavailable')}
                    </span>
                    <Button
                      variant="soft"
                      size="xs"
                      onClick={() => void ensureAnalysis(selectedMeta.path)}
                    >
                      {t('Retry')}
                    </Button>
                  </div>
                )}

                <div className="mt-3 grid grid-cols-[1fr_1fr_auto] items-end gap-2.5">
                  <Field label={t('Start point')}>
                    <Input
                      type="number"
                      min={0}
                      max={Math.max(0, selectedDuration - 0.2)}
                      step={0.1}
                      value={trim ? Number(trim.start.toFixed(2)) : 0}
                      onChange={(event) => {
                        const value = Math.max(0, Number(event.target.value) || 0)
                        const end = trim?.end ?? selectedDuration
                        setTrim({ start: Math.min(value, end - 0.2), end })
                      }}
                      disabled={!analysis}
                      className="h-8 font-mono text-[10px]"
                    />
                  </Field>
                  <Field label={t('End point')}>
                    <Input
                      type="number"
                      min={0.2}
                      max={selectedDuration}
                      step={0.1}
                      value={trim ? Number(trim.end.toFixed(2)) : Number(selectedDuration.toFixed(2))}
                      onChange={(event) => {
                        const value = Math.max(0.2, Number(event.target.value) || 0)
                        const start = trim?.start ?? 0
                        setTrim({
                          start,
                          end: Math.max(start + 0.2, Math.min(value, selectedDuration))
                        })
                      }}
                      disabled={!analysis}
                      className="h-8 font-mono text-[10px]"
                    />
                  </Field>
                  <div className="pb-1.5 text-right">
                    <div className="font-mono text-[10px] text-audioaccent">
                      {formatDuration(effectiveDuration * 1000)}
                    </div>
                    <div className="mt-0.5 text-[8.5px] text-faint">{t('Duration')}</div>
                  </div>
                </div>
                <audio
                  ref={audioRef}
                  src={analysis?.previewUrl}
                  onPlay={() => setPlaying(true)}
                  onPause={() => setPlaying(false)}
                  onTimeUpdate={(event) => {
                    const audio = event.currentTarget
                    setCurrentTime(audio.currentTime)
                    const activeTrim = selectedEntry?.trim
                    if (activeTrim && audio.currentTime >= activeTrim.end - 0.03) {
                      audio.pause()
                      audio.currentTime = activeTrim.end
                    }
                  }}
                  onEnded={() => {
                    setPlaying(false)
                    setCurrentTime(0)
                  }}
                  className="hidden"
                />
              </Panel>

              <Panel className="p-4">
                <SectionLabel right={<Sparkles className="h-3 w-3 text-audioaccent/70" />}>
                  {t('Output settings')}
                </SectionLabel>
                <div className="mb-3 flex flex-wrap gap-1.5">
                  {AUDIO_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => applyPreset(preset.values)}
                      className="rounded-md border border-line/70 bg-sunken/40 px-2 py-1 text-[9.5px] font-medium text-muted transition-colors hover:border-line hover:bg-raised hover:text-ink"
                    >
                      {t(PRESET_LABELS[preset.id] ?? preset.id)}
                    </button>
                  ))}
                </div>

                <div className="grid gap-3.5 md:grid-cols-2">
                  <Field label={t('Format')}>
                    <Select
                      value={options.format}
                      onValueChange={(value) => changeFormat(value as AudioFormat)}
                      options={AUDIO_FORMATS.map((format) => ({
                        value: format.id,
                        label: format.label
                      }))}
                    />
                  </Field>

                  {formatSpec?.lossy ? (
                    <Field label={t('Bitrate')}>
                      <Select
                        value={String(options.bitrate)}
                        onValueChange={(value) => patchOptions({ bitrate: Number(value) })}
                        options={(formatSpec.bitrates.length
                          ? formatSpec.bitrates
                          : [96, 128, 192, 256, 320]
                        ).map((bitrate) => ({
                          value: String(bitrate),
                          label: `${bitrate} kbps`
                        }))}
                      />
                    </Field>
                  ) : options.format === 'flac' ? (
                    <Field label={t('Compression')}>
                      <Select
                        value={options.flacCompression}
                        onValueChange={(value) =>
                          patchOptions({
                            flacCompression: value as AudioOutputOptions['flacCompression']
                          })
                        }
                        options={[
                          { value: 'fast', label: t('Fast') },
                          { value: 'balanced', label: t('Balanced') },
                          { value: 'maximum', label: t('Maximum') }
                        ]}
                      />
                    </Field>
                  ) : (
                    <Field label={t('Bit depth')}>
                      <Select
                        value={String(options.bitDepth)}
                        onValueChange={(value) =>
                          patchOptions({ bitDepth: Number(value) as 16 | 24 })
                        }
                        options={(formatSpec?.bitDepths ?? [16, 24]).map((depth) => ({
                          value: String(depth),
                          label: `${depth}-bit`
                        }))}
                      />
                    </Field>
                  )}

                  <Field
                    label={t('Sample rate')}
                    hint={
                      options.format === 'opus'
                        ? t('Opus always resamples to 48 kHz.')
                        : undefined
                    }
                  >
                    <Select
                      value={String(options.sampleRate)}
                      onValueChange={(value) =>
                        patchOptions({
                          sampleRate:
                            value === 'keep'
                              ? 'keep'
                              : (Number(value) as AudioOutputOptions['sampleRate'])
                        })
                      }
                      options={SAMPLE_RATES.filter(
                        (rate) => options.format !== 'opus' || rate.value === 'keep' || rate.value === 48000
                      ).map((rate) => ({
                        value: String(rate.value),
                        label: rate.value === 'keep' ? t('Keep') : rate.label
                      }))}
                    />
                  </Field>

                  <Field label={t('Channels')}>
                    <Select
                      value={options.channels}
                      onValueChange={(value) =>
                        patchOptions({ channels: value as AudioOutputOptions['channels'] })
                      }
                      options={[
                        { value: 'keep', label: t('Keep') },
                        { value: 'mono', label: t('Mono channel') },
                        { value: 'stereo', label: t('Stereo channel') }
                      ]}
                    />
                  </Field>
                </div>

                <div className="my-3 h-px bg-line/50" />

                <SwitchRow
                  label={t('Normalize')}
                  description={t('Loudness normalized to -16 LUFS.')}
                  checked={options.normalize}
                  onCheckedChange={(checked) => patchOptions({ normalize: checked })}
                />
                <div className="mt-1.5">
                  <SliderField
                    label={t('Gain')}
                    value={options.gainDb}
                    min={-24}
                    max={24}
                    onChange={(value) => patchOptions({ gainDb: value })}
                    formatValue={(value) => `${value > 0 ? '+' : ''}${value} dB`}
                  />
                </div>

                <div className="my-3 h-px bg-line/50" />

                <div className="grid gap-3.5 md:grid-cols-2">
                  <Field label={t('File naming')} hint={`${t('Naming preview')}: ${previewName}`}>
                    <Input
                      value={options.pattern}
                      onChange={(event) => patchOptions({ pattern: event.target.value })}
                      placeholder="{name}"
                      className="font-mono text-[10.5px]"
                    />
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {['name', 'format', 'date', 'time', 'index'].map((token) => (
                        <button
                          key={token}
                          type="button"
                          onClick={() =>
                            patchOptions({
                              pattern: options.pattern
                                ? `${options.pattern}{${token}}`
                                : `{${token}}`
                            })
                          }
                          className="rounded border border-line/60 bg-sunken/50 px-1.5 py-0.5 font-mono text-[8px] text-faint transition-colors hover:border-line hover:text-ink"
                        >
                          {`{${token}}`}
                        </button>
                      ))}
                    </div>
                  </Field>
                  <Field label={t('Output folder')}>
                    <div className="flex items-center gap-1.5 rounded-lg border border-line/70 bg-sunken/45 p-1 pl-2.5">
                      <FolderOpen className="h-3 w-3 shrink-0 text-faint" />
                      <span
                        className="min-w-0 flex-1 truncate text-[10px] text-muted"
                        title={outputDirLabel}
                      >
                        {outputDirLabel}
                      </span>
                      <button
                        type="button"
                        onClick={() => void chooseFolder()}
                        className="shrink-0 rounded-md border border-line/70 bg-raised px-2 py-1 text-[9px] font-medium text-muted transition-colors hover:text-ink"
                      >
                        {t('Choose folder')}
                      </button>
                      {options.outputDir ? (
                        <button
                          type="button"
                          onClick={() => patchOptions({ outputDir: null })}
                          className="shrink-0 rounded-md px-1.5 py-1 text-[9px] text-faint transition-colors hover:text-ink"
                        >
                          {t('Use default')}
                        </button>
                      ) : null}
                    </div>
                    <div className="mt-2">
                      <SwitchRow
                        label={t('Strip metadata')}
                        checked={options.stripMetadata}
                        onCheckedChange={(checked) => patchOptions({ stripMetadata: checked })}
                      />
                    </div>
                  </Field>
                </div>

                <Button
                  variant="primary"
                  className="mt-4 w-full"
                  icon={<ArrowRight className="h-3.5 w-3.5" />}
                  onClick={() => void startConversion()}
                  disabled={starting}
                  loading={starting}
                >
                  {t('Convert')} · {entries.length} {t('Files')}
                </Button>
                <div className="mt-2 flex items-center justify-center gap-1 text-[9px] text-faint">
                  <ListChecks className="h-2.5 w-2.5" />
                  {t('Queue will process files in the background.')}
                </div>
              </Panel>
            </div>
          ) : null}
        </div>
      </div>

      {dragging ? (
        <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center bg-canvas/65 backdrop-blur-sm">
          <div className="flex items-center gap-2 rounded-2xl border border-audioaccent/30 bg-audioaccent/10 px-5 py-3 text-[13px] font-medium text-audioaccent shadow-glow">
            <AudioWaveform className="h-4 w-4" />
            {t('Drop audio')}
          </div>
        </div>
      ) : null}
    </div>
  )
}
