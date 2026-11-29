import { protocol } from 'electron'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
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

export function registerMediaProtocol(): void {
  protocol.handle('ps-media', async (request) => {
    try {
      const url = new URL(request.url)
      const token = url.pathname.replace(/^\//, '')
      const filePath = tokens.get(token)
      if (!filePath || url.host !== 'audio') {
        return new Response('Not found', { status: 404 })
      }
      const data = await readFile(filePath)
      const total = data.length
      const range = request.headers.get('range')
      const commonHeaders = {
        'Content-Type': 'audio/mpeg',
        'Accept-Ranges': 'bytes',
        'Cache-Control': 'no-store'
      }
      if (range) {
        const match = /bytes=(\d*)-(\d*)/.exec(range)
        if (!match) return new Response('Invalid range', { status: 416 })
        const start = match[1] ? Number(match[1]) : 0
        const end = match[2] ? Math.min(Number(match[2]), total - 1) : total - 1
        if (!Number.isFinite(start) || start > end || start >= total) {
          return new Response('Range not satisfiable', {
            status: 416,
            headers: { 'Content-Range': `bytes */${total}` }
          })
        }
        const chunk = new Uint8Array(data.subarray(start, end + 1))
        return new Response(chunk, {
          status: 206,
          headers: {
            ...commonHeaders,
            'Content-Range': `bytes ${start}-${end}/${total}`,
            'Content-Length': String(chunk.length)
          }
        })
      }
      return new Response(new Uint8Array(data), {
        status: 200,
        headers: { ...commonHeaders, 'Content-Length': String(total) }
      })
    } catch (error) {
      log.warn('Media protocol error', error)
      return new Response('Media unavailable', { status: 500 })
    }
  })
}
