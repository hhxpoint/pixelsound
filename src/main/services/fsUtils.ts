import { rename } from 'node:fs/promises'

/** Transient Windows errors that resolve once AV/indexers release the file. */
const TRANSIENT_RENAME_CODES = new Set(['EPERM', 'EACCES', 'EBUSY'])
const RENAME_RETRIES = 5
const RENAME_RETRY_DELAY_MS = 50

export async function renameWithRetry(from: string, to: string): Promise<void> {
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
