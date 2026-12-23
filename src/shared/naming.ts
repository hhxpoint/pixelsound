export interface PatternContext {
  name: string
  format: string
  index?: number
  width?: number
  height?: number
  now?: Date
}

const pad = (value: number, size = 2): string => String(value).padStart(size, '0')

/** Removes characters that are illegal in Windows file names. */
export function sanitizeFileStem(input: string): string {
  const cleaned = input
    // Control characters are illegal in Windows file names and are the point
    // of this expression, so the no-control-regex rule does not apply here.
    // eslint-disable-next-line no-control-regex
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '')
    .replace(/\s+/g, ' ')
    .replace(/^[.\s]+|[.\s]+$/g, '')
    .slice(0, 150)
  return cleaned || 'untitled'
}

export function expandPattern(pattern: string, context: PatternContext): string {
  const now = context.now ?? new Date()
  const date = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
  const time = `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`
  const values: Record<string, string> = {
    name: context.name,
    format: context.format,
    index: String(context.index ?? 1),
    date,
    time,
    width: context.width ? String(context.width) : '',
    height: context.height ? String(context.height) : ''
  }
  const expanded = pattern.replace(/\{(\w+)\}/g, (token, key: string) => {
    return key.toLowerCase() in values ? values[key.toLowerCase()] : token
  })
  return sanitizeFileStem(expanded)
}

/** Collision-safe candidate name: photo.webp, photo-1.webp, photo-2.webp ... */
export function collisionName(stem: string, index: number, ext: string): string {
  return index === 0 ? `${stem}.${ext}` : `${stem}-${index}.${ext}`
}

export function extensionFor(format: string): string {
  const map: Record<string, string> = {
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
  return map[format.toLowerCase()] ?? format.toLowerCase()
}

export function stemOf(fileName: string): string {
  const idx = fileName.lastIndexOf('.')
  return idx > 0 ? fileName.slice(0, idx) : fileName
}

export function baseName(filePath: string): string {
  const normalized = filePath.replace(/\\/g, '/')
  return normalized.slice(normalized.lastIndexOf('/') + 1)
}
