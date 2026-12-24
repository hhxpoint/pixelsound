export interface PatternContext {
  name: string
  format: string
  index?: number
  width?: number
  height?: number
  now?: Date
}

const pad = (value: number, size = 2): string => String(value).padStart(size, '0')

const WINDOWS_RESERVED_BASENAME =
  /^(con|prn|aux|nul|clock\$|conin\$|conout\$|com[1-9]|lpt[1-9])$/i

/** Removes characters that are illegal in Windows file names. */
export function sanitizeFileStem(input: unknown): string {
  if (typeof input !== 'string') return 'untitled'
  const stripEdges = (value: string): string => value.replace(/^[.\s]+|[.\s]+$/g, '')
  const cleaned = stripEdges(
    input
      // Control characters are illegal in Windows file names and are the point
      // of this expression, so the no-control-regex rule does not apply here.
      // eslint-disable-next-line no-control-regex
      .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '')
      .replace(/\s+/g, ' ')
  )
    .slice(0, 150)
    .trim()
  const withoutTrailingDots = cleaned.replace(/[. ]+$/g, '')
  if (!withoutTrailingDots) return 'untitled'
  const baseBeforeDot = withoutTrailingDots.split('.')[0]
  if (WINDOWS_RESERVED_BASENAME.test(baseBeforeDot)) return `_${withoutTrailingDots}`
  return withoutTrailingDots
}

export function expandPattern(pattern: string, context: PatternContext): string {
  const now = context.now instanceof Date && !Number.isNaN(context.now.getTime()) ? context.now : new Date()
  const date = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
  const time = `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`
  const values: Record<string, string> = {
    name: typeof context.name === 'string' ? context.name : '',
    format: typeof context.format === 'string' ? context.format : '',
    index: String(
      typeof context.index === 'number' && Number.isFinite(context.index) && context.index > 0
        ? Math.floor(context.index)
        : 1
    ),
    date,
    time,
    width: context.width && Number.isFinite(context.width) ? String(context.width) : '',
    height: context.height && Number.isFinite(context.height) ? String(context.height) : ''
  }
  const source = typeof pattern === 'string' && pattern.trim() ? pattern : '{name}'
  const expanded = source.replace(/\{(\w+)\}/g, (token, key: string) => {
    const normalized = key.toLowerCase()
    return Object.prototype.hasOwnProperty.call(values, normalized)
      ? values[normalized]
      : token
  })
  return sanitizeFileStem(expanded)
}

/** Collision-safe candidate name: photo.webp, photo-1.webp, photo-2.webp ... */
export function collisionName(stem: string, index: number, ext: string): string {
  return index === 0 ? `${stem}.${ext}` : `${stem}-${index}.${ext}`
}

const EXTENSION_MAP: Record<string, string> = {
  jpeg: 'jpg',
  jpg: 'jpg',
  png: 'png',
  webp: 'webp',
  avif: 'avif',
  tiff: 'tiff',
  tif: 'tiff',
  mp3: 'mp3',
  m4a: 'm4a',
  aac: 'm4a',
  wav: 'wav',
  flac: 'flac',
  ogg: 'ogg',
  opus: 'opus',
  aiff: 'aiff',
  aif: 'aiff'
}

export function extensionFor(format: string): string {
  const key = (typeof format === 'string' ? format : '').toLowerCase()
  if (Object.prototype.hasOwnProperty.call(EXTENSION_MAP, key)) {
    return EXTENSION_MAP[key]
  }
  return key.replace(/[^a-z0-9]/g, '').slice(0, 10) || 'bin'
}

export function stemOf(fileName: string): string {
  const safe = typeof fileName === 'string' ? fileName : ''
  const idx = safe.lastIndexOf('.')
  return idx > 0 ? safe.slice(0, idx) : safe
}

export function baseName(filePath: string): string {
  const normalized = (typeof filePath === 'string' ? filePath : '').replace(/\\/g, '/')
  return normalized.slice(normalized.lastIndexOf('/') + 1)
}
