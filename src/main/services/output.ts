import { access, mkdir } from 'node:fs/promises'
import path from 'node:path'
import { collisionName } from '../../shared/naming'
import type { AppSettings } from '../../shared/types'

export function createReservationSet(): Set<string> {
  return new Set<string>()
}

function keyOf(filePath: string): string {
  return path.resolve(filePath).toLowerCase()
}

export { keyOf }

export function chooseOutputDirectory(
  explicitDir: string | null,
  settings: AppSettings,
  sourcePath: string
): string {
  if (explicitDir && explicitDir.trim()) return path.resolve(explicitDir)
  if (settings.outputMode === 'custom' && settings.customOutputDir) {
    return path.resolve(settings.customOutputDir)
  }
  return path.dirname(path.resolve(sourcePath))
}

export async function allocateOutputPath(
  directory: string,
  stem: string,
  ext: string,
  reserved: Set<string>
): Promise<string> {
  await mkdir(directory, { recursive: true })
  for (let index = 0; index < 999; index += 1) {
    const candidate = path.join(directory, collisionName(stem, index, ext))
    if (reserved.has(keyOf(candidate))) continue
    try {
      await access(candidate)
    } catch {
      reserved.add(keyOf(candidate))
      return candidate
    }
  }
  throw new Error(`Could not find a free output name in ${directory}`)
}
