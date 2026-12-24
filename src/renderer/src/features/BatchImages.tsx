import { useCallback, useEffect, useRef, useState, type DragEvent } from 'react'
import { toast } from 'sonner'
import {
  ArrowRight,
  Check,
  FileImage,
  FolderOpen,
  ImagePlus,
  Layers3,
  ListChecks,
  Sparkles,
  Trash2,
  X
} from 'lucide-react'
import type { ImageBatchOptions, ImageFileMeta, ImageRecipe } from '@shared/types'
import { DEFAULT_IMAGE_BATCH_OPTIONS, IMAGE_FORMATS } from '@shared/constants'
import { expandPattern, extensionFor, stemOf } from '@shared/naming'
import { useAppStore, usePresetsStore } from '../stores'
import { useT } from '../lib/i18n'
import { formatBytes, shortPath, stripIpcError } from '../lib/format'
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

const BATCH_PRESETS: {
  id: string
  label: string
  values: Pick<ImageBatchOptions, 'format' | 'quality' | 'resizeMode' | 'resizeValue' | 'stripMetadata'>
}[] = [
  {
    id: 'web',
    label: 'Web',
    values: { format: 'webp', quality: 86, resizeMode: 'longEdge', resizeValue: 2400, stripMetadata: true }
  },
  {
    id: 'social',
    label: 'Social',
    values: { format: 'jpeg', quality: 90, resizeMode: 'longEdge', resizeValue: 1600, stripMetadata: true }
  },
  {
    id: 'thumb',
    label: 'Thumbnails',
    values: { format: 'webp', quality: 80, resizeMode: 'longEdge', resizeValue: 640, stripMetadata: true }
  },
  {
    id: 'archive',
    label: 'Archive',
    values: { format: 'png', quality: 100, resizeMode: 'none', resizeValue: 2560, stripMetadata: false }
  }
]

export default function BatchImages(): JSX.Element {
  const t = useT()
  const setView = useAppStore((state) => state.setView)
  const settings = useAppStore((state) => state.settings)
  const studioRecipe = useAppStore((state) => state.studioRecipeForBatch)
  const studioRecipeLabel = useAppStore((state) => state.studioRecipeLabel)
  const imagePresets = usePresetsStore((state) => state.snapshot.image)
  const [files, setFiles] = useState<ImageFileMeta[]>([])
  const [applyRetouch, setApplyRetouch] = useState<boolean>(() =>
    Boolean(useAppStore.getState().studioRecipeForBatch)
  )
  const [templateChoice, setTemplateChoice] = useState<string>(() =>
    useAppStore.getState().studioRecipeForBatch ? 'studio' : 'none'
  )
  const [options, setOptions] = useState<ImageBatchOptions>(() => ({
    ...DEFAULT_IMAGE_BATCH_OPTIONS
  }))
  const [loading, setLoading] = useState(false)
  const [starting, setStarting] = useState(false)
  const [dragging, setDragging] = useState(false)
  const filesRef = useRef(files)
  filesRef.current = files

  const patchOptions = (patch: Partial<ImageBatchOptions>) =>
    setOptions((previous) => ({ ...previous, ...patch }))

  const addPaths = useCallback(
    async (paths: string[]) => {
      if (!paths.length) return
      setLoading(true)
      try {
        const metas = await window.pixelsound.media.probeImages(paths)
        if (!metas.length) {
          toast.error(t('No supported images were found in the drop.'))
          return
        }
        const existing = new Set(filesRef.current.map((file) => file.path))
        const next = metas.filter((file) => !existing.has(file.path))
        if (next.length) {
          setFiles((current) => [...current, ...next])
          toast.success(t('images added', { count: next.length }))
        }
        if (next.length < paths.length) {
          const skipped = paths.length - next.length
          if (skipped > 0) {
            toast.info(t('{count} files skipped', { count: skipped }))
          }
        }
      } catch (error) {
        toast.error(t('Could not open image'), { description: stripIpcError(error) })
      } finally {
        setLoading(false)
      }
    },
    [t]
  )

  const openPicker = useCallback(async () => {
    try {
      const paths = await window.pixelsound.dialog.openImages()
      await addPaths(paths)
    } catch (error) {
      toast.error(t('Could not open image'), { description: stripIpcError(error) })
    }
  }, [addPaths, t])

  useEffect(() => {
    const handler = () => void openPicker()
    window.addEventListener('ps:add-images', handler)
    return () => window.removeEventListener('ps:add-images', handler)
  }, [openPicker])

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setDragging(false)
    const paths = droppedFilePaths(event, 'image')
    if (!paths.length) {
      toast.error(t('No supported images were found in the drop.'))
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

  useEffect(() => {
    if (studioRecipe) {
      setTemplateChoice('studio')
      setApplyRetouch(true)
    }
  }, [studioRecipe])

  const resolvedChoice =
    templateChoice === 'studio'
      ? studioRecipe
        ? 'studio'
        : 'none'
      : templateChoice.startsWith('preset:')
        ? imagePresets.some((item) => item.id === templateChoice.slice(7))
          ? templateChoice
          : 'none'
        : 'none'

  const selectedTemplate: ImageRecipe | null =
    resolvedChoice === 'studio'
      ? studioRecipe
      : resolvedChoice.startsWith('preset:')
        ? imagePresets.find((item) => item.id === resolvedChoice.slice(7))?.recipe ?? null
        : null
  const activeTemplate = applyRetouch ? selectedTemplate : null

  const startConversion = async () => {
    if (!files.length) return
    if (!options.pattern.trim()) {
      toast.error(t('Name pattern cannot be empty.'))
      return
    }
    setStarting(true)
    try {
      const payload: ImageBatchOptions = {
        ...options,
        recipe: activeTemplate ? structuredClone(activeTemplate) : null
      }
      const count = await window.pixelsound.jobs.enqueueImages({
        paths: files.map((file) => file.path),
        options: payload
      })
      toast.success(t('conversion queued', { count }), {
        description: t('Queue will process files in the background.')
      })
      setView('queue')
    } catch (error) {
      toast.error(t('Conversion failed to start'), { description: stripIpcError(error) })
    } finally {
      setStarting(false)
    }
  }

  const ext = extensionFor(options.format)
  const first = files[0]
  const previewName = first
    ? `${expandPattern(options.pattern || '{name}', {
        name: stemOf(first.name),
        format: ext,
        index: 1
      })}.${ext}`
    : `photo.${ext}`
  const totalSize = files.reduce((sum, file) => sum + file.size, 0)
  const defaultDir =
    settings?.outputMode === 'custom' && settings.customOutputDir
      ? shortPath(settings.customOutputDir)
      : t('Next to source')
  const outputDirLabel = options.outputDir ? shortPath(options.outputDir) : defaultDir

  const chooseFolder = async () => {
    const directory = await window.pixelsound.dialog.openFolder(t('Output folder'))
    if (directory) patchOptions({ outputDir: directory })
  }

  if (!files.length) {
    return (
      <div className="page-scroll" {...dragHandlers}>
        <div className="page-inner">
          <PageHeader
            eyebrow={t('Workspace')}
            title={t('Batch image conversion')}
            description={t('Convert, resize and optimize images in one pass.')}
            actions={
              <Button
                variant="secondary"
                size="sm"
                icon={<ImagePlus className="h-3.5 w-3.5" />}
                onClick={() => void openPicker()}
                loading={loading}
              >
                {t('Add images')}
              </Button>
            }
          />
          <div
            className={cn(
              'relative overflow-hidden rounded-2xl border bg-surface/60 transition-all',
              dragging
                ? 'border-accent/70 bg-accent/[0.04] shadow-glow'
                : 'border-line/70 shadow-card'
            )}
          >
            <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(700px_380px_at_50%_-10%,rgb(var(--c-accent)/0.12),transparent_60%),radial-gradient(500px_300px_at_10%_110%,rgb(var(--c-image)/0.07),transparent_60%)]" />
            <div
              className="pointer-events-none absolute inset-0 opacity-20 dot-grid"
              style={{ maskImage: 'radial-gradient(circle at center, black, transparent 70%)' }}
            />
            <div className="relative flex min-h-[480px] flex-col items-center justify-center px-8 py-14 text-center">
              <div className="relative mb-6">
                <div className="absolute inset-0 scale-[2] rounded-full bg-accent/15 blur-3xl" />
                <div className="flex h-[76px] w-[76px] items-center justify-center rounded-3xl border border-line/80 bg-raised/85 shadow-card backdrop-blur">
                  <Layers3 className="h-7 w-7 text-accent" strokeWidth={1.5} />
                </div>
                <div className="absolute -bottom-2 -right-2 flex h-7 w-7 items-center justify-center rounded-xl border border-line bg-surface shadow-card">
                  <ImagePlus className="h-3.5 w-3.5 text-imageaccent" />
                </div>
              </div>
              <h2 className="title-display text-[25px] font-semibold tracking-[-0.03em] text-ink">
                {t('Drop images here or add them from disk.')}
              </h2>
              <p className="mt-2 max-w-md text-[11.5px] leading-relaxed text-muted">
                {t('Convert, resize and optimize images in one pass.')}
              </p>
              <div className="mt-6 flex gap-2">
                <Button
                  variant="primary"
                  icon={<ImagePlus className="h-3.5 w-3.5" />}
                  onClick={() => void openPicker()}
                  loading={loading}
                >
                  {t('Add images')}
                </Button>
              </div>
              {studioRecipe ? (
                <div
                  data-testid="batch-attached-recipe"
                  className="mt-5 flex max-w-md items-start gap-3 rounded-xl border border-accent/25 bg-accent/[0.06] px-3.5 py-2.5 text-left"
                >
                  <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-medium text-ink">
                      <span>{t('Studio retouch recipe attached')}</span>
                      <span className="font-mono text-[10px] text-accent">
                        {studioRecipeLabel || t('Image Studio')}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[10.5px] leading-relaxed text-muted">
                      {t('It will be applied to images you add.')}
                    </p>
                  </div>
                </div>
              ) : null}
              <div className="mt-7 flex flex-wrap justify-center gap-2">
                {IMAGE_FORMATS.map((format) => (
                  <span
                    key={format.id}
                    className="rounded-md border border-line/60 bg-sunken/50 px-2 py-1 font-mono text-[10px] text-faint"
                  >
                    {format.label}
                  </span>
                ))}
              </div>
              <div className="mt-8 grid w-full max-w-xl grid-cols-3 gap-3 border-t border-line/40 pt-5 text-left">
                {[
                  ['One recipe', 'Every image shares the same precise output recipe.'],
                  ['Safe naming', 'Originals are never overwritten.'],
                  ['Parallel queue', 'Sharp renders run in parallel in the background.']
                ].map(([title, description]) => (
                  <div key={title}>
                    <div className="flex items-center gap-1.5 text-[10px] font-semibold text-ink">
                      <Check className="h-2.5 w-2.5 text-pos" strokeWidth={3} />
                      {t(title)}
                    </div>
                    <p className="mt-1 text-[10px] leading-relaxed text-faint">{t(description)}</p>
                  </div>
                ))}
              </div>
            </div>
            {dragging ? (
              <div className="pointer-events-none absolute inset-3 flex items-center justify-center rounded-2xl border-2 border-dashed border-accent/60 bg-canvas/55 backdrop-blur-sm">
                <div className="flex items-center gap-2 rounded-xl border border-accent/30 bg-accent/10 px-4 py-2 text-[12px] font-medium text-accent">
                  <ImagePlus className="h-4 w-4" />
                  {t('Drop images here')}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="page-scroll" {...dragHandlers}>
      <div className="page-inner">
        <PageHeader
          eyebrow={t('Workspace')}
          title={t('Batch image conversion')}
          description={t('Convert, resize and optimize images in one pass.')}
          actions={
            <>
              <Button
                variant="secondary"
                size="sm"
                icon={<ImagePlus className="h-3.5 w-3.5" />}
                onClick={() => void openPicker()}
                loading={loading}
              >
                {t('Add images')}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                icon={<Trash2 className="h-3.5 w-3.5" />}
                onClick={() => setFiles([])}
              >
                {t('Remove all')}
              </Button>
            </>
          }
        />

        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_356px]">
          <Panel className="overflow-hidden">
            <div className="flex h-12 items-center justify-between border-b border-line/50 px-4">
              <div className="flex items-center gap-2">
                <Badge tone="accent">{files.length}</Badge>
                <span className="text-[11.5px] font-semibold text-ink">{t('Files')}</span>
                <span className="text-[10px] text-faint">· {formatBytes(totalSize)}</span>
              </div>
              <span className="font-mono text-[10px] text-faint">{t('Parallel queue')}</span>
            </div>
            <div className="max-h-[calc(100vh-300px)] overflow-y-auto">
              {files.map((file, index) => (
                <div
                  key={file.path}
                  className="group flex h-[60px] items-center gap-3 border-b border-line/40 px-4 last:border-b-0 transition-colors hover:bg-ink/[0.02]"
                >
                  <span className="w-5 shrink-0 font-mono text-[10px] text-faint/70">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <div className="h-9 w-9 shrink-0 overflow-hidden rounded-md border border-line/60 bg-sunken">
                    {file.thumb ? (
                      <img src={file.thumb} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <FileImage className="m-auto mt-2.5 h-3.5 w-3.5 text-faint" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[11px] font-medium text-ink">{file.name}</div>
                    <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[10px] text-faint">
                      <span className="uppercase">{file.ext}</span>
                      <span className="h-2 w-px bg-line" />
                      <span>
                        {file.width} × {file.height}
                      </span>
                      <span className="h-2 w-px bg-line" />
                      <span>{formatBytes(file.size)}</span>
                    </div>
                  </div>
                  <IconButton
                    label={t('Remove')}
                    size="sm"
                    className="opacity-0 transition-opacity group-hover:opacity-100"
                    onClick={() =>
                      setFiles((current) => current.filter((item) => item.path !== file.path))
                    }
                  >
                    <X className="h-3.5 w-3.5" />
                  </IconButton>
                </div>
              ))}
            </div>
            <div className="border-t border-line/50 p-3">
              <button
                type="button"
                onClick={() => void openPicker()}
                className={cn(
                  'flex w-full flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed px-4 py-4 text-center transition-all',
                  dragging
                    ? 'border-accent/70 bg-accent/[0.06]'
                    : 'border-line bg-sunken/30 hover:border-accent/50 hover:bg-accent/[0.03]'
                )}
              >
                <ImagePlus className="h-4 w-4 text-accent" strokeWidth={1.8} />
                <span className="text-[11.5px] font-medium text-ink">{t('Drop more images here')}</span>
                <span className="text-[10px] text-faint">
                  {t('Files are appended to the list above.')}
                </span>
              </button>
            </div>
          </Panel>

          <div className="sticky top-0">
            <Panel className="p-4">
              <SectionLabel right={<Sparkles className="h-3 w-3 text-accent/70" />}>
                {t('Output recipe')}
              </SectionLabel>

              <div className="mb-4 rounded-xl border border-line/70 bg-sunken/35 p-3">
                <button
                  type="button"
                  data-testid="apply-retouch-toggle"
                  aria-pressed={applyRetouch}
                  disabled={!selectedTemplate}
                  onClick={() => setApplyRetouch((value) => !value)}
                  className={cn(
                    'flex w-full items-center gap-2 text-left transition-opacity',
                    selectedTemplate ? 'cursor-pointer' : 'cursor-not-allowed opacity-55'
                  )}
                >
                  <span
                    className={cn(
                      'flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors',
                      applyRetouch && selectedTemplate
                        ? 'border-accent bg-accent text-canvas'
                        : 'border-line bg-surface'
                    )}
                  >
                    {applyRetouch && selectedTemplate ? (
                      <Check className="h-3 w-3" strokeWidth={3} />
                    ) : null}
                  </span>
                  <span className="flex-1 text-[11.5px] font-medium text-ink">
                    {t('Apply studio retouch')}
                  </span>
                </button>
                <div className="mt-2.5">
                  <Select
                    value={resolvedChoice}
                    onValueChange={(value) => {
                      setTemplateChoice(value)
                      setApplyRetouch(value !== 'none')
                    }}
                    options={[
                      { value: 'none', label: t('None') },
                      ...(studioRecipe
                        ? [
                            {
                              value: 'studio',
                              label: studioRecipeLabel
                                ? `${t('Image Studio')} · ${studioRecipeLabel}`
                                : t('Image Studio')
                            }
                          ]
                        : []),
                      ...imagePresets.map((preset) => ({
                        value: `preset:${preset.id}`,
                        label: preset.name
                      }))
                    ]}
                  />
                </div>
                {activeTemplate ? (
                  <div className="mt-2.5 flex flex-wrap items-center gap-1">
                    {activeTemplate.adjust.brightness !== 0 ||
                    activeTemplate.adjust.contrast !== 0 ||
                    activeTemplate.adjust.saturation !== 0 ||
                    activeTemplate.adjust.temperature !== 0 ||
                    activeTemplate.adjust.sharpen !== 0 ||
                    activeTemplate.effect !== 'none' ? (
                      <Badge tone="accent">{t('Adjust')}</Badge>
                    ) : null}
                    {activeTemplate.rotate !== 0 ||
                    activeTemplate.crop ||
                    activeTemplate.flipH ||
                    activeTemplate.flipV ? (
                      <Badge tone="accent">{t('Crop')}</Badge>
                    ) : null}
                    {activeTemplate.watermark?.enabled ? (
                      <Badge tone="accent">{t('Watermark')}</Badge>
                    ) : null}
                    {!activeTemplate.watermark?.enabled ? (
                      <span className="text-[10px] text-faint">{t('Watermark off by default')}</span>
                    ) : null}
                  </div>
                ) : null}
                <p className="mt-2 text-[10px] leading-relaxed text-faint">
                  {t('Format, quality, resize and metadata follow batch settings.')}
                </p>
              </div>

              <div className="mb-3 flex flex-wrap gap-1.5">
                {BATCH_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => patchOptions(preset.values)}
                    className="rounded-md border border-line/70 bg-sunken/40 px-2 py-1 text-[10px] font-medium text-muted transition-colors hover:border-line hover:bg-raised hover:text-ink"
                  >
                    {t(preset.label)}
                  </button>
                ))}
              </div>
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <Field label={t('Format')}>
                    <Select
                      value={options.format}
                      onValueChange={(value) =>
                        patchOptions({ format: value as ImageBatchOptions['format'] })
                      }
                      options={IMAGE_FORMATS.map((format) => ({
                        value: format.id,
                        label: format.label
                      }))}
                    />
                  </Field>
                  <Field label={t('Extension')}>
                    <div className="flex h-9 items-center rounded-lg border border-line/60 bg-sunken/40 px-3 font-mono text-[10.5px] text-muted">
                      .{ext}
                    </div>
                  </Field>
                </div>

                {options.format !== 'png' ? (
                  <SliderField
                    label={t('Quality')}
                    value={options.quality}
                    min={40}
                    max={100}
                    defaultValue={88}
                    resetHint={t('Double-click to reset')}
                    onChange={(value) => patchOptions({ quality: value })}
                    formatValue={(value) => `${value}`}
                  />
                ) : null}

                <Field label={t('Resize')}>
                  <SegmentedControl
                    fullWidth
                    value={options.resizeMode}
                    onChange={(value) =>
                      patchOptions({
                        resizeMode: value,
                        resizeValue:
                          value === 'longEdge'
                            ? 2400
                            : value === 'percent'
                              ? 100
                              : options.resizeValue
                      })
                    }
                    options={[
                      { value: 'none', label: t('None') },
                      { value: 'longEdge', label: t('Long edge') },
                      { value: 'percent', label: t('Percent') }
                    ]}
                  />
                  {options.resizeMode === 'longEdge' ? (
                    <div className="relative mt-2">
                      <Input
                        type="number"
                        min={64}
                        max={20000}
                        value={options.resizeValue}
                        onChange={(event) =>
                          patchOptions({
                            resizeValue: Math.max(1, Number(event.target.value) || 1)
                          })
                        }
                        className="pr-10"
                      />
                      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 font-mono text-[10px] text-faint">
                        px
                      </span>
                    </div>
                  ) : null}
                  {options.resizeMode === 'percent' ? (
                    <div className="mt-2">
                      <SliderField
                        label={t('Percent')}
                        value={options.resizeValue}
                        min={10}
                        max={300}
                        defaultValue={100}
                        resetHint={t('Double-click to reset')}
                        onChange={(value) => patchOptions({ resizeValue: value })}
                        formatValue={(value) => `${value}%`}
                      />
                    </div>
                  ) : null}
                </Field>

                <SwitchRow
                  label={t('Strip metadata')}
                  description={t('Removes EXIF, GPS and camera information.')}
                  checked={options.stripMetadata}
                  onCheckedChange={(checked) => patchOptions({ stripMetadata: checked })}
                />

                <div className="h-px bg-line/50" />

                <Field
                  label={t('File naming')}
                  hint={`${t('Naming preview')}: ${previewName}`}
                >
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
                        className="rounded border border-line/60 bg-sunken/50 px-1.5 py-0.5 font-mono text-[10px] text-faint transition-colors hover:border-line hover:text-ink"
                      >
                        {`{${token}}`}
                      </button>
                    ))}
                  </div>
                </Field>

                <Field label={t('Output folder')}>
                  <div className="flex items-center gap-1.5 rounded-lg border border-line/70 bg-sunken/45 p-1 pl-2.5">
                    <FolderOpen className="h-3 w-3 shrink-0 text-faint" />
                    <span className="min-w-0 flex-1 truncate text-[10px] text-muted" title={outputDirLabel}>
                      {outputDirLabel}
                    </span>
                    <button
                      type="button"
                      onClick={() => void chooseFolder()}
                      className="shrink-0 rounded-md border border-line/70 bg-raised px-2 py-1 text-[10px] font-medium text-muted transition-colors hover:text-ink"
                    >
                      {t('Choose folder')}
                    </button>
                    {options.outputDir ? (
                      <button
                        type="button"
                        onClick={() => patchOptions({ outputDir: null })}
                        className="shrink-0 rounded-md px-1.5 py-1 text-[10px] text-faint transition-colors hover:text-ink"
                      >
                        {t('Use default')}
                      </button>
                    ) : null}
                  </div>
                </Field>

                <Button
                  variant="primary"
                  className="w-full"
                  icon={<ArrowRight className="h-3.5 w-3.5" />}
                  onClick={() => void startConversion()}
                  disabled={starting || loading}
                  loading={starting}
                >
                  {t('Start conversion')} · {files.length}
                </Button>
                <div className="flex items-center justify-center gap-1 text-[10px] text-faint">
                  <ListChecks className="h-2.5 w-2.5" />
                  {t('Queue will process files in the background.')}
                </div>
              </div>
            </Panel>
          </div>
        </div>
      </div>
      {dragging ? (
        <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center bg-canvas/65 backdrop-blur-sm">
          <div className="flex items-center gap-2 rounded-2xl border border-accent/30 bg-accent/10 px-5 py-3 text-[13px] font-medium text-accent shadow-glow">
            <ImagePlus className="h-4 w-4" />
            {t('Drop images here')}
          </div>
        </div>
      ) : null}
    </div>
  )
}
