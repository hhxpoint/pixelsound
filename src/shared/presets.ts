import type { AudioOutputOptions, ImageRecipe, PresetSnapshot } from './types'
import { sanitizePresetName, validateAudioOptions, validateImageRecipe } from './validation'

export const MAX_CUSTOM_PRESETS = 50

export interface PresetStoreState {
  image: PresetSnapshot['image']
  audio: PresetSnapshot['audio']
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

/** Tolerantly restores persisted presets, dropping only malformed entries. */
export function parsePresetFile(raw: unknown): PresetStoreState {
  const result: PresetStoreState = { image: [], audio: [] }
  if (!isRecord(raw)) return result
  if (Array.isArray(raw.image)) {
    for (const item of raw.image.slice(0, MAX_CUSTOM_PRESETS)) {
      if (!isRecord(item) || typeof item.id !== 'string' || !item.id) continue
      if (result.image.some((entry) => entry.id === item.id)) continue
      try {
        result.image.push({
          id: item.id.slice(0, 80),
          name: sanitizePresetName(item.name),
          createdAt:
            typeof item.createdAt === 'number' && Number.isFinite(item.createdAt) ? item.createdAt : 0,
          updatedAt:
            typeof item.updatedAt === 'number' && Number.isFinite(item.updatedAt)
              ? item.updatedAt
              : typeof item.createdAt === 'number' && Number.isFinite(item.createdAt)
                ? item.createdAt
                : 0,
          recipe: validateImageRecipe(item.recipe as ImageRecipe)
        })
      } catch {
        // Skip individual preset whose recipe cannot be validated.
      }
    }
  }
  if (Array.isArray(raw.audio)) {
    for (const item of raw.audio.slice(0, MAX_CUSTOM_PRESETS)) {
      if (!isRecord(item) || typeof item.id !== 'string' || !item.id) continue
      if (result.audio.some((entry) => entry.id === item.id)) continue
      try {
        result.audio.push({
          id: item.id.slice(0, 80),
          name: sanitizePresetName(item.name),
          createdAt:
            typeof item.createdAt === 'number' && Number.isFinite(item.createdAt) ? item.createdAt : 0,
          updatedAt:
            typeof item.updatedAt === 'number' && Number.isFinite(item.updatedAt)
              ? item.updatedAt
              : typeof item.createdAt === 'number' && Number.isFinite(item.createdAt)
                ? item.createdAt
                : 0,
          options: validateAudioOptions(item.options as AudioOutputOptions)
        })
      } catch {
        // Skip individual preset whose options cannot be validated.
      }
    }
  }
  return result
}

export function buildImagePreset(
  input: { id?: string; name: unknown; recipe: ImageRecipe },
  existing: PresetSnapshot['image'],
  now = Date.now(),
  generateId: () => string
): PresetSnapshot['image'][number] {
  const id =
    typeof input.id === 'string' && input.id.trim() && input.id.length <= 80
      ? input.id
      : generateId()
  const previous = existing.find((entry) => entry.id === id)
  if (!previous && existing.length >= MAX_CUSTOM_PRESETS) {
    throw new Error(`You can save up to ${MAX_CUSTOM_PRESETS} custom presets`)
  }
  return {
    id,
    name: sanitizePresetName(input.name),
    createdAt: previous ? previous.createdAt : now,
    updatedAt: now,
    recipe: validateImageRecipe(input.recipe)
  }
}

export function buildAudioPreset(
  input: { id?: string; name: unknown; options: AudioOutputOptions },
  existing: PresetSnapshot['audio'],
  now = Date.now(),
  generateId: () => string
): PresetSnapshot['audio'][number] {
  const id =
    typeof input.id === 'string' && input.id.trim() && input.id.length <= 80
      ? input.id
      : generateId()
  const previous = existing.find((entry) => entry.id === id)
  if (!previous && existing.length >= MAX_CUSTOM_PRESETS) {
    throw new Error(`You can save up to ${MAX_CUSTOM_PRESETS} custom presets`)
  }
  return {
    id,
    name: sanitizePresetName(input.name),
    createdAt: previous ? previous.createdAt : now,
    updatedAt: now,
    options: validateAudioOptions(input.options)
  }
}
