import { useEffect, useMemo, useRef, useState } from 'react'
import { Maximize2 } from 'lucide-react'
import type { AudioTrim } from '@shared/types'
import {
  clampWaveformWindow,
  fullWaveformWindow,
  panWaveformWindow,
  visiblePeaks,
  waveformRulerTicks,
  windowFraction,
  type WaveformWindow
} from '@shared/waveformMath'
import { useT } from '../lib/i18n'
import { formatDuration, formatSeconds } from '../lib/format'
import { cn } from '../lib/cn'

interface WaveformProps {
  peaks: number[]
  duration: number
  trim: AudioTrim | null
  currentTime: number
  onTrimChange: (trim: AudioTrim | null) => void
  onSeek?: (seconds: number) => void
  disabled?: boolean
}

const MIN_TRIM = 0.2
const MINIMAP_BARS = 150

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function rulerLabel(seconds: number, span: number): string {
  if (span <= 20) return formatSeconds(seconds)
  return formatDuration(seconds * 1000)
}

export default function Waveform({
  peaks,
  duration,
  trim,
  currentTime,
  onTrimChange,
  onSeek,
  disabled
}: WaveformProps): JSX.Element {
  const t = useT()
  const containerRef = useRef<HTMLDivElement>(null)
  const minimapRef = useRef<HTMLDivElement>(null)
  const [view, setView] = useState<WaveformWindow>(() => fullWaveformWindow(duration))
  const [dragSide, setDragSide] = useState<'start' | 'end' | null>(null)
  const [panning, setPanning] = useState(false)
  const [width, setWidth] = useState(560)
  const panLastX = useRef(0)
  const safeDuration = Math.max(0.01, duration)
  const viewSpan = Math.max(0.01, view.end - view.start)
  const minSpan = Math.min(0.5, safeDuration)

  useEffect(() => {
    setView(fullWaveformWindow(duration))
  }, [duration])

  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const update = () => {
      const w = el.getBoundingClientRect().width
      if (w > 0) setWidth(w)
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  const barCount = Math.max(48, Math.min(240, Math.round(width / 3.2)))
  const rulerIntervals = Math.max(2, Math.min(6, Math.floor(width / 104)))
  const bars = useMemo(
    () => visiblePeaks(peaks, safeDuration, view, barCount),
    [peaks, safeDuration, view, barCount]
  )
  const miniBars = useMemo(
    () => visiblePeaks(peaks, safeDuration, fullWaveformWindow(safeDuration), MINIMAP_BARS),
    [peaks, safeDuration]
  )
  const ticks = useMemo(() => waveformRulerTicks(view, rulerIntervals), [view, rulerIntervals])

  const start = trim ? clamp(trim.start, 0, safeDuration) : 0
  const end = trim ? clamp(trim.end, start + MIN_TRIM, safeDuration) : safeDuration
  const toPct = (seconds: number) =>
    clamp(((seconds - view.start) / viewSpan) * 100, 0, 100)
  const startPct = toPct(start)
  const endPct = toPct(end)
  const startVisible = !trim || (start >= view.start - 0.01 && start <= view.end + 0.01)
  const endVisible = !trim || (end >= view.start - 0.01 && end <= view.end + 0.01)
  const playVisible = currentTime >= view.start - 0.05 && currentTime <= view.end + 0.05
  const playPct = toPct(currentTime)

  const { startRatio, endRatio } = windowFraction(view, safeDuration)

  useEffect(() => {
    if (!dragSide) return
    const move = (event: PointerEvent) => {
      const rect = containerRef.current?.getBoundingClientRect()
      if (!rect || rect.width <= 0) return
      const ratio = clamp((event.clientX - rect.left) / rect.width, 0, 1)
      const seconds = view.start + ratio * viewSpan
      const currentStart = trim ? clamp(trim.start, 0, safeDuration) : 0
      const currentEnd = trim ? clamp(trim.end, currentStart + MIN_TRIM, safeDuration) : safeDuration
      if (dragSide === 'start') {
        const nextStart = Math.min(seconds, currentEnd - MIN_TRIM)
        onTrimChange({
          start: clamp(nextStart, 0, safeDuration - MIN_TRIM),
          end: currentEnd
        })
      } else {
        const nextEnd = Math.max(seconds, currentStart + MIN_TRIM)
        onTrimChange({ start: currentStart, end: clamp(nextEnd, MIN_TRIM, safeDuration) })
      }
    }
    const up = () => setDragSide(null)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
  }, [dragSide, trim, safeDuration, view.start, viewSpan, onTrimChange])

  useEffect(() => {
    if (!panning) return
    const move = (event: PointerEvent) => {
      const rect = minimapRef.current?.getBoundingClientRect()
      if (!rect || rect.width <= 0) return
      const deltaPx = event.clientX - panLastX.current
      panLastX.current = event.clientX
      const deltaSec = (deltaPx / rect.width) * safeDuration
      setView((previous) => panWaveformWindow(previous, safeDuration, deltaSec))
    }
    const up = () => setPanning(false)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
  }, [panning, safeDuration])

  const setZoomFactor = (factor: number) => {
    if (disabled) return
    if (factor <= 1) {
      setView(fullWaveformWindow(safeDuration))
      return
    }
    const targetSpan = Math.max(minSpan, safeDuration / factor)
    const anchor =
      currentTime > view.start && currentTime < view.end
        ? currentTime
        : view.start + viewSpan / 2
    setView(
      clampWaveformWindow(
        { start: anchor - targetSpan / 2, end: anchor + targetSpan / 2 },
        safeDuration,
        minSpan
      )
    )
  }

  const beginDrag = (side: 'start' | 'end') => (event: React.PointerEvent) => {
    if (disabled) return
    event.preventDefault()
    event.stopPropagation()
    setDragSide(side)
  }

  const handleSeek = (event: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || !onSeek) return
    if ((event.target as HTMLElement).closest('[data-trim-handle]')) return
    const rect = event.currentTarget.getBoundingClientRect()
    if (rect.width <= 0) return
    const ratio = clamp((event.clientX - rect.left) / rect.width, 0, 1)
    onSeek(clamp(view.start + ratio * viewSpan, 0, safeDuration))
  }

  const handleMinimapDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (disabled) return
    event.preventDefault()
    const rect = event.currentTarget.getBoundingClientRect()
    if (rect.width <= 0) return
    const clickRatio = clamp((event.clientX - rect.left) / rect.width, 0, 1)
    const insideViewport = clickRatio >= startRatio && clickRatio <= endRatio
    if (!insideViewport) {
      const span = viewSpan
      const center = clickRatio * safeDuration
      setView(clampWaveformWindow({ start: center - span / 2, end: center + span / 2 }, safeDuration, minSpan))
    }
    panLastX.current = event.clientX
    setPanning(true)
  }

  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex shrink-0 items-center gap-1 rounded-lg border border-line/70 bg-sunken/40 p-0.5">
          {[1, 2, 4, 8].map((factor) => {
            const selected =
              factor === 1 ? viewSpan >= safeDuration - 0.05 : Math.abs(safeDuration / viewSpan - factor) < 0.35
            return (
              <button
                key={factor}
                type="button"
                disabled={disabled}
                onClick={() => setZoomFactor(factor)}
                className={cn(
                  'h-6 min-w-[28px] shrink-0 rounded-md px-1 font-mono text-[10px] font-medium transition-colors',
                  selected
                    ? 'bg-surface text-ink shadow-sm ring-1 ring-line/80'
                    : 'text-muted hover:text-ink',
                  disabled && 'cursor-not-allowed opacity-50'
                )}
              >
                {factor}x
              </button>
            )
          })}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {width >= 430 ? (
            <span className="whitespace-nowrap font-mono text-[10px] text-faint">
              {formatSeconds(view.start)} – {formatSeconds(view.end)}
            </span>
          ) : null}
          {viewSpan < safeDuration - 0.05 ? (
            <button
              type="button"
              onClick={() => setZoomFactor(1)}
              className="flex h-6 shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-line/70 bg-sunken/40 px-2 text-[10px] font-medium text-muted transition-colors hover:text-ink"
            >
              <Maximize2 className="h-2.5 w-2.5 shrink-0" />
              {t('Fit')}
            </button>
          ) : (
            <span className="shrink-0 whitespace-nowrap px-1 font-mono text-[10px] text-faint">{t('Fit')}</span>
          )}
        </div>
      </div>

      <div
        ref={containerRef}
        data-testid="waveform"
        onPointerDown={handleSeek}
        className={cn(
          'relative select-none overflow-hidden rounded-xl border border-line/70 bg-sunken/60',
          disabled ? 'opacity-50' : 'cursor-crosshair'
        )}
      >
        <div className="relative h-[22px] border-b border-line/50 bg-surface/60 font-mono text-[10px] text-faint">
          {ticks.map((tick, index) => {
            const isFirst = index === 0
            const isLast = index === ticks.length - 1
            return (
              <div
                key={index}
                className="pointer-events-none absolute inset-y-0"
                style={
                  isFirst
                    ? { left: '6px' }
                    : isLast
                      ? { right: '6px' }
                      : { left: `${((tick - view.start) / viewSpan) * 100}%` }
                }
              >
                <span
                  className={cn(
                    'absolute top-1 whitespace-nowrap leading-none',
                    isFirst ? 'left-0' : isLast ? 'right-0' : '-translate-x-1/2 text-muted/75'
                  )}
                >
                  {rulerLabel(tick, viewSpan)}
                </span>
                <span
                  className={cn(
                    'absolute bottom-0 h-1.5 w-px bg-line',
                    isLast ? 'right-0' : 'left-0'
                  )}
                />
              </div>
            )
          })}
        </div>

        <div className="relative h-[108px]">
          <svg
            viewBox="0 0 1000 108"
            preserveAspectRatio="none"
            className="absolute inset-0 h-full w-full"
          >
            <line
              x1="0"
              x2="1000"
              y1="54"
              y2="54"
              stroke="rgb(var(--c-line))"
              strokeOpacity="0.5"
              strokeWidth="1"
              vectorEffect="non-scaling-stroke"
            />
            {bars.map((amplitude, index) => {
              const barTime = view.start + ((index + 0.5) / bars.length) * viewSpan
              const inTrim = !trim || (barTime >= start && barTime <= end)
              const x = ((index + 0.5) / bars.length) * 1000
              const height = Math.max(1.5, amplitude * 48)
              return (
                <line
                  key={index}
                  x1={x}
                  x2={x}
                  y1={54 - height}
                  y2={54 + height}
                  stroke={inTrim ? 'rgb(var(--c-audio))' : 'rgb(var(--c-faint))'}
                  strokeWidth={1.8}
                  strokeLinecap="round"
                  vectorEffect="non-scaling-stroke"
                  opacity={inTrim ? 0.6 + amplitude * 0.4 : 0.32}
                />
              )
            })}
          </svg>

          {trim ? (
            <>
              <div
                className="pointer-events-none absolute inset-y-0 left-0 bg-sunken/60"
                style={{ width: `${startPct}%` }}
              />
              <div
                className="pointer-events-none absolute inset-y-0 right-0 bg-sunken/60"
                style={{ width: `${100 - endPct}%` }}
              />
              <div
                className="pointer-events-none absolute inset-y-0 border-y border-audioaccent/30 bg-audioaccent/[0.04]"
                style={{ left: `${startPct}%`, width: `${Math.max(0, endPct - startPct)}%` }}
              />
            </>
          ) : null}

          {playVisible ? (
            <div
              className="pointer-events-none absolute inset-y-0 z-20 w-[2px] -translate-x-1/2 bg-accent shadow-[0_0_8px_rgb(var(--c-accent)/0.45)]"
              style={{ left: `${playPct}%` }}
            >
              <span className="absolute -top-0 left-1/2 h-2 w-2 -translate-x-1/2 rotate-45 rounded-[1px] bg-accent" />
            </div>
          ) : null}

          {startVisible ? (
            <div
              data-trim-handle
              onPointerDown={beginDrag('start')}
              className="group absolute inset-y-0 z-10 w-3.5 -translate-x-1/2 cursor-ew-resize"
              style={{ left: `${startPct}%` }}
            >
              <div className="absolute inset-y-0 left-1/2 w-[2px] -translate-x-1/2 bg-audioaccent" />
              <div className="absolute left-1/2 top-1/2 flex h-9 w-[11px] -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-[4px] border border-audioaccent bg-audioaccent shadow-md">
                <span className="h-3 w-[2px] rounded-full bg-canvas/60" />
              </div>
            </div>
          ) : null}

          {endVisible ? (
            <div
              data-trim-handle
              onPointerDown={beginDrag('end')}
              className="group absolute inset-y-0 z-10 w-3.5 -translate-x-1/2 cursor-ew-resize"
              style={{ left: `${endPct}%` }}
            >
              <div className="absolute inset-y-0 left-1/2 w-[2px] -translate-x-1/2 bg-audioaccent" />
              <div className="absolute left-1/2 top-1/2 flex h-9 w-[11px] -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-[4px] border border-audioaccent bg-audioaccent shadow-md">
                <span className="h-3 w-[2px] rounded-full bg-canvas/60" />
              </div>
            </div>
          ) : null}
        </div>
      </div>

      <div
        ref={minimapRef}
        data-testid="waveform-minimap"
        onPointerDown={handleMinimapDown}
        title={t('Pan track')}
        className={cn(
          'relative mt-1.5 h-[30px] select-none overflow-hidden rounded-lg border border-line/60 bg-sunken/35',
          disabled ? 'opacity-50' : 'cursor-grab active:cursor-grabbing'
        )}
      >
        <svg
          viewBox="0 0 800 30"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 h-full w-full"
        >
          {miniBars.map((amplitude, index) => {
            const x = ((index + 0.5) / miniBars.length) * 800
            const height = Math.max(1, amplitude * 12)
            return (
              <line
                key={index}
                x1={x}
                x2={x}
                y1={15 - height}
                y2={15 + height}
                stroke="rgb(var(--c-faint))"
                strokeWidth={1.4}
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
                opacity={0.45}
              />
            )
          })}
        </svg>
        <div
          className="pointer-events-none absolute inset-y-0 border-x-2 border-audioaccent bg-audioaccent/12"
          style={{
            left: `${startRatio * 100}%`,
            width: `${Math.max(0.6, (endRatio - startRatio) * 100)}%`
          }}
        />
        <div
          className="pointer-events-none absolute inset-y-0 w-[1.5px] bg-accent"
          style={{ left: `${clamp((currentTime / safeDuration) * 100, 0, 100)}%` }}
        />
      </div>

      <div className="mt-1.5 flex items-center justify-between font-mono text-[10px] text-faint">
        <span>{formatDuration(safeDuration * 1000)}</span>
        <span className={trim ? 'font-semibold text-audioaccent' : ''}>
          {trim ? t('Trimmed') : t('Full track')}
        </span>
        <span>{formatSeconds(viewSpan)}</span>
      </div>
    </div>
  )
}
