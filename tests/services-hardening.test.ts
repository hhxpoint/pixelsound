import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import type { HistoryEntry } from '../src/shared/types'
import { DEFAULT_IMAGE_RECIPE } from '../src/shared/constants'

const diskControl = { failRename: false }

vi.mock('../src/main/services/fsUtils', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/main/services/fsUtils')>()
  return {
    ...actual,
    renameWithRetry: async (from: string, to: string) => {
      if (diskControl.failRename) {
        const error = new Error('ENOSPC: simulated disk full') as NodeJS.ErrnoException
        error.code = 'ENOSPC'
        throw error
      }
      return actual.renameWithRetry(from, to)
    }
  }
})

import { SettingsStore } from '../src/main/services/settings'
import { HistoryStore, isHistoryEntry } from '../src/main/services/history'
import { PresetStore } from '../src/main/services/presets'
import { parseRangeHeader } from '../src/main/mediaProtocol'

let dir = ''

beforeEach(async () => {
  diskControl.failRename = false
  dir = await mkdtemp(path.join(tmpdir(), 'ps-hardening-'))
})

afterEach(async () => {
  diskControl.failRename = false
  await rm(dir, { recursive: true, force: true })
})

function validEntry(id: string): HistoryEntry {
  return {
    id,
    kind: 'image',
    sourceName: `${id}.jpg`,
    sourcePath: `D:/src/${id}.jpg`,
    outputPath: `D:/out/${id}.webp`,
    format: 'webp',
    detail: 'WebP · Q88',
    outputSize: 1234,
    finishedAt: 1700000000000,
    status: 'completed',
    error: null
  }
}

describe('SettingsStore transactional persistence', () => {
  it('rejects failed writes, keeps committed state, notifies nobody, and recovers next write', async () => {
    const store = new SettingsStore()
    await store.init(dir)
    const listener = vi.fn()
    store.onChange(listener)

    const before = store.get()
    diskControl.failRename = true
    await expect(store.update({ theme: 'light', imageConcurrency: 5 })).rejects.toThrow('ENOSPC')
    expect(store.get()).toEqual(before)
    expect(listener).not.toHaveBeenCalled()
    const filesAfterFailure = await readdir(dir)
    expect(filesAfterFailure).not.toContain('settings.json')
    expect(filesAfterFailure.filter((name) => name.includes('.tmp-'))).toEqual([])

    // Write chain must not be poisoned by the failed write.
    diskControl.failRename = false
    const next = await store.update({ theme: 'light' })
    expect(next.theme).toBe('light')
    expect(store.get().theme).toBe('light')
    expect(listener).toHaveBeenCalledTimes(1)

    const files = await readdir(dir)
    expect(files.filter((name) => name.includes('.tmp-'))).toEqual([])
  })

  it('merges rapid concurrent updates without dropping earlier patches', async () => {
    const store = new SettingsStore()
    await store.init(dir)
    const [a, b, c] = await Promise.all([
      store.update({ theme: 'light' }),
      store.update({ language: 'zh' }),
      store.update({ imageConcurrency: 4 })
    ])
    expect(a.theme).toBe('light')
    expect(b.language).toBe('zh')
    expect(c).toMatchObject({ theme: 'light', language: 'zh', imageConcurrency: 4 })
    const onDisk = JSON.parse(await readFile(path.join(dir, 'settings.json'), 'utf8'))
    expect(onDisk).toMatchObject({ theme: 'light', language: 'zh', imageConcurrency: 4 })
  })

  it('rejects malformed patches and resets to defaults', async () => {
    const store = new SettingsStore()
    await store.init(dir)
    await expect(store.update(null as never)).rejects.toThrow('Invalid settings patch')
    await expect(store.update([] as never)).rejects.toThrow('Invalid settings patch')
    await store.update({ theme: 'light', notifications: false })
    const reset = await store.reset()
    expect(reset.theme).toBe('dark')
    expect(reset.notifications).toBe(true)
  })
})

describe('HistoryStore validation and atomicity', () => {
  it('validates every field of a history entry strictly', () => {
    const base = validEntry('h1')
    expect(isHistoryEntry(base)).toBe(true)
    expect(isHistoryEntry({ ...base, kind: 'video' })).toBe(false)
    expect(isHistoryEntry({ ...base, status: 'queued' })).toBe(false)
    expect(isHistoryEntry({ ...base, finishedAt: Number.NaN })).toBe(false)
    expect(isHistoryEntry({ ...base, outputSize: '123' })).toBe(false)
    expect(isHistoryEntry({ ...base, id: '' })).toBe(false)
    expect(isHistoryEntry(null)).toBe(false)
    expect(isHistoryEntry([])).toBe(false)
  })

  it('filters invalid entries on load and propagates write failures without notifying', async () => {
    await writeFile(
      path.join(dir, 'history.json'),
      JSON.stringify([validEntry('ok'), { id: 'broken' }, 42, null])
    )
    const store = new HistoryStore()
    await store.init(dir)
    expect(store.list().map((entry) => entry.id)).toEqual(['ok'])

    const listener = vi.fn()
    store.onChange(listener)
    diskControl.failRename = true
    await expect(store.add(validEntry('h2'))).rejects.toThrow('ENOSPC')
    await expect(store.clear()).rejects.toThrow('ENOSPC')
    expect(store.list().map((entry) => entry.id)).toEqual(['ok'])
    expect(listener).not.toHaveBeenCalled()

    diskControl.failRename = false
    await store.add(validEntry('h2'))
    expect(store.list().map((entry) => entry.id)).toEqual(['h2', 'ok'])
  })
})

describe('PresetStore persistence and limits', () => {
  it('persists, reloads, updates and removes presets', async () => {
    const store = new PresetStore()
    await store.init(dir)
    const listener = vi.fn()
    store.onChange(listener)

    const saved = await store.saveImage({ name: 'Film look', recipe: DEFAULT_IMAGE_RECIPE })
    expect(saved.image).toHaveLength(1)
    const id = saved.image[0].id

    const reloaded = new PresetStore()
    await reloaded.init(dir)
    expect(reloaded.list().image).toHaveLength(1)
    expect(reloaded.list().image[0].recipe.output.format).toBe(DEFAULT_IMAGE_RECIPE.output.format)

    const updated = await store.saveImage({
      id,
      name: 'Film look 2',
      recipe: { ...DEFAULT_IMAGE_RECIPE, adjust: { ...DEFAULT_IMAGE_RECIPE.adjust, contrast: 20 } }
    })
    expect(updated.image).toHaveLength(1)
    expect(updated.image[0].id).toBe(id)
    expect(updated.image[0].name).toBe('Film look 2')
    expect(updated.image[0].recipe.adjust.contrast).toBe(20)
    expect(listener).toHaveBeenCalledTimes(2)

    const afterRemove = await store.remove('image', id)
    expect(afterRemove.image).toEqual([])
    await expect(store.remove('bad' as never, id)).rejects.toThrow('Invalid preset kind')
    await expect(store.remove('image', '')).rejects.toThrow('Invalid preset id')
  })

  it('validates preset input before staging and rolls back failed disk writes', async () => {
    const store = new PresetStore()
    await store.init(dir)
    const listener = vi.fn()
    store.onChange(listener)

    await expect(store.saveImage({ name: 'Bad', recipe: { format: 'exe' } as never })).rejects.toThrow()
    expect(store.list().image).toEqual([])
    expect(listener).not.toHaveBeenCalled()

    diskControl.failRename = true
    await expect(
      store.saveImage({ name: 'Unsaved', recipe: DEFAULT_IMAGE_RECIPE })
    ).rejects.toThrow('ENOSPC')
    expect(store.list().image).toEqual([])
    expect(listener).not.toHaveBeenCalled()
    expect(await readdir(dir)).not.toContain('presets.json')

    diskControl.failRename = false
    const ok = await store.saveImage({ name: 'Saved', recipe: DEFAULT_IMAGE_RECIPE })
    expect(ok.image).toHaveLength(1)
  })

  it('tolerates partially corrupted presets.json entries on init', async () => {
    await writeFile(
      path.join(dir, 'presets.json'),
      JSON.stringify({
        image: [{ id: 'x', name: 'Broken', recipe: { output: { format: 'exe' } } }],
        audio: 'not-an-array'
      })
    )
    const store = new PresetStore()
    await store.init(dir)
    expect(store.list()).toEqual({ image: [], audio: [] })
  })
})

describe('RFC 7233 byte range edge cases', () => {
  it('handles suffix ranges, open-ended ranges and clamps past EOF', () => {
    expect(parseRangeHeader('bytes=-500', 1000)).toEqual({ start: 500, end: 999 })
    expect(parseRangeHeader('bytes=-5000', 1000)).toEqual({ start: 0, end: 999 })
    expect(parseRangeHeader('bytes=0-999999', 1000)).toEqual({ start: 0, end: 999 })
    expect(parseRangeHeader('BYTES=10-20', 100)).toEqual({ start: 10, end: 20 })
  })

  it('rejects multi-range, malformed, negative and out-of-bounds ranges', () => {
    expect(parseRangeHeader('bytes=0-10,20-30', 100)).toBe('invalid')
    expect(parseRangeHeader('bytes=-', 100)).toBe('invalid')
    expect(parseRangeHeader('bytes=abc-def', 100)).toBe('invalid')
    expect(parseRangeHeader('bytes=-1-5', 100)).toBe('invalid')
    expect(parseRangeHeader('bytes=0-5\n', 100)).toBe('invalid')
    expect(parseRangeHeader('bytes=-0', 100)).toBe('unsatisfiable')
    expect(parseRangeHeader('bytes=-100', 0)).toBe('unsatisfiable')
    expect(parseRangeHeader('bytes=100-', 100)).toBe('unsatisfiable')
    expect(parseRangeHeader('bytes=99999999999999999999-', 100)).toBe('unsatisfiable')
    expect(parseRangeHeader('bytes=0-99999999999999999999', 100)).toEqual({ start: 0, end: 99 })
    expect(parseRangeHeader(null, 100)).toBeNull()
    expect(parseRangeHeader('bytes=0-1', -1)).toBe('invalid')
  })
})
