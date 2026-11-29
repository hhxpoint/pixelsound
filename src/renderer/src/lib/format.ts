export function formatBytes(bytes: number | null | undefined): string {
  if (!bytes || bytes < 0) return '—'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let value = bytes
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit += 1
  }
  const precision = value >= 100 || unit === 0 ? 0 : value >= 10 ? 1 : 2
  return `${value.toFixed(precision)} ${units[unit]}`
}

export function formatDuration(milliseconds: number | null | undefined): string {
  if (milliseconds === null || milliseconds === undefined || !Number.isFinite(milliseconds)) {
    return '—'
  }
  const total = Math.max(0, Math.round(milliseconds / 1000))
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const seconds = total % 60
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
  }
  return `${minutes}:${String(seconds).padStart(2, '0')}`
}

export function formatSeconds(seconds: number): string {
  return `${seconds.toFixed(seconds < 10 ? 2 : 1)}s`
}

export function formatRelativeTime(timestamp: number, locale: 'zh' | 'en'): string {
  const delta = timestamp - Date.now()
  const abs = Math.abs(delta)
  const formatter = new Intl.RelativeTimeFormat(locale === 'zh' ? 'zh-CN' : 'en', {
    numeric: 'auto'
  })
  const minute = 60_000
  const hour = 3_600_000
  const day = 86_400_000
  if (abs < minute) return formatter.format(Math.round(delta / 1000), 'second')
  if (abs < hour) return formatter.format(Math.round(delta / minute), 'minute')
  if (abs < day) return formatter.format(Math.round(delta / hour), 'hour')
  if (abs < day * 30) return formatter.format(Math.round(delta / day), 'day')
  return new Date(timestamp).toLocaleDateString(locale === 'zh' ? 'zh-CN' : 'en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  })
}

export function shortPath(filePath: string): string {
  if (!filePath) return '—'
  const normalized = filePath.replace(/\\/g, '/')
  const segments = normalized.split('/').filter(Boolean)
  if (segments.length <= 2) return filePath
  return `…/${segments.slice(-2).join('/')}`
}

export function stripIpcError(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error)
  const cleaned = raw
    .replace(/^Error invoking remote method '[^']+':\s*/i, '')
    .replace(/^Error:\s*/i, '')
    .trim()
  return cleaned.length > 240 ? `${cleaned.slice(0, 240)}…` : cleaned
}

export function plural(
  count: number,
  singular: string,
  pluralForm: string
): string {
  return count === 1 ? singular : pluralForm
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}
