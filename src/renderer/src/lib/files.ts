import type { DragEvent } from 'react'
import { AUDIO_INPUT_EXTENSIONS, IMAGE_INPUT_EXTENSIONS } from '../../../shared/constants'

function extensionOf(fileName: string): string {
  const index = fileName.lastIndexOf('.')
  return index >= 0 ? fileName.slice(index + 1).toLowerCase() : ''
}

export function droppedFilePaths(
  event: DragEvent<HTMLElement>,
  kind: 'image' | 'audio'
): string[] {
  const allowed = new Set<string>(
    kind === 'image' ? [...IMAGE_INPUT_EXTENSIONS] : [...AUDIO_INPUT_EXTENSIONS]
  )
  const files = Array.from(event.dataTransfer?.files ?? [])
  return files
    .filter((file) => {
      const extension = extensionOf(file.name)
      return allowed.has(extension) || extension === ''
    })
    .map((file) => window.pixelsound.system.getPathForFile(file))
    .filter(Boolean)
}

export function hasFileDrag(event: DragEvent<HTMLElement>): boolean {
  return Array.from(event.dataTransfer?.types ?? []).includes('Files')
}

export function fileName(filePath: string): string {
  const normalized = filePath.replace(/\\/g, '/')
  return normalized.slice(normalized.lastIndexOf('/') + 1)
}

export function fileNameStem(filePath: string): string {
  const name = fileName(filePath)
  const index = name.lastIndexOf('.')
  return index > 0 ? name.slice(0, index) : name
}
