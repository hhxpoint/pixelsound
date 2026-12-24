export interface WaveformWindow {
  /** Visible start in seconds. */
  start: number
  /** Visible end in seconds. */
  end: number
}

export function fullWaveformWindow(durationSec: number): WaveformWindow {
  const safe = Number.isFinite(durationSec) && durationSec > 0 ? durationSec : 0
  return { start: 0, end: safe }
}

export function clampWaveformWindow(
  window: WaveformWindow,
  durationSec: number,
  minSpanSec = 1
): WaveformWindow {
  const duration = Number.isFinite(durationSec) && durationSec > 0 ? durationSec : 0
  if (duration <= 0) return { start: 0, end: 0 }
  const minSpan = Math.min(Math.max(0.05, minSpanSec), duration)
  let span = window.end - window.start
  if (!Number.isFinite(span) || span < minSpan) span = minSpan
  span = Math.min(span, duration)
  let start = Number.isFinite(window.start) ? window.start : 0
  start = Math.max(0, Math.min(start, duration - span))
  return { start, end: start + span }
}

/** Zooms by factor (>1 zooms in, <1 zooms out) keeping anchorRatio fixed on screen. */
export function zoomWaveformWindow(
  window: WaveformWindow,
  durationSec: number,
  factor: number,
  anchorRatio = 0.5,
  minSpanSec = 1
): WaveformWindow {
  const duration = Number.isFinite(durationSec) && durationSec > 0 ? durationSec : 0
  if (duration <= 0 || !Number.isFinite(factor) || factor <= 0) return window
  const span = window.end - window.start
  const anchor = window.start + span * Math.max(0, Math.min(1, anchorRatio))
  const nextSpan = Math.min(duration, Math.max(Math.min(minSpanSec, duration), span / factor))
  const nextStart = anchor - nextSpan * Math.max(0, Math.min(1, anchorRatio))
  return clampWaveformWindow({ start: nextStart, end: nextStart + nextSpan }, duration, minSpanSec)
}

export function panWaveformWindow(
  window: WaveformWindow,
  durationSec: number,
  deltaSec: number
): WaveformWindow {
  if (!Number.isFinite(deltaSec)) return window
  return clampWaveformWindow(
    { start: window.start + deltaSec, end: window.end + deltaSec },
    durationSec
  )
}

/** Window relative to full duration [0..1], useful for drawing a minimap viewport box. */
export function windowFraction(
  window: WaveformWindow,
  durationSec: number
): { startRatio: number; endRatio: number } {
  if (!Number.isFinite(durationSec) || durationSec <= 0) return { startRatio: 0, endRatio: 1 }
  return {
    startRatio: Math.max(0, Math.min(1, window.start / durationSec)),
    endRatio: Math.max(0, Math.min(1, window.end / durationSec))
  }
}

/** Maps full-track peaks onto `barCount` bars covering only the visible window. */
export function visiblePeaks(
  peaks: readonly number[],
  durationSec: number,
  window: WaveformWindow,
  barCount: number
): number[] {
  const bars = Math.max(1, Math.floor(barCount))
  if (!peaks.length || durationSec <= 0 || window.end <= window.start) {
    return new Array<number>(bars).fill(0)
  }
  const span = window.end - window.start
  const result = new Array<number>(bars).fill(0)
  for (let bar = 0; bar < bars; bar += 1) {
    const t0 = window.start + (bar / bars) * span
    const t1 = window.start + ((bar + 1) / bars) * span
    const p0 = Math.floor((t0 / durationSec) * peaks.length)
    const p1 = Math.min(
      peaks.length - 1,
      Math.max(p0, Math.ceil((t1 / durationSec) * peaks.length) - 1)
    )
    let peak = 0
    for (let i = Math.max(0, p0); i <= p1; i += 1) {
      const value = peaks[i] ?? 0
      if (Number.isFinite(value) && value > peak) peak = value
    }
    result[bar] = Math.max(0, Math.min(1, peak))
  }
  return result
}

/** Evenly spaced timestamps in seconds covering the visible window inclusive. */
export function waveformRulerTicks(
  window: WaveformWindow,
  intervals = 5
): number[] {
  const count = Math.max(2, Math.min(12, Math.floor(intervals)))
  const ticks: number[] = []
  for (let i = 0; i <= count; i += 1) {
    ticks.push(window.start + ((window.end - window.start) * i) / count)
  }
  return ticks
}
