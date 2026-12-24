import { protocol } from 'electron'
import { randomUUID } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { Readable } from 'node:stream'
import log from 'electron-log/main'

const tokens = new Map<string, string>()
const MAX_TOKENS = 120

export function registerMediaSchemePrivileges(): void {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: 'ps-media',
      privileges: {
        standard: true,
        secure: true,
        supportFetchAPI: true,
        stream: true,
        bypassCSP: false
      }
    }
  ])
}

/** Registers a local preview file and returns an opaque URL for the renderer. */
export function createMediaUrl(filePath: string): string {
  const token = randomUUID().replace(/-/g, '')
  tokens.set(token, filePath)
  while (tokens.size > MAX_TOKENS) {
    const oldest = tokens.keys().next().value
    if (!oldest) break
    tokens.delete(oldest)
  }
  return `ps-media://audio/${token}`
}

/** Parses a single RFC 7233 byte range (inclusive [start, end]). */
export function parseRangeHeader(
  range: string | null,
  total: number
): { start: number; end: number } | 'invalid' | 'unsatisfiable' | null {
  if (!range) return null
  if (!Number.isSafeInteger(total) || total < 0) return 'invalid'
  const match = /^bytes=(\d*)-(\d*)$/i.exec(range)
  if (!match) return 'invalid'
  const [, startRaw, endRaw] = match
  if (!startRaw && !endRaw) return 'invalid'

  if (!startRaw) {
    // Suffix-byte-range-spec: "bytes=-500" means the LAST 500 bytes.
    const suffixLength = Number(endRaw)
    if (!Number.isSafeInteger(suffixLength) || suffixLength <= 0 || total === 0) {
      return 'unsatisfiable'
    }
    return { start: Math.max(0, total - suffixLength), end: total - 1 }
  }

  const start = Number(startRaw)
  if (!Number.isSafeInteger(start) || start >= total) return 'unsatisfiable'
  const end = endRaw ? Math.min(Number(endRaw), total - 1) : total - 1
  if (!Number.isSafeInteger(end) || start > end) return 'unsatisfiable'
  return { start, end }
}

function toWebStream(
  filePath: string,
  start: number,
  end: number
): ReadableStream<Uint8Array> {
  return Readable.toWeb(createReadStream(filePath, { start, end })) as ReadableStream<Uint8Array>
}

export function registerMediaProtocol(): void {
  protocol.handle('ps-media', async (request) => {
    try {
      const url = new URL(request.url)
      const token = url.pathname.replace(/^\//, '')
      const filePath = tokens.get(token)
      if (!filePath || url.host !== 'audio') {
        return new Response('Not found', { status: 404 })
      }
      const fileStat = await stat(filePath)
      const total = fileStat.size
      const commonHeaders = {
        'Content-Type': 'audio/mpeg',
        'Accept-Ranges': 'bytes',
        'Cache-Control': 'no-store'
      }
      if (total === 0) {
        return new Response(new Uint8Array(0), {
          status: 200,
          headers: { ...commonHeaders, 'Content-Length': '0' }
        })
      }
      const range = parseRangeHeader(request.headers.get('range'), total)
      if (range === 'invalid' || range === 'unsatisfiable') {
        return new Response(
          range === 'invalid' ? 'Invalid range' : 'Range not satisfiable',
          {
            status: 416,
            headers: { 'Content-Range': `bytes */${total}` }
          }
        )
      }
      if (range) {
        const length = range.end - range.start + 1
        return new Response(toWebStream(filePath, range.start, range.end), {
          status: 206,
          headers: {
            ...commonHeaders,
            'Content-Range': `bytes ${range.start}-${range.end}/${total}`,
            'Content-Length': String(length)
          }
        })
      }
      return new Response(toWebStream(filePath, 0, total - 1), {
        status: 200,
        headers: { ...commonHeaders, 'Content-Length': String(total) }
      })
    } catch (error) {
      log.warn('Media protocol error', error)
      return new Response('Media unavailable', { status: 500 })
    }
  })
}
