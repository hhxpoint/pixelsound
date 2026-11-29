import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent
} from 'react'
import { toast } from 'sonner'
import {
  Check,
  Crop,
  Download,
  Eye,
  FlipHorizontal2,
  FlipVertical2,
  FolderOpen,
  Image as ImageIcon,
  ImagePlus,
  Layers3,
  Loader2,
  Minus,
  Plus,
  Redo2,
  RefreshCcw,
  RotateCcw,
  RotateCw,
  SlidersHorizontal,
  Sparkles,
  Type,
  Undo2
} from 'lucide-react'
import type {
  CropRect,
  FilterThumb,
  ImageAdjustments,
  ImageEffect,
  ImageFileMeta,
  ImagePreview,
  ImageRecipe,
  WatermarkPosition
} from '@shared/types'
import {
  DEFAULT_IMAGE_RECIPE,
  IMAGE_FILTERS,
  IMAGE_FORMATS
} from '@shared/constants'
import {
  flipCropHorizontal,
  flipCropVertical,
  rotateCrop
} from '@shared/geometry'
import {
  expandPattern,
  extensionFor,
  stemOf
} from '@shared/naming'
import { useAppStore, useJobsStore } from '../stores'
import { useT } from '../lib/i18n'
import {
  formatBytes,
  shortPath,
  stripIpcError
} from '../lib/format'
import { cn } from '../lib/cn'
import {
  Badge,
  Button,
  Field,
  IconButton,
  Input,
  PageHeader,
  Panel,
  ProgressBar,
  SectionLabel,
  SegmentedControl,
  Select,
  SliderField,
  Spinner,
  SwitchRow,
  Tabs,
  Textarea
} from '../components/primitives'
import { droppedFilePaths, hasFileDrag } from '../lib/files'
import CropModal from './CropModal'

type InspectorTab = 'adjust' | 'filters' | 'watermark' | 'export'

const ZERO_ADJUST: ImageAdjustments = {
  brightness: 0,
  contrast: 0,
  saturation: 0,
  temperature: 0,
  sharpen: 0
}

const WATERMARK_POSITIONS: WatermarkPosition[] = [
  'top-left',
  'top-center',
  'top-right',
  'middle-left',
  'center',
  'middle-right',
  'bottom-left',
  'bottom-center',
  'bottom-right'
]

const POSITION_LABELS: Record<WatermarkPosition, string> = {
  'top-left': 'Top left',
  'top-center': 'Top center',
  'top-right': 'Top right',
  'middle-left': 'Middle left',
  center: 'Center',
  'middle-right': 'Middle right',
  'bottom-left': 'Bottom left',
  'bottom-center': 'Bottom center',
  'bottom-right': 'Bottom right'
}

const FILTER_LABELS: Record<string, string> = {
  original: 'Original',
  vivid: 'Vivid',
  cinema: 'Cinema',
  warm: 'Warm',
  cool: 'Cool',
  film: 'Film',
  noir: 'Noir',
  sepia: 'Sepia'
}

function freshRecipe(): ImageRecipe {
  return structuredClone(DEFAULT_IMAGE_RECIPE)
}

function presetMatches(recipe: ImageRecipe, preset: (typeof IMAGE_FILTERS)[number]): boolean {
  if (recipe.effect !== preset.effect) return false
  return (Object.keys(preset.adjust) as (keyof ImageAdjustments)[]).every(
    (key) => recipe.adjust[key] === preset.adjust[key]
  )
}

function outputDimensions(
  file: ImageFileMeta | null,
  recipe: ImageRecipe
): { width: number; height: number } {
  if (!file) return { width: 0, height: 0 }
  let width = file.width
  let height = file.height
  if (recipe.rotate === 90 || recipe.rotate === 270) {
    ;[width, height] = [height, width]
  }
  if (recipe.crop) {
    width = width * recipe.crop.w
    height = height * recipe.crop.h
  }
  let scale = 1
  if (recipe.output.resizeMode === 'longEdge') {
    scale = Math.min(1, recipe.output.resizeValue / Math.max(width, height))
  } else if (recipe.output.resizeMode === 'percent') {
    scale = Math.min(4, Math.max(0.01, recipe.output.resizeValue / 100))
  }
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale))
  }
}

export default function ImageStudio(): JSX.Element {
  const t = useT()
  const active = useAppStore((state) => state.view === 'studio')
  const settings = useAppStore((state) => state.settings)
  const jobs = useJobsStore((state) => state.jobs)
  const retryJob = useJobsStore((state) => state.retry)

  const [file, setFile] = useState<ImageFileMeta | null>(null)
  const [fileLoading, setFileLoading] = useState(false)
  const [recipe, setRecipe] = useState<ImageRecipe>(() => freshRecipe())
  const [preview, setPreview] = useState<ImagePreview | null>(null)
  const [beforePreview, setBeforePreview] = useState<ImagePreview | null>(null)
  const [previewLoading, setPreviewLoading] = useState(false)
  const [showBefore, setShowBefore] = useState(false)
  const [tab, setTab] = useState<InspectorTab>('adjust')
  const [cropOpen, setCropOpen] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [zoom, setZoom] = useState<'fit' | number>('fit')
  const [filterThumbs, setFilterThumbs] = useState<FilterThumb[]>([])
  const [filterLoading, setFilterLoading] = useState(false)
  const [exportPattern, setExportPattern] = useState('{name}')
  const [exportDir, setExportDir] = useState<string | null>(null)
  const [exportJobId, setExportJobId] = useState<string | null>(null)
  const [canvasSize, setCanvasSize] = useState({ width: 0, height: 0 })
  const [historyTick, setHistoryTick] = useState(0)

  const past = useRef<ImageRecipe[]>([])
  const future = useRef<ImageRecipe[]>([])
  const lastPush = useRef(0)
  const previewRequest = useRef(0)
  const canvasRef = useRef<HTMLDivElement>(null)
  const lastNotifiedJob = useRef<string | null>(null)

  const exportJob = jobs.find((job) => job.id === exportJobId) ?? null
  const exportBusy = exportJob?.status === 'queued' || exportJob?.status === 'running'

  const updateRecipe = useCallback(
    (updater: (previous: ImageRecipe) => ImageRecipe, options?: { coalesce?: boolean }) => {
      setRecipe((previous) => {
        const now = Date.now()
        if (!options?.coalesce || now - lastPush.current > 700) {
          past.current.push(previous)
          if (past.current.length > 80) past.current.shift()
          future.current = []
        }
        lastPush.current = now
        return updater(previous)
      })
      setHistoryTick((tick) => tick + 1)
    },
    []
  )

  const undo = useCallback(() => {
    const previous = past.current.pop()
    if (!previous) return
    future.current.push(recipe)
    lastPush.current = 0
    setRecipe(previous)
    setHistoryTick((tick) => tick + 1)
  }, [recipe])

  const redo = useCallback(() => {
    const next = future.current.pop()
    if (!next) return
    past.current.push(recipe)
    lastPush.current = 0
    setRecipe(next)
    setHistoryTick((tick) => tick + 1)
  }, [recipe])

  const loadFile = useCallback(
    async (filePath: string) => {
      setFileLoading(true)
      try {
        const metas = await window.pixelsound.media.probeImages([filePath])
        if (!metas.length) throw new Error(t('This image could not be read'))
        past.current = []
        future.current = []
        lastPush.current = 0
        setHistoryTick((tick) => tick + 1)
        setFile(metas[0])
        setRecipe(freshRecipe())
        setPreview(null)
        setBeforePreview(null)
        setShowBefore(false)
        setTab('adjust')
        setCropOpen(false)
        setZoom('fit')
        setFilterThumbs([])
        setExportPattern('{name}')
        setExportDir(null)
        setExportJobId(null)
        lastNotifiedJob.current = null
      } catch (error) {
        toast.error(t('Could not open image'), { description: stripIpcError(error) })
      } finally {
        setFileLoading(false)
      }
    },
    [t]
  )

  const pickImage = useCallback(async () => {
    try {
      const paths = await window.pixelsound.dialog.openImages()
      if (!paths.length) return
      if (paths.length > 1) {
        toast.info(
          t('Additional images were ignored. Use Batch Convert for multiple files.'),
          { description: t('{count} images selected', { count: paths.length }) }
        )
      }
      await loadFile(paths[0])
    } catch (error) {
      toast.error(t('Could not open image'), { description: stripIpcError(error) })
    }
  }, [loadFile, t])

  useEffect(() => {
    const handler = () => void pickImage()
    window.addEventListener('ps:open-image', handler)
    return () => window.removeEventListener('ps:open-image', handler)
  }, [pickImage])

  useEffect(() => {
    if (!file) {
      setPreview(null)
      return
    }
    const requestId = ++previewRequest.current
    setPreviewLoading(true)
    const timer = setTimeout(() => {
      window.pixelsound.media
        .renderPreview({ sourcePath: file.path, recipe, maxSize: 1600 })
        .then((result) => {
          if (requestId !== previewRequest.current) return
          setPreview(result)
          setPreviewLoading(false)
        })
        .catch((error) => {
          if (requestId !== previewRequest.current) return
          setPreviewLoading(false)
          toast.error(t('Could not render preview'), { description: stripIpcError(error) })
        })
    }, 130)
    return () => {
      clearTimeout(timer)
      if (requestId === previewRequest.current) previewRequest.current += 1
    }
  }, [file, recipe, t])

  useEffect(() => {
    if (!file) {
      setBeforePreview(null)
      return
    }
    let cancelled = false
    const neutral: ImageRecipe = {
      ...recipe,
      adjust: { ...ZERO_ADJUST },
      effect: 'none',
      watermark: { ...recipe.watermark, enabled: false }
    }
    window.pixelsound.media
      .renderPreview({
        sourcePath: file.path,
        recipe: neutral,
        maxSize: 1400,
        includeCrop: true,
        watermark: false
      })
      .then((result) => {
        if (!cancelled) setBeforePreview(result)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
    // Only framing affects the comparison renderer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file, recipe.rotate, recipe.flipH, recipe.flipV, recipe.crop])

  useEffect(() => {
    if (!file || tab !== 'filters' || filterThumbs.length > 0) return
    let cancelled = false
    setFilterLoading(true)
    window.pixelsound.media
      .filterThumbs(file.path)
      .then((thumbs) => {
        if (!cancelled) setFilterThumbs(thumbs)
      })
      .catch((error) => {
        if (!cancelled) toast.error(t('Could not render preview'), { description: stripIpcError(error) })
      })
      .finally(() => {
        if (!cancelled) setFilterLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [file, tab, filterThumbs.length, t])

  useEffect(() => {
    if (!file) return
    const node = canvasRef.current
    if (!node) return
    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect
      if (rect) setCanvasSize({ width: rect.width, height: rect.height })
    })
    observer.observe(node)
    return () => observer.disconnect()
  }, [file])

  useEffect(() => {
    if (!active || !file) return
    const handler = (event: KeyboardEvent) => {
      const mod = event.ctrlKey || event.metaKey
      if (!mod) return
      if (event.key.toLowerCase() === 'z') {
        event.preventDefault()
        if (event.shiftKey) redo()
        else undo()
      } else if (event.key.toLowerCase() === 'y') {
        event.preventDefault()
        redo()
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [active, file, undo, redo])

  useEffect(() => {
    if (!exportJob || !exportJobId) return
    if (exportJob.status === 'completed' && lastNotifiedJob.current !== exportJob.id) {
      lastNotifiedJob.current = exportJob.id
      toast.success(t('Export complete'), {
        description: exportJob.outputPath ? shortPath(exportJob.outputPath) : undefined,
        action: exportJob.outputPath
          ? {
              label: t('Reveal'),
              onClick: () => void window.pixelsound.system.showItemInFolder(exportJob.outputPath!)
            }
          : undefined
      })
    }
    if (
      (exportJob.status === 'failed' || exportJob.status === 'canceled') &&
      lastNotifiedJob.current !== exportJob.id
    ) {
      lastNotifiedJob.current = exportJob.id
      toast.error(t('Export failed'), { description: exportJob.error ?? undefined })
    }
  }, [exportJob, exportJobId, t])

  const rotate = (clockwise: boolean) => {
    updateRecipe((previous) => {
      const delta = clockwise ? 90 : 270
      return {
        ...previous,
        rotate: ((previous.rotate + delta) % 360) as ImageRecipe['rotate'],
        crop: previous.crop ? rotateCrop(previous.crop, delta) : null
      }
    })
  }

  const flipHorizontal = () =>
    updateRecipe((previous) => ({
      ...previous,
      flipH: !previous.flipH,
      crop: previous.crop ? flipCropHorizontal(previous.crop) : null
    }))

  const flipVertical = () =>
    updateRecipe((previous) => ({
      ...previous,
      flipV: !previous.flipV,
      crop: previous.crop ? flipCropVertical(previous.crop) : null
    }))

  const resetEdits = () =>
    updateRecipe((previous) => ({
      ...freshRecipe(),
      output: previous.output,
      watermark: { ...previous.watermark, enabled: false }
    }))

  const setAdjust = (key: keyof ImageAdjustments, value: number) =>
    updateRecipe(
      (previous) => ({
        ...previous,
        adjust: { ...previous.adjust, [key]: value }
      }),
      { coalesce: true }
    )

  const applyFilter = (preset: (typeof IMAGE_FILTERS)[number]) =>
    updateRecipe((previous) => ({
      ...previous,
      adjust: { ...preset.adjust },
      effect: preset.effect
    }))

  const selectedFilterId = useMemo(() => {
    const match = IMAGE_FILTERS.find((preset) => presetMatches(recipe, preset))
    return match?.id ?? 'custom'
  }, [recipe])

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setDragging(false)
    const paths = droppedFilePaths(event, 'image')
    if (!paths.length) {
      toast.error(t('No supported images were found in the drop.'))
      return
    }
    if (paths.length > 1) {
      toast.info(t('Additional images were ignored. Use Batch Convert for multiple files.'))
    }
    void loadFile(paths[0])
  }

  const handleExport = async () => {
    if (!file) return
    if (!exportPattern.trim()) {
      toast.error(t('Name pattern cannot be empty.'))
      return
    }
    if (recipe.watermark.enabled && !recipe.watermark.text.trim()) {
      toast.error(t('Set a watermark text first.'))
      return
    }
    try {
      const id = await window.pixelsound.jobs.enqueueImage({
        sourcePath: file.path,
        recipe,
        outputDir: exportDir,
        pattern: exportPattern
      })
      lastNotifiedJob.current = null
      setExportJobId(id)
    } catch (error) {
      toast.error(t('Export failed'), { description: stripIpcError(error) })
    }
  }

  const chooseOutputDir = async () => {
    const directory = await window.pixelsound.dialog.openFolder(t('Output folder'))
    if (directory) setExportDir(directory)
    else if (directory === null) {
      /* user canceled */
    }
  }

  const appliedPreview = showBefore ? beforePreview : preview
  const fitScale = appliedPreview
    ? Math.max(
        0.04,
        Math.min(
          (canvasSize.width - 72) / appliedPreview.width,
          (canvasSize.height - 72) / appliedPreview.height,
          1
        )
      )
    : 1
  const displayWidth = appliedPreview
    ? zoom === 'fit'
      ? Math.round(appliedPreview.width * fitScale)
      : Math.round((appliedPreview.width * zoom) / 100)
    : 0
  const fitPercent = Math.round(fitScale * 100)
  const changeZoom = (direction: -1 | 1) => {
    const base = zoom === 'fit' ? fitPercent : zoom
    setZoom(Math.min(400, Math.max(25, Math.round((base + direction * 25) / 25) * 25)))
  }

  const exportDims = outputDimensions(file, recipe)
  const ext = extensionFor(recipe.output.format)
  const previewName = file
    ? `${expandPattern(exportPattern || '{name}', {
        name: stemOf(file.name),
        format: ext
      })}.${ext}`
    : ''
  const defaultOutputLabel =
    settings?.outputMode === 'custom' && settings.customOutputDir
      ? shortPath(settings.customOutputDir)
      : t('Next to source')
  const folderLabel = exportDir ? shortPath(exportDir) : defaultOutputLabel
  const watermarkModeOptions: { value: ImageEffect; label: string }[] = [
    { value: 'none', label: t('None') },
    { value: 'mono', label: t('Mono') },
    { value: 'sepia', label: t('Sepia') }
  ]
  const tabs = [
    {
      value: 'adjust' as const,
      label: t('Adjust'),
      icon: <SlidersHorizontal className="h-3 w-3" />
    },
    { value: 'filters' as const, label: t('Filters'), icon: <Sparkles className="h-3 w-3" /> },
    { value: 'watermark' as const, label: t('Watermark'), icon: <Type className="h-3 w-3" /> },
    { value: 'export' as const, label: t('Export'), icon: <Download className="h-3 w-3" /> }
  ]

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

  if (!file) {
    return (
      <div className="page-scroll" {...dragHandlers}>
        <div className="page-inner">
          <PageHeader
            eyebrow={t('Workspace')}
            title={t('Image Studio')}
            description={t('Non-destructive edits, film-grade color, watermarking and export.')}
            actions={
              <Button
                variant="primary"
                size="sm"
                icon={<ImagePlus className="h-3.5 w-3.5" />}
                onClick={() => void pickImage()}
                loading={fileLoading}
              >
                {t('Open image')}
              </Button>
            }
          />
          <div
            className={cn(
              'relative overflow-hidden rounded-3xl border bg-surface/60 transition-all duration-200',
              dragging
                ? 'border-accent/70 bg-accent/[0.04] shadow-glow'
                : 'border-line/70 shadow-card'
            )}
          >
            <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(700px_400px_at_50%_-10%,rgb(var(--c-image)/0.11),transparent_60%),radial-gradient(500px_300px_at_90%_100%,rgb(var(--c-accent)/0.09),transparent_60%)]" />
            <div
              className="pointer-events-none absolute inset-0 opacity-20 dot-grid"
              style={{ maskImage: 'radial-gradient(circle at center, black, transparent 72%)' }}
            />
            <div className="relative flex min-h-[510px] flex-col items-center justify-center px-8 py-16 text-center">
              <div className="relative mb-6">
                <div className="absolute inset-0 scale-[2.4] rounded-full bg-accent/15 blur-3xl" />
                <div className="checker relative flex h-24 w-24 items-center justify-center rounded-3xl border border-line/80 shadow-[0_20px_60px_-20px_rgba(0,0,0,0.8)]">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-line/70 bg-surface/90 shadow-card backdrop-blur">
                    <ImageIcon className="h-5 w-5 text-imageaccent" strokeWidth={1.6} />
                  </div>
                  <span className="absolute -right-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full border border-line bg-raised text-[9px] font-semibold text-accent">
                    +
                  </span>
                </div>
              </div>
              <h2 className="title-display text-[26px] font-semibold tracking-[-0.035em] text-ink">
                {t('Drop one image to begin')}
              </h2>
              <p className="mt-2 max-w-md text-[11.5px] leading-relaxed text-muted">
                {t('JPEG, PNG, WebP, AVIF, TIFF and more.')}
                <br />
                {t('Every operation is non-destructive. Your originals stay safe.')}
              </p>
              <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
                <Button
                  variant="primary"
                  icon={<ImagePlus className="h-3.5 w-3.5" />}
                  onClick={() => void pickImage()}
                  loading={fileLoading}
                >
                  {t('Open image')}
                </Button>
                <Button
                  variant="secondary"
                  icon={<Layers3 className="h-3.5 w-3.5" />}
                  onClick={() => useAppStore.getState().setView('batch')}
                >
                  {t('Batch Convert')}
                </Button>
              </div>
              <div className="mt-8 flex flex-wrap items-center justify-center gap-2">
                {['JPEG', 'PNG', 'WEBP', 'AVIF', 'TIFF', 'GIF'].map((format) => (
                  <span
                    key={format}
                    className="rounded-md border border-line/60 bg-sunken/50 px-2 py-1 font-mono text-[8.5px] tracking-wide text-faint"
                  >
                    {format}
                  </span>
                ))}
              </div>
              <div className="mt-8 grid w-full max-w-2xl grid-cols-3 gap-2 border-t border-line/40 pt-5 text-left">
                {[
                  ['Non-destructive', 'Edits are a recipe; your file is untouched.'],
                  ['Precision color', 'Brightness, contrast, warmth, saturation, sharpen.'],
                  ['Full resolution', 'Export from the original, not the preview.']
                ].map(([title, description]) => (
                  <div key={title} className="px-2">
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
              <div className="pointer-events-none absolute inset-3 flex items-center justify-center rounded-2xl border-2 border-dashed border-accent/60 bg-canvas/55 backdrop-blur-sm">
                <div className="flex items-center gap-2 rounded-xl border border-accent/30 bg-accent/10 px-4 py-2 text-[12px] font-medium text-accent">
                  <ImagePlus className="h-4 w-4" />
                  {t('Drop to open')}
                </div>
              </div>
            ) : null}
          </div>
          <div className="mt-3 flex items-center justify-center gap-1.5 text-[9.5px] text-faint">
            <Sparkles className="h-2.5 w-2.5 text-accent/70" />
            {t('A new project begins with a file.')}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden" {...dragHandlers}>
      <div className="flex h-[54px] shrink-0 items-center gap-3 border-b border-line/50 px-4">
        <div className="relative h-8 w-8 shrink-0 overflow-hidden rounded-lg border border-line/70 bg-sunken">
          {file.thumb ? (
            <img src={file.thumb} alt="" className="h-full w-full object-cover" />
          ) : (
            <ImageIcon className="m-auto mt-2 h-3.5 w-3.5 text-faint" />
          )}
        </div>
        <div className="min-w-0">
          <div className="max-w-[300px] truncate text-[11.5px] font-semibold text-ink">{file.name}</div>
          <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[8.5px] text-faint">
            <span className="uppercase">{file.ext}</span>
            <span className="h-2 w-px bg-line" />
            <span>
              {file.width} × {file.height}
            </span>
            <span className="h-2 w-px bg-line" />
            <span>{formatBytes(file.size)}</span>
          </div>
        </div>
        <div className="ml-2 hidden items-center gap-1.5 xl:flex">
          <Badge tone="image">{t('Retouch')}</Badge>
          <Badge>{t('Local')}</Badge>
        </div>
        <div className="ml-auto flex items-center gap-1">
          <IconButton
            label={`${t('Undo')} · Ctrl Z`}
            size="sm"
            disabled={past.current.length === 0}
            onClick={undo}
          >
            <Undo2 className="h-3.5 w-3.5" />
          </IconButton>
          <IconButton
            label={`${t('Redo')} · Ctrl Y`}
            size="sm"
            disabled={future.current.length === 0}
            onClick={redo}
          >
            <Redo2 className="h-3.5 w-3.5" />
          </IconButton>
          <span className="mx-1 h-4 w-px bg-line/70" />
          <Button
            variant="ghost"
            size="xs"
            icon={<RefreshCcw className="h-3 w-3" />}
            onClick={resetEdits}
            className="hidden sm:inline-flex"
          >
            {t('Reset')}
          </Button>
          <Button
            variant="primary"
            size="sm"
            icon={<Download className="h-3.5 w-3.5" />}
            onClick={() => setTab('export')}
          >
            {t('Export')}
          </Button>
        </div>
      </div>

      <div className="flex min-h-0 flex-1">
        <section className="flex min-w-0 flex-1 flex-col">
          <div className="flex h-11 shrink-0 items-center gap-1 border-b border-line/50 px-4">
            <Button
              variant="soft"
              size="xs"
              icon={<Crop className="h-3 w-3" />}
              onClick={() => setCropOpen(true)}
            >
              {t('Crop')}
            </Button>
            <span className="mx-1.5 h-4 w-px bg-line/70" />
            <IconButton label={t('Rotate left')} size="sm" onClick={() => rotate(false)}>
              <RotateCcw className="h-3.5 w-3.5" />
            </IconButton>
            <IconButton label={t('Rotate right')} size="sm" onClick={() => rotate(true)}>
              <RotateCw className="h-3.5 w-3.5" />
            </IconButton>
            <IconButton label={t('Flip horizontal')} size="sm" onClick={flipHorizontal}>
              <FlipHorizontal2 className="h-3.5 w-3.5" />
            </IconButton>
            <IconButton label={t('Flip vertical')} size="sm" onClick={flipVertical}>
              <FlipVertical2 className="h-3.5 w-3.5" />
            </IconButton>
            <span className="mx-1.5 h-4 w-px bg-line/70" />
            <IconButton
              label={t('Compare')}
              size="sm"
              active={showBefore}
              onClick={() => setShowBefore((value) => !value)}
              disabled={!beforePreview}
            >
              <Eye className="h-3.5 w-3.5" />
            </IconButton>
            {showBefore ? <Badge tone="warn">{t('Before')}</Badge> : null}
            <div className="ml-auto flex items-center gap-0.5">
              <IconButton label={t('Zoom out')} size="sm" onClick={() => changeZoom(-1)}>
                <Minus className="h-3.5 w-3.5" />
              </IconButton>
              <button
                type="button"
                onClick={() => setZoom(zoom === 'fit' ? 100 : 'fit')}
                className="h-7 min-w-[52px] rounded-md px-1 font-mono text-[9.5px] text-muted transition-colors hover:bg-ink/[0.05] hover:text-ink"
              >
                {zoom === 'fit' ? t('Fit') : `${zoom}%`}
              </button>
              <IconButton label={t('Zoom in')} size="sm" onClick={() => changeZoom(1)}>
                <Plus className="h-3.5 w-3.5" />
              </IconButton>
            </div>
          </div>

          <div ref={canvasRef} className="checker relative min-h-0 flex-1 overflow-hidden">
            <div className="absolute inset-0 overflow-auto">
              <div className="flex min-h-full w-max min-w-full p-9">
                {appliedPreview ? (
                  <div className="relative m-auto">
                    <img
                      src={appliedPreview.dataUrl}
                      alt=""
                      draggable={false}
                      className="block h-auto max-w-none select-none rounded-[2px] shadow-[0_30px_90px_-30px_rgba(0,0,0,0.95)] ring-1 ring-white/10"
                      style={{ width: displayWidth || undefined }}
                    />
                    {showBefore ? (
                      <div className="absolute left-3 top-3 rounded-md border border-white/10 bg-black/55 px-2 py-1 text-[9px] font-medium text-white/85 backdrop-blur">
                        {t('Before')}
                      </div>
                    ) : null}
                  </div>
                ) : (
                  <div className="m-auto flex flex-col items-center gap-3">
                    <Spinner className="h-5 w-5" />
                    <span className="text-[10px] text-faint">{t('Loading…')}</span>
                  </div>
                )}
              </div>
            </div>
            <div className="pointer-events-none absolute bottom-3 left-3 flex items-center gap-1.5">
              <span className="rounded-md border border-line/60 bg-canvas/75 px-1.5 py-1 font-mono text-[8.5px] text-muted backdrop-blur">
                {preview ? `${preview.width} × ${preview.height}` : '—'}
              </span>
              <span className="rounded-md border border-line/60 bg-canvas/75 px-1.5 py-1 text-[8.5px] text-faint backdrop-blur">
                {t('Original file is never modified')}
              </span>
            </div>
            {previewLoading ? (
              <div
                data-testid="preview-rendering"
                className="pointer-events-none absolute right-3 top-3 flex items-center gap-1.5 rounded-md border border-line/60 bg-canvas/80 px-2 py-1.5 text-[9px] text-muted shadow-card backdrop-blur"
              >
                <Loader2 className="h-3 w-3 animate-spin text-accent" />
                {t('Processing')}
              </div>
            ) : null}
            {dragging ? (
              <div className="pointer-events-none absolute inset-3 z-20 flex items-center justify-center rounded-2xl border-2 border-dashed border-accent/60 bg-canvas/60 backdrop-blur-sm">
                <div className="flex items-center gap-2 rounded-xl border border-accent/30 bg-accent/10 px-4 py-2 text-[12px] font-medium text-accent">
                  <ImagePlus className="h-4 w-4" />
                  {t('Drop to open')}
                </div>
              </div>
            ) : null}
          </div>
        </section>

        <aside className="flex w-[344px] shrink-0 flex-col border-l border-line/50 bg-surface/45">
          <Tabs value={tab} onChange={setTab} tabs={tabs} className="px-2" />
          <div className="min-h-0 flex-1 overflow-y-auto p-4">
            {tab === 'adjust' ? (
              <div className="space-y-5">
                <div>
                  <SectionLabel
                    right={
                      <button
                        type="button"
                        onClick={() =>
                          updateRecipe((previous) => ({
                            ...previous,
                            adjust: { ...ZERO_ADJUST },
                            effect: 'none'
                          }))
                        }
                        className="text-[9.5px] font-medium text-faint transition-colors hover:text-ink"
                      >
                        {t('Reset')}
                      </button>
                    }
                  >
                    {t('Tone & color')}
                  </SectionLabel>
                  <div className="space-y-4 rounded-xl border border-line/60 bg-sunken/25 p-3.5">
                    <SliderField
                      label={t('Brightness')}
                      value={recipe.adjust.brightness}
                      min={-100}
                      max={100}
                      onChange={(value) => setAdjust('brightness', value)}
                      formatValue={(value) => `${value > 0 ? '+' : ''}${value}`}
                    />
                    <SliderField
                      label={t('Contrast')}
                      value={recipe.adjust.contrast}
                      min={-100}
                      max={100}
                      onChange={(value) => setAdjust('contrast', value)}
                      formatValue={(value) => `${value > 0 ? '+' : ''}${value}`}
                    />
                    <SliderField
                      label={t('Saturation')}
                      value={recipe.adjust.saturation}
                      min={-100}
                      max={100}
                      onChange={(value) => setAdjust('saturation', value)}
                      formatValue={(value) => `${value > 0 ? '+' : ''}${value}`}
                    />
                    <SliderField
                      label={t('Warmth')}
                      value={recipe.adjust.temperature}
                      min={-100}
                      max={100}
                      onChange={(value) => setAdjust('temperature', value)}
                      formatValue={(value) => `${value > 0 ? '+' : ''}${value}`}
                    />
                    <SliderField
                      label={t('Sharpen')}
                      value={recipe.adjust.sharpen}
                      min={0}
                      max={100}
                      onChange={(value) => setAdjust('sharpen', value)}
                      formatValue={(value) => `${value}`}
                    />
                  </div>
                </div>
                <div>
                  <SectionLabel>{t('Effect')}</SectionLabel>
                  <SegmentedControl
                    fullWidth
                    value={recipe.effect}
                    onChange={(value) => updateRecipe((previous) => ({ ...previous, effect: value }))}
                    options={watermarkModeOptions}
                  />
                </div>
                <div className="rounded-xl border border-line/60 bg-raised/45 p-3">
                  <div className="flex items-center gap-2 text-[10px] font-medium text-muted">
                    <Sparkles className="h-3 w-3 text-accent" />
                    {t('Film-grade color')}
                  </div>
                  <p className="mt-1.5 text-[9.5px] leading-relaxed text-faint">
                    {t('Color adjustments are applied to the original resolution on export.')}
                  </p>
                </div>
              </div>
            ) : null}

            {tab === 'filters' ? (
              <div>
                <SectionLabel right={<span className="text-[9px] text-faint">{t('Presets')}</span>}>
                  {t('Filter previews')}
                </SectionLabel>
                <div className="grid grid-cols-2 gap-2">
                  {IMAGE_FILTERS.map((preset, index) => {
                    const thumb = filterThumbs.find((item) => item.id === preset.id)
                    const selected = selectedFilterId === preset.id
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => applyFilter(preset)}
                        className={cn(
                          'group overflow-hidden rounded-xl border text-left transition-all',
                          selected
                            ? 'border-accent/65 bg-accent/[0.07] shadow-[0_0_0_1px_rgb(var(--c-accent)/0.25)]'
                            : 'border-line/70 bg-raised/40 hover:border-line hover:bg-raised'
                        )}
                      >
                        <div className="relative h-[68px] w-full overflow-hidden bg-sunken">
                          {thumb ? (
                            <img src={thumb.dataUrl} alt="" className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" />
                          ) : filterLoading ? (
                            <div className="shimmer h-full w-full" />
                          ) : (
                            <div className="h-full w-full bg-[linear-gradient(135deg,rgb(var(--c-line)/0.4),transparent)]" />
                          )}
                          {selected ? (
                            <span className="absolute right-1.5 top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-accent text-white shadow">
                              <Check className="h-2.5 w-2.5" strokeWidth={3} />
                            </span>
                          ) : null}
                          <span className="absolute left-1.5 top-1.5 rounded bg-black/35 px-1 py-0.5 font-mono text-[7px] text-white/60 backdrop-blur-sm">
                            {String(index + 1).padStart(2, '0')}
                          </span>
                        </div>
                        <div className="flex items-center justify-between px-2 py-1.5">
                          <span className={cn('text-[10px] font-medium', selected ? 'text-ink' : 'text-muted')}>
                            {t(FILTER_LABELS[preset.id] ?? preset.id)}
                          </span>
                        </div>
                      </button>
                    )
                  })}
                </div>
                <p className="mt-3 text-[9px] leading-relaxed text-faint">
                  {t('Filters are built from precise tonal recipes — no destructive pixels.')}
                </p>
              </div>
            ) : null}

            {tab === 'watermark' ? (
              <div className="space-y-4">
                <SwitchRow
                  label={t('Enable watermark')}
                  description={t('Rendered live on the canvas at full resolution on export.')}
                  checked={recipe.watermark.enabled}
                  onCheckedChange={(checked) =>
                    updateRecipe((previous) => ({
                      ...previous,
                      watermark: { ...previous.watermark, enabled: checked }
                    }))
                  }
                />
                <Field label={t('Watermark text')}>
                  <Textarea
                    value={recipe.watermark.text}
                    onChange={(event) =>
                      updateRecipe(
                        (previous) => ({
                          ...previous,
                          watermark: { ...previous.watermark, text: event.target.value }
                        }),
                        { coalesce: true }
                      )
                    }
                    placeholder="© Your name"
                    maxLength={160}
                  />
                </Field>
                <Field label={t('Position')}>
                  <div className="grid w-[150px] grid-cols-3 gap-1.5">
                    {WATERMARK_POSITIONS.map((position) => {
                      const selected = recipe.watermark.position === position
                      return (
                        <button
                          key={position}
                          type="button"
                          title={t(POSITION_LABELS[position])}
                          aria-label={t(POSITION_LABELS[position])}
                          onClick={() =>
                            updateRecipe((previous) => ({
                              ...previous,
                              watermark: { ...previous.watermark, position }
                            }))
                          }
                          className={cn(
                            'flex h-8 items-center justify-center rounded-md border transition-all',
                            selected
                              ? 'border-accent/70 bg-accent/12'
                              : 'border-line/70 bg-sunken/50 hover:border-line'
                          )}
                        >
                          <span
                            className={cn(
                              'h-1 w-3.5 rounded-full',
                              selected ? 'bg-accent' : 'bg-faint/40'
                            )}
                          />
                        </button>
                      )
                    })}
                  </div>
                </Field>
                <div className="grid grid-cols-2 gap-3">
                  <SliderField
                    label={t('Font size')}
                    value={recipe.watermark.size}
                    min={1.5}
                    max={14}
                    step={0.1}
                    onChange={(value) =>
                      updateRecipe(
                        (previous) => ({
                          ...previous,
                          watermark: { ...previous.watermark, size: value }
                        }),
                        { coalesce: true }
                      )
                    }
                    formatValue={(value) => `${value.toFixed(1)}%`}
                  />
                  <SliderField
                    label={t('Opacity')}
                    value={recipe.watermark.opacity}
                    min={5}
                    max={100}
                    onChange={(value) =>
                      updateRecipe(
                        (previous) => ({
                          ...previous,
                          watermark: { ...previous.watermark, opacity: value }
                        }),
                        { coalesce: true }
                      )
                    }
                    formatValue={(value) => `${value}%`}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <SliderField
                    label={t('Margin')}
                    value={recipe.watermark.margin}
                    min={0}
                    max={10}
                    step={0.1}
                    onChange={(value) =>
                      updateRecipe(
                        (previous) => ({
                          ...previous,
                          watermark: { ...previous.watermark, margin: value }
                        }),
                        { coalesce: true }
                      )
                    }
                    formatValue={(value) => `${value.toFixed(1)}%`}
                  />
                  <Field label={t('Color')}>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={recipe.watermark.color}
                        onChange={(event) =>
                          updateRecipe((previous) => ({
                            ...previous,
                            watermark: { ...previous.watermark, color: event.target.value }
                          }))
                        }
                        className="h-9 w-9 shrink-0 cursor-pointer rounded-lg border border-line/80 bg-sunken p-1"
                      />
                      <Input
                        value={recipe.watermark.color}
                        readOnly
                        aria-label={t('Color')}
                        className="font-mono text-[10.5px]"
                      />
                    </div>
                  </Field>
                </div>
                <Field label={t('Style')}>
                  <SegmentedControl
                    fullWidth
                    value={recipe.watermark.style}
                    onChange={(value) =>
                      updateRecipe((previous) => ({
                        ...previous,
                        watermark: { ...previous.watermark, style: value }
                      }))
                    }
                    options={[
                      { value: 'plain', label: t('Plain') },
                      { value: 'badge', label: t('Badge') }
                    ]}
                  />
                </Field>
                <p className="text-[9px] leading-relaxed text-faint">
                  {t('Watermark preview is rendered live on the canvas.')}
                </p>
              </div>
            ) : null}

            {tab === 'export' ? (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <Field label={t('Format')}>
                    <Select
                      value={recipe.output.format}
                      onValueChange={(value) =>
                        updateRecipe((previous) => ({
                          ...previous,
                          output: {
                            ...previous.output,
                            format: value as ImageRecipe['output']['format']
                          }
                        }))
                      }
                      options={IMAGE_FORMATS.map((format) => ({
                        value: format.id,
                        label: format.label
                      }))}
                    />
                  </Field>
                  <Field label={t('Estimated output')}>
                    <div className="flex h-9 items-center rounded-lg border border-line/60 bg-sunken/40 px-3 font-mono text-[10px] text-muted">
                      {exportDims.width} × {exportDims.height}
                    </div>
                  </Field>
                </div>

                {recipe.output.format !== 'png' ? (
                  <SliderField
                    label={t('Quality')}
                    value={recipe.output.quality}
                    min={40}
                    max={100}
                    onChange={(value) =>
                      updateRecipe(
                        (previous) => ({
                          ...previous,
                          output: { ...previous.output, quality: value }
                        }),
                        { coalesce: true }
                      )
                    }
                    formatValue={(value) => `${value}`}
                  />
                ) : null}

                <Field label={t('Resize')}>
                  <SegmentedControl
                    fullWidth
                    value={recipe.output.resizeMode}
                    onChange={(value) =>
                      updateRecipe((previous) => ({
                        ...previous,
                        output: {
                          ...previous.output,
                          resizeMode: value,
                          resizeValue:
                            value === 'longEdge'
                              ? 2560
                              : value === 'percent'
                                ? 100
                                : previous.output.resizeValue
                        }
                      }))
                    }
                    options={[
                      { value: 'none', label: t('None') },
                      { value: 'longEdge', label: t('Long edge') },
                      { value: 'percent', label: t('Percent') }
                    ]}
                  />
                  {recipe.output.resizeMode !== 'none' ? (
                    <div className="mt-2">
                      {recipe.output.resizeMode === 'longEdge' ? (
                        <div className="relative">
                          <Input
                            type="number"
                            min={64}
                            max={20000}
                            value={recipe.output.resizeValue}
                            onChange={(event) =>
                              updateRecipe((previous) => ({
                                ...previous,
                                output: {
                                  ...previous.output,
                                  resizeValue: Math.max(1, Number(event.target.value) || 1)
                                }
                              }))
                            }
                            className="pr-10"
                          />
                          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 font-mono text-[9px] text-faint">
                            px
                          </span>
                        </div>
                      ) : (
                        <SliderField
                          label={t('Percent')}
                          value={recipe.output.resizeValue}
                          min={10}
                          max={300}
                          onChange={(value) =>
                            updateRecipe(
                              (previous) => ({
                                ...previous,
                                output: { ...previous.output, resizeValue: value }
                              }),
                              { coalesce: true }
                            )
                          }
                          formatValue={(value) => `${value}%`}
                        />
                      )}
                    </div>
                  ) : null}
                </Field>

                <SwitchRow
                  label={t('Strip metadata')}
                  description={t('Removes EXIF, GPS and camera information.')}
                  checked={recipe.output.stripMetadata}
                  onCheckedChange={(checked) =>
                    updateRecipe((previous) => ({
                      ...previous,
                      output: { ...previous.output, stripMetadata: checked }
                    }))
                  }
                />

                <Field
                  label={t('File name')}
                  hint={`${t('Naming preview')}: ${previewName || '—'}`}
                >
                  <Input
                    value={exportPattern}
                    onChange={(event) => setExportPattern(event.target.value)}
                    placeholder="{name}"
                    className="font-mono text-[10.5px]"
                  />
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {['name', 'format', 'date', 'time', 'index'].map((token) => (
                      <button
                        key={token}
                        type="button"
                        onClick={() =>
                          setExportPattern((previous) =>
                            previous ? `${previous}{${token}}` : `{${token}}`
                          )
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
                    <span className="min-w-0 flex-1 truncate text-[10px] text-muted" title={folderLabel}>
                      {folderLabel}
                    </span>
                    <button
                      type="button"
                      onClick={() => void chooseOutputDir()}
                      className="shrink-0 rounded-md border border-line/70 bg-raised px-2 py-1 text-[9px] font-medium text-muted transition-colors hover:text-ink"
                    >
                      {t('Choose folder')}
                    </button>
                    {exportDir ? (
                      <button
                        type="button"
                        onClick={() => setExportDir(null)}
                        className="shrink-0 rounded-md px-1.5 py-1 text-[9px] text-faint transition-colors hover:text-ink"
                      >
                        {t('Use default')}
                      </button>
                    ) : null}
                  </div>
                </Field>

                {exportJob ? (
                  <div className="rounded-xl border border-line/70 bg-sunken/35 p-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-medium text-ink">
                        {exportJob.status === 'completed'
                          ? t('Export complete')
                          : exportJob.status === 'failed'
                            ? t('Export failed')
                            : t('Exporting…')}
                      </span>
                      <Badge
                        tone={
                          exportJob.status === 'completed'
                            ? 'pos'
                            : exportJob.status === 'failed'
                              ? 'neg'
                              : 'accent'
                        }
                      >
                        {t(
                          exportJob.status === 'queued'
                            ? 'Queued'
                            : exportJob.status === 'running'
                              ? 'Processing'
                              : exportJob.status === 'completed'
                                ? 'Completed'
                                : exportJob.status === 'failed'
                                  ? 'Failed'
                                  : 'Canceled'
                        )}
                      </Badge>
                    </div>
                    <ProgressBar
                      className="mt-2.5"
                      value={exportJob.status === 'completed' ? 1 : exportJob.progress}
                      indeterminate={exportBusy && exportJob.progress < 0.02}
                    />
                    {exportJob.status === 'completed' && exportJob.outputPath ? (
                      <div className="mt-2.5 flex items-center justify-between gap-2">
                        <span className="truncate font-mono text-[8.5px] text-faint" title={exportJob.outputPath}>
                          {shortPath(exportJob.outputPath)}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            void window.pixelsound.system.showItemInFolder(exportJob.outputPath!)
                          }
                          className="shrink-0 text-[9px] font-medium text-accent hover:underline"
                        >
                          {t('Reveal')}
                        </button>
                      </div>
                    ) : null}
                    {exportJob.status === 'failed' ? (
                      <div className="mt-2 flex items-start justify-between gap-2">
                        <span className="min-w-0 flex-1 text-[9px] leading-relaxed text-neg/80">
                          {exportJob.error}
                        </span>
                        <button
                          type="button"
                          onClick={() => void retryJob(exportJob.id)}
                          className="shrink-0 text-[9px] font-medium text-accent hover:underline"
                        >
                          {t('Retry')}
                        </button>
                      </div>
                    ) : null}
                  </div>
                ) : null}

                <Button
                  variant="primary"
                  className="w-full"
                  icon={<Download className="h-3.5 w-3.5" />}
                  onClick={() => void handleExport()}
                  disabled={exportBusy}
                  loading={exportBusy}
                >
                  {exportBusy ? t('Exporting…') : t('Export image')}
                </Button>
                <p className="text-center text-[9px] leading-relaxed text-faint">
                  {t('Original file is never modified')} · {exportDims.width} × {exportDims.height}
                </p>
              </div>
            ) : null}
          </div>
        </aside>
      </div>

      {cropOpen ? (
        <CropModal
          file={file}
          recipe={recipe}
          onClose={() => setCropOpen(false)}
          onApply={(crop: CropRect | null) => {
            updateRecipe((previous) => ({ ...previous, crop }))
            setCropOpen(false)
          }}
        />
      ) : null}
    </div>
  )
}
