import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import path from 'node:path'
import log from 'electron-log/main'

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
  await rename(tmp, filePath)
}
