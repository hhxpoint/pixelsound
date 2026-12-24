import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises'
import path from 'node:path'
import log from 'electron-log/main'
import { renameWithRetry } from './fsUtils'

let tmpSequence = 0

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
  tmpSequence += 1
  const tmp = `${filePath}.tmp-${process.pid}-${tmpSequence}`
  try {
    await writeFile(tmp, `${JSON.stringify(data, null, 2)}\n`, 'utf8')
    // Windows: antivirus/indexer handles can briefly hold the destination and
    // make the rename fail with EPERM/EACCES/EBUSY. Retry those; anything else
    // is a real error.
    await renameWithRetry(tmp, filePath)
  } catch (error) {
    await unlink(tmp).catch(() => undefined)
    throw error
  }
}
