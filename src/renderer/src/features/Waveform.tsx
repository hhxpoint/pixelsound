import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { AudioTrim } from '@shared/types'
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
const BAR_COUNT = 300

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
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
  const gradientId = useId().replace(/:/g, '')
  const containerRef = useRef<HTMLDivElement>(null)
  const [dragSide, setDragSide] = useState<'start' | 'end' | null>(null)
  const safeDuration = Math.max(0.01, duration)

  const bars = useMemo(() => {
    if (!peaks.length) return []
    const bucketSize = Math.max(1, Math.floor(peaks.length / BAR_COUNT))
    const result: number[] = []
    for (let bucket = 0; bucket < BAR_COUNT; bucket += 1) {
      let max = 0
      const from = bucket * bucketSize
      const to = Math.min(peaks.length, from + bucketSize)
      for (let index = from; index < to; index += 1) max = Math.max(max, peaks[index] ?? 0)
      result.push(max)
    }
    return result
  }, [peaks])

  const start = trim ? clamp(trim.start, 0, safeDuration) : 0
  const end = trim ? clamp(trim.end, start + MIN_TRIM, safeDuration) : safeDuration
  const startPct = (start / safeDuration) * 100
  const endPct = (end / safeDuration) * 100
  const playPct = clamp((currentTime / safeDuration) * 100, 0, 100)

  useEffect(() => {
    if (!dragSide) return
    const move = (event: PointerEvent) => {
      const rect = containerRef.current?.getBoundingClientRect()
      if (!rect) return
      const ratio = clamp((event.clientX - rect.left) / rect.width, 0, 1)
      const seconds = ratio * safeDuration
      if (dragSide === 'start') {
        const nextStart = Math.min(seconds, (trim?.end ?? safeDuration) - MIN_TRIM)
        onTrimChange({ start: clamp(nextStart, 0, safeDuration - MIN_TRIM), end })
      } else {
        const nextEnd = Math.max(seconds, (trim?.start ?? 0) + MIN_TRIM)
        onTrimChange({ start, end: clamp(nextEnd, MIN_TRIM, safeDuration) })
      }
    }
    const up = () => setDragSide(null)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
  }, [dragSide, trim, safeDuration, end, start, onTrimChange])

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
    const ratio = clamp((event.clientX - rect.left) / rect.width, 0, 1)
    onSeek(ratio * safeDuration)
  }

  return (
    <div>
      <div
        ref={containerRef}
        data-testid="waveform"
        onPointerDown={handleSeek}
        className={cn(
          'relative h-[128px] select-none overflow-hidden rounded-xl border border-line/70 bg-[linear-gradient(180deg,rgb(var(--c-sunken)),rgb(var(--c-canvas)))]',
          disabled ? 'opacity-50' : 'cursor-crosshair'
        )}
      >
        <div className="absolute inset-0 opacity-[0.14] dot-grid" />
        <svg
          viewBox="0 0 1000 120"
          preserveAspectRatio="none"
          className="absolute inset-0 h-full w-full"
        >
          <defs>
            <linearGradient id={gradientId} x1="0" y1="60" x2="0" y2="120" gradientUnits="userSpaceOnUse">
              <stop stopColor="rgb(var(--c-audio))" stopOpacity="0.95" />
              <stop offset="0.55" stopColor="rgb(var(--c-audio))" stopOpacity="0.6" />
              <stop offset="1" stopColor="rgb(var(--c-audio))" stopOpacity="0.22" />
            </linearGradient>
          </defs>
          {bars.map((amplitude, index) => {
            const x = (index / bars.length) * 1000 + 1.4
            const height = Math.max(1.6, amplitude * 52)
            return (
              <line
                key={index}
                x1={x}
                x2={x}
                y1={60 - height}
                y2={60 + height}
                stroke={`url(#${gradientId})`}
                strokeWidth={2.2}
                strokeLinecap="round"
                opacity={0.52 + amplitude * 0.48}
              />
            )
          })}
          <line x1="0" x2="1000" y1="60" y2="60" stroke="rgb(255 255 255 / 0.055)" strokeWidth="1" />
        </svg>

        <div
          className="pointer-events-none absolute inset-y-0 left-0 bg-[#04050a]/65 backdrop-blur-[0.5px]"
          style={{ width: `${startPct}%` }}
        />
        <div
          className="pointer-events-none absolute inset-y-0 right-0 bg-[#04050a]/65 backdrop-blur-[0.5px]"
          style={{ width: `${100 - endPct}%` }}
        />
        <div
          className="pointer-events-none absolute inset-y-0 border-y border-audioaccent/45 bg-audioaccent/[0.045]"
          style={{ left: `${startPct}%`, width: `${endPct - startPct}%` }}
        />

        <div
          className="absolute inset-y-0 w-px bg-white/85 shadow-[0_0_10px_rgba(255,255,255,0.45)]"
          style={{ left: `${playPct}%` }}
        >
          <span className="absolute -top-0.5 left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-white" />
        </div>

        <div
          data-trim-handle
          onPointerDown={beginDrag('start')}
          className="group absolute inset-y-0 z-10 w-3 -translate-x-1/2 cursor-ew-resize"
          style={{ left: `${startPct}%` }}
        >
          <div className="absolute inset-y-0 left-1/2 w-[2px] -translate-x-1/2 bg-audioaccent shadow-[0_0_12px_rgb(var(--c-audio)/0.4)]" />
          <div className="absolute top-1/2 left-1/2 flex h-9 w-[9px] -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center gap-[2px] rounded-[4px] border border-white/20 bg-audioaccent shadow-md">
            <span className="h-2.5 w-px bg-black/30" />
          </div>
        </div>

        <div
          data-trim-handle
          onPointerDown={beginDrag('end')}
          className="group absolute inset-y-0 z-10 w-3 -translate-x-1/2 cursor-ew-resize"
          style={{ left: `${endPct}%` }}
        >
          <div className="absolute inset-y-0 left-1/2 w-[2px] -translate-x-1/2 bg-audioaccent shadow-[0_0_12px_rgb(var(--c-audio)/0.4)]" />
          <div className="absolute top-1/2 left-1/2 flex h-9 w-[9px] -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center gap-[2px] rounded-[4px] border border-white/20 bg-audioaccent shadow-md">
            <span className="h-2.5 w-px bg-black/30" />
          </div>
        </div>

        {!trim ? (
          <div className="pointer-events-none absolute right-2.5 top-2 rounded bg-black/35 px-1.5 py-0.5 text-[8px] text-white/45 backdrop-blur">
            FULL
          </div>
        ) : null}
      </div>
      <div className="mt-2 flex items-center justify-between font-mono text-[8.5px] text-faint">
        <span>0:00</span>
        <span className="text-audioaccent/80">
          {trim ? 'TRIMMED' : 'FULL TRACK'}
        </span>
        <span>
          {Math.floor(safeDuration / 60)}:{String(Math.floor(safeDuration % 60)).padStart(2, '0')}
        </span>
      </div>
    </div>
  )
}
