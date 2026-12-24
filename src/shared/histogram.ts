export interface HistogramData {
  r: number[]
  g: number[]
  b: number[]
  /** Normalized 0..1 per bin after peak normalization. */
  bins: number
}

/**
 * Computes RGB channel histograms from straight-alpha RGBA bytes.
 * Fully transparent pixels are ignored; partially transparent pixels are weighted by alpha.
 */
export function computeHistogram(
  rgba: ArrayLike<number>,
  bins = 64
): HistogramData {
  const binCount = Math.max(8, Math.min(256, Math.floor(bins) || 64))
  const r = new Array<number>(binCount).fill(0)
  const g = new Array<number>(binCount).fill(0)
  const b = new Array<number>(binCount).fill(0)
  let maxCount = 0

  for (let i = 0; i + 3 < rgba.length; i += 4) {
    const alpha = rgba[i + 3] / 255
    if (alpha <= 0.0039) continue
    const ri = Math.min(binCount - 1, Math.floor((rgba[i] / 256) * binCount))
    const gi = Math.min(binCount - 1, Math.floor((rgba[i + 1] / 256) * binCount))
    const bi = Math.min(binCount - 1, Math.floor((rgba[i + 2] / 256) * binCount))
    r[ri] += alpha
    g[gi] += alpha
    b[bi] += alpha
    if (r[ri] > maxCount) maxCount = r[ri]
    if (g[gi] > maxCount) maxCount = g[gi]
    if (b[bi] > maxCount) maxCount = b[bi]
  }

  return {
    r: r.map((value) => (maxCount > 0 ? value / maxCount : 0)),
    g: g.map((value) => (maxCount > 0 ? value / maxCount : 0)),
    b: b.map((value) => (maxCount > 0 ? value / maxCount : 0)),
    bins: binCount
  }
}

/** Builds a smooth closed SVG path in a width×height box for a normalized channel. */
export function histogramAreaPath(values: readonly number[], width: number, height: number): string {
  if (!values.length) return ''
  const stepX = width / values.length
  const points = values.map((value, index) => ({
    x: index * stepX + stepX / 2,
    y: height - Math.max(0, Math.min(1, value)) * height * 0.96
  }))
  const first = points[0]
  let d = `M0 ${height.toFixed(2)} L${(first.x - stepX / 2).toFixed(2)} ${first.y.toFixed(2)}`
  for (let i = 0; i < points.length; i += 1) {
    const current = points[i]
    const prev = points[i - 1] ?? current
    const midX = (prev.x + current.x) / 2
    const midY = (prev.y + current.y) / 2
    d += ` Q${prev.x.toFixed(2)} ${prev.y.toFixed(2)} ${midX.toFixed(2)} ${midY.toFixed(2)}`
  }
  const last = points[points.length - 1]
  d += ` L${width.toFixed(2)} ${last.y.toFixed(2)} L${width.toFixed(2)} ${height.toFixed(2)} Z`
  return d
}
