import { createPortal } from 'react-dom'
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent
} from 'react'
import { Check, Loader2, RotateCcw, X } from 'lucide-react'
import type {
  CropRect,
  ImageFileMeta,
  ImagePreview,
  ImageRecipe
} from '@shared/types'
import { ASPECT_RATIOS } from '@shared/constants'
import { enforceAspect, formatCropDimensions } from '@shared/geometry'
import { useT } from '../lib/i18n'
import { cn } from '../lib/cn'
import { Button, Kbd } from '../components/primitives'

const MIN_SIZE = 0.035

interface DragState {
  mode: string
  startX: number
  startY: number
  crop: CropRect
}

interface CropModalProps {
  file: ImageFileMeta
  recipe: ImageRecipe
  onApply: (crop: CropRect | null) => void
  onClose: () => void
}

function fullCrop(): CropRect {
  return { x: 0, y: 0, w: 1, h: 1 }
}

export default function CropModal({
  file,
  recipe,
  onApply,
  onClose
}: CropModalProps): JSX.Element {
  const t = useT()
  const [preview, setPreview] = useState<ImagePreview | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [crop, setCrop] = useState<CropRect>(recipe.crop ?? fullCrop())
  const [aspectId, setAspectId] = useState('free')
  const [drag, setDrag] = useState<DragState | null>(null)
  const [area, setArea] = useState({ width: 0, height: 0 })
  const areaRef = useRef<HTMLDivElement>(null)
  const frameRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    window.pixelsound.media
      .renderPreview({
        sourcePath: file.path,
        recipe: { ...recipe, crop: null },
        includeCrop: false,
        watermark: false,
        maxSize: 1600
      })
      .then((result) => {
        if (cancelled) return
        setPreview(result)
        setLoading(false)
      })
      .catch((err) => {
        if (cancelled) return
        setPreview(null)
        setError(err instanceof Error ? err.message : String(err))
        setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [file.path, recipe]) // Only orientation affects the uncropped preview visually.

  useEffect(() => {
    const node = areaRef.current
    if (!node) return
    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect
      if (rect) setArea({ width: rect.width, height: rect.height })
    })
    observer.observe(node)
    return () => observer.disconnect()
  }, [loading])

  const imageWidth = preview?.width ?? 1
  const imageHeight = preview?.height ?? 1
  const scale = Math.max(
    0.01,
    Math.min((area.width - 64) / imageWidth, (area.height - 64) / imageHeight, 1)
  )
  const displayWidth = Math.max(80, Math.round(imageWidth * scale))
  const displayHeight = Math.max(60, Math.round(imageHeight * scale))
  const imageAspect =
    preview?.sourceWidth && preview?.sourceHeight
      ? preview.sourceWidth / preview.sourceHeight
      : imageWidth / imageHeight
  const currentAspect =
    aspectId === 'original'
      ? imageAspect
      : ASPECT_RATIOS.find((item) => item.id === aspectId)?.ratio ?? null

  const apply = useCallback(() => {
    const isFull = crop.w >= 0.995 && crop.h >= 0.995 && crop.x <= 0.005 && crop.y <= 0.005
    onApply(isFull ? null : crop)
  }, [crop, onApply])

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
      if (event.key === 'Enter') apply()
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [apply, onClose])

  useEffect(() => {
    if (!drag) return
    const move = (event: PointerEvent) => {
      const rect = frameRef.current?.getBoundingClientRect()
      if (!rect) return
      const dx = (event.clientX - drag.startX) / rect.width
      const dy = (event.clientY - drag.startY) / rect.height
      const start = drag.crop
      let next = { ...start }
      if (drag.mode === 'move') {
        next.x = Math.min(Math.max(0, start.x + dx), 1 - start.w)
        next.y = Math.min(Math.max(0, start.y + dy), 1 - start.h)
      } else {
        const right = start.x + start.w
        const bottom = start.y + start.h
        if (drag.mode.includes('w')) {
          const x = Math.min(Math.max(0, start.x + dx), right - MIN_SIZE)
          next.x = x
          next.w = right - x
        }
        if (drag.mode.includes('e')) {
          next.w = Math.min(Math.max(MIN_SIZE, start.w + dx), 1 - start.x)
        }
        if (drag.mode.includes('n')) {
          const y = Math.min(Math.max(0, start.y + dy), bottom - MIN_SIZE)
          next.y = y
          next.h = bottom - y
        }
        if (drag.mode.includes('s')) {
          next.h = Math.min(Math.max(MIN_SIZE, start.h + dy), 1 - start.y)
        }
        if (currentAspect) {
          next = enforceAspect(next, currentAspect, imageAspect)
        }
      }
      setCrop(next)
    }
    const up = () => setDrag(null)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
  }, [drag, currentAspect, imageAspect])

  const beginDrag = (
    event: ReactPointerEvent,
    mode: string
  ) => {
    event.preventDefault()
    event.stopPropagation()
    setDrag({ mode, startX: event.clientX, startY: event.clientY, crop })
  }

  const selectAspect = (id: string) => {
    setAspectId(id)
    const ratio =
      id === 'original'
        ? imageAspect
        : ASPECT_RATIOS.find((item) => item.id === id)?.ratio ?? null
    if (ratio) {
      setCrop(enforceAspect(crop, ratio, imageAspect))
    }
  }

  const cropPixels = formatCropDimensions(
    crop,
    preview?.sourceWidth ?? file.width,
    preview?.sourceHeight ?? file.height
  )

  const handles = [
    { id: 'nw', className: '-left-1 -top-1 cursor-nwse-resize' },
    { id: 'n', className: 'left-1/2 -top-1 -translate-x-1/2 cursor-ns-resize' },
    { id: 'ne', className: '-right-1 -top-1 cursor-nesw-resize' },
    { id: 'e', className: '-right-1 top-1/2 -translate-y-1/2 cursor-ew-resize' },
    { id: 'se', className: '-right-1 -bottom-1 cursor-nwse-resize' },
    { id: 's', className: 'left-1/2 -bottom-1 -translate-x-1/2 cursor-ns-resize' },
    { id: 'sw', className: '-left-1 -bottom-1 cursor-nesw-resize' },
    { id: 'w', className: '-left-1 top-1/2 -translate-y-1/2 cursor-ew-resize' }
  ]

  return createPortal(
    <div className="fixed inset-0 z-[65] flex flex-col bg-[#05060a]/95 backdrop-blur-md">
      <div className="flex h-[58px] shrink-0 items-center justify-between border-b border-white/[0.07] px-5">
        <div>
          <div className="text-[13px] font-semibold text-white">{t('Crop image')}</div>
          <div className="mt-0.5 text-[10px] text-white/40">{t('Drag the handles to compose.')}</div>
        </div>
        <div className="flex items-center gap-1">
          {ASPECT_RATIOS.map((ratio) => (
            <button
              key={ratio.id}
              type="button"
              onClick={() => selectAspect(ratio.id)}
              className={cn(
                'h-7 rounded-md px-2 text-[10.5px] font-medium transition-colors',
                aspectId === ratio.id
                  ? 'bg-white/12 text-white'
                  : 'text-white/45 hover:bg-white/[0.06] hover:text-white/80'
              )}
            >
              {ratio.id === 'free' || ratio.id === 'original' ? t(ratio.label) : ratio.label}
            </button>
          ))}
          <div className="mx-1 h-4 w-px bg-white/10" />
          <button
            type="button"
            onClick={onClose}
            className="flex h-7 w-7 items-center justify-center rounded-md text-white/50 transition-colors hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div ref={areaRef} className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden">
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.055]"
          style={{
            backgroundImage:
              'radial-gradient(circle at center, white 1px, transparent 1px)',
            backgroundSize: '22px 22px'
          }}
        />
        {loading ? (
          <div className="flex flex-col items-center gap-3 text-white/50">
            <Loader2 className="h-5 w-5 animate-spin" />
            <span className="text-[11px]">{t('Loading…')}</span>
          </div>
        ) : error ? (
          <div className="max-w-md text-center">
            <div className="text-[13px] font-medium text-white/80">{t('Could not open image')}</div>
            <div className="mt-2 text-[11px] text-white/40">{error}</div>
          </div>
        ) : (
          <div
            ref={frameRef}
            className="relative select-none shadow-[0_30px_100px_-20px_rgba(0,0,0,0.9)]"
            style={{ width: displayWidth, height: displayHeight }}
          >
            <img
              data-testid="crop-preview"
              src={preview?.dataUrl}
              alt=""
              draggable={false}
              className="absolute inset-0 h-full w-full object-cover"
            />
            <div
              className="crop-shade absolute cursor-move border border-white/85"
              style={{
                left: `${crop.x * 100}%`,
                top: `${crop.y * 100}%`,
                width: `${crop.w * 100}%`,
                height: `${crop.h * 100}%`
              }}
              onPointerDown={(event) => beginDrag(event, 'move')}
            >
              <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
                {Array.from({ length: 9 }).map((_, index) => (
                  <div
                    key={index}
                    className={cn(
                      'border-white/20',
                      index % 3 !== 0 && 'border-l',
                      index < 6 && 'border-b'
                    )}
                  />
                ))}
              </div>
              <div className="pointer-events-none absolute left-2 top-2 rounded bg-black/50 px-1.5 py-0.5 font-mono text-[8.5px] text-white/85">
                {cropPixels.width} × {cropPixels.height}
              </div>
              {handles.map((handle) => (
                <button
                  key={handle.id}
                  type="button"
                  aria-label={handle.id}
                  onPointerDown={(event) => beginDrag(event, handle.id)}
                  className={cn(
                    'absolute h-2.5 w-2.5 rounded-[2px] border border-black/40 bg-white shadow-sm',
                    handle.className
                  )}
                />
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="flex h-[64px] shrink-0 items-center justify-between border-t border-white/[0.07] px-5">
        <div className="flex items-center gap-4 text-[10px] text-white/40">
          <span>
            {cropPixels.width} × {cropPixels.height} px
          </span>
          <span className="flex items-center gap-1">
            <Kbd>↵</Kbd> {t('Apply')}
            <Kbd>Esc</Kbd> {t('Cancel')}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            className="text-white/60 hover:bg-white/[0.06] hover:text-white"
            icon={<RotateCcw className="h-3.5 w-3.5" />}
            onClick={() => {
              setCrop(fullCrop())
              setAspectId('free')
            }}
          >
            {t('Reset')}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="text-white/60 hover:bg-white/[0.06] hover:text-white"
            onClick={onClose}
          >
            {t('Cancel')}
          </Button>
          <Button
            variant="primary"
            size="sm"
            icon={<Check className="h-3.5 w-3.5" />}
            onClick={apply}
          >
            {t('Apply crop')}
          </Button>
        </div>
      </div>
    </div>,
    document.body
  )
}
