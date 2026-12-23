import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import path from 'node:path'
import log from 'electron-log/main'

/** Transient Windows errors that resolve once AV/indexers release the file. */
const TRANSIENT_RENAME_CODES = new Set(['EPERM', 'EACCES', 'EBUSY'])
const RENAME_RETRIES = 5
const RENAME_RETRY_DELAY_MS = 50

async function renameWithRetry(from: string, to: string): Promise<void> {
  let lastError: unknown = null
  for (let attempt = 0; attempt < RENAME_RETRIES; attempt += 1) {
    try {
      await rename(from, to)
      return
    } catch (error) {
      lastError = error
      const code = (error as NodeJS.ErrnoException).code
      if (!code || !TRANSIENT_RENAME_CODES.has(code)) throw error
      await new Promise((resolve) => setTimeout(resolve, RENAME_RETRY_DELAY_MS * (attempt + 1)))
    }
  }
  throw lastError
}

export async function readJson<T>(filePath: string): Promise<T | null> {
  try {
    const raw = await readFile(filePath, 'utf8')
    return JSON.parse(raw) as T
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code
    if (code === 'ENOENT') return null
    log.warn(`Cannot read ${filePath}`, error)
    try {
      await rename(filePath, `${filePath}.corrupt-${Date.now()}`)
    } catch {
      /* best-effort quarantine of corrupt data */
    }
    return null
  }
}

export async function writeJsonAtomic(filePath: string, data: unknown): Promise<void> {
  await mkdir(path.dirname(filePath), { recursive: true })
  const tmp = `${filePath}.tmp-${process.pid}`
  await writeFile(tmp, `${JSON.stringify(data, null, 2)}\n`, 'utf8')
  // Windows: antivirus/indexer handles can briefly hold the destination and
  // make the rename fail with EPERM/EACCES/EBUSY. Retry those; anything else
  // is a real error.
  await renameWithRetry(tmp, filePath)
}
