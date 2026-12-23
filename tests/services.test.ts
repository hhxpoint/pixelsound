import { describe, expect, it } from 'vitest'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { mapWithConcurrency, settleWithConcurrency } from '../src/shared/concurrency'
import { parseRangeHeader } from '../src/main/mediaProtocol'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { allocateOutputPath, chooseOutputDirectory, createReservationSet } from '../src/main/services/output'
import { readJson, writeJsonAtomic } from '../src/main/services/jsonFile'
import { DEFAULT_SETTINGS, SettingsStore } from '../src/main/services/settings'
import type { AppSettings } from '../src/shared/types'

async function tempDir(): Promise<string> {
  return mkdtemp(path.join(tmpdir(), 'ps-output-'))
}

describe('allocateOutputPath', () => {
  it('returns the plain name when the directory is empty', async () => {
    const dir = await tempDir()
    const reserved = createReservationSet()
    const result = await allocateOutputPath(dir, 'photo', 'webp', reserved)
    expect(path.basename(result)).toBe('photo.webp')
    await rm(dir, { recursive: true, force: true })
  })

  it('suffixes on collision with an existing file', async () => {
    const dir = await tempDir()
    await writeFile(path.join(dir, 'photo.webp'), 'x')
    const result = await allocateOutputPath(dir, 'photo', 'webp', createReservationSet())
    expect(path.basename(result)).toBe('photo-1.webp')
    await rm(dir, { recursive: true, force: true })
  })

  it('reserves within a batch so parallel jobs never share a name', async () => {
    const dir = await tempDir()
    const reserved = createReservationSet()
    const first = await allocateOutputPath(dir, 'photo', 'jpg', reserved)
    const second = await allocateOutputPath(dir, 'photo', 'jpg', reserved)
    const third = await allocateOutputPath(dir, 'photo', 'jpg', reserved)
    expect(path.basename(first)).toBe('photo.jpg')
    expect(path.basename(second)).toBe('photo-1.jpg')
    expect(path.basename(third)).toBe('photo-2.jpg')
    await rm(dir, { recursive: true, force: true })
  })

  it('is case-insensitive on the reserved set (Windows semantics)', async () => {
    const dir = await tempDir()
    const reserved = createReservationSet()
    await allocateOutputPath(dir, 'Photo', 'jpg', reserved)
    const next = await allocateOutputPath(dir, 'photo', 'jpg', reserved)
    expect(path.basename(next)).toBe('photo-1.jpg')
    await rm(dir, { recursive: true, force: true })
  })
})

describe('chooseOutputDirectory', () => {
  const baseSettings: AppSettings = { ...DEFAULT_SETTINGS }

  it('prefers the explicit per-request directory', () => {
    const dir = chooseOutputDirectory('D:/tmp-out', baseSettings, 'D:/src/img.jpg')
    expect(dir).toBe(path.resolve('D:/tmp-out'))
  })

  it('falls back to the settings custom directory', () => {
    const settings = { ...baseSettings, outputMode: 'custom' as const, customOutputDir: 'D:/custom' }
    const dir = chooseOutputDirectory(null, settings, 'D:/src/img.jpg')
    expect(dir).toBe(path.resolve('D:/custom'))
  })

  it('defaults to the source file directory', () => {
    const dir = chooseOutputDirectory(null, baseSettings, 'D:/src/img.jpg')
    expect(dir).toBe(path.dirname(path.resolve('D:/src/img.jpg')))
  })

  it('null custom dir falls back to the source directory', () => {
    const settings = { ...baseSettings, outputMode: 'custom' as const, customOutputDir: null }
    const dir = chooseOutputDirectory(null, settings, 'D:/src/img.jpg')
    expect(dir).toBe(path.dirname(path.resolve('D:/src/img.jpg')))
  })
})

describe('jsonFile', () => {
  it('writes and reads back atomically without leaving temp files', async () => {
    const dir = await tempDir()
    const file = path.join(dir, 'data.json')
    await writeJsonAtomic(file, { hello: 'world', n: 42 })
    const parsed = await readJson<{ hello: string; n: number }>(file)
    expect(parsed).toEqual({ hello: 'world', n: 42 })
    const entries = await import('node:fs/promises').then((fs) => fs.readdir(dir))
    expect(entries.filter((name) => name.includes('.tmp-'))).toEqual([])
    await rm(dir, { recursive: true, force: true })
  })

  it('quarantines corrupt files instead of throwing', async () => {
    const dir = await tempDir()
    const file = path.join(dir, 'broken.json')
    await writeFile(file, '{not json', 'utf8')
    const parsed = await readJson(file)
    expect(parsed).toBeNull()
    const entries = await import('node:fs/promises').then((fs) => fs.readdir(dir))
    expect(entries.some((name) => name.includes('.corrupt-'))).toBe(true)
    await rm(dir, { recursive: true, force: true })
  })

  it('returns null for missing files without creating anything', async () => {
    const dir = await tempDir()
    const parsed = await readJson(path.join(dir, 'nope.json'))
    expect(parsed).toBeNull()
    const entries = await import('node:fs/promises').then((fs) => fs.readdir(dir))
    expect(entries).toEqual([])
    await rm(dir, { recursive: true, force: true })
  })

  it('overwrites an existing destination across many rapid writes', async () => {
    const dir = await tempDir()
    const file = path.join(dir, 'rapid.json')
    for (let i = 0; i < 12; i += 1) {
      await writeJsonAtomic(file, { i })
    }
    const parsed = await readJson<{ i: number }>(file)
    expect(parsed?.i).toBe(11)
    await rm(dir, { recursive: true, force: true })
  })
})

describe('SettingsStore', () => {
  it('sanitizes out-of-range concurrency and bad enums', async () => {
    const dir = await tempDir()
    const store = new SettingsStore()
    await store.init(dir)
    const updated = await store.update({
      imageConcurrency: 99,
      audioConcurrency: -3,
      theme: 'solarized' as AppSettings['theme'],
      language: 'klingon' as AppSettings['language'],
      gainDb: undefined
    } as Partial<AppSettings>)
    expect(updated.imageConcurrency).toBeLessThanOrEqual(8)
    expect(updated.audioConcurrency).toBeGreaterThanOrEqual(1)
    expect(['dark', 'light', 'system']).toContain(updated.theme)
    expect(['auto', 'zh', 'en']).toContain(updated.language)
    await rm(dir, { recursive: true, force: true })
  })

  it('persists updates and reloads them into a fresh instance', async () => {
    const dir = await tempDir()
    const store = new SettingsStore()
    await store.init(dir)
    await store.update({ theme: 'light', notifications: false })
    const fresh = new SettingsStore()
    await fresh.init(dir)
    const reloaded = fresh.get()
    expect(reloaded.theme).toBe('light')
    expect(reloaded.notifications).toBe(false)
    await rm(dir, { recursive: true, force: true })
  })

  it('survives a corrupt settings file by resetting to defaults', async () => {
    const dir = await tempDir()
    await writeFile(path.join(dir, 'settings.json'), '][', 'utf8')
    const store = new SettingsStore()
    await store.init(dir)
    expect(store.get()).toEqual(DEFAULT_SETTINGS)
    await rm(dir, { recursive: true, force: true })
  })

  it('notifies listeners with the sanitized snapshot', async () => {
    const dir = await tempDir()
    const store = new SettingsStore()
    await store.init(dir)
    const seen: AppSettings[] = []
    store.onChange((value) => seen.push(value))
    await store.update({ theme: 'system' })
    expect(seen).toHaveLength(1)
    expect(seen[0].theme).toBe('system')
    await rm(dir, { recursive: true, force: true })
  })
})

describe('concurrency helpers', () => {
  function delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms))
  }

  it('mapWithConcurrency preserves input order regardless of completion order', async () => {
    const items = [30, 5, 20, 1]
    const started: number[] = []
    let active = 0
    let peakActive = 0
    const results = await mapWithConcurrency(items, 2, async (ms) => {
      active += 1
      peakActive = Math.max(peakActive, active)
      started.push(ms)
      await delay(ms)
      active -= 1
      return ms * 2
    })
    expect(results).toEqual([60, 10, 40, 2])
    expect(peakActive).toBeLessThanOrEqual(2)
    // With limit 2 the first two starts are 30 and 5.
    expect(started.slice(0, 2).sort((a, b) => b - a)).toEqual([30, 5])
  })

  it('mapWithConcurrency rejects when any worker fails', async () => {
    await expect(
      mapWithConcurrency([1, 2, 3], 2, async (n) => {
        if (n === 2) throw new Error('boom')
        return n
      })
    ).rejects.toThrow('boom')
  })

  it('settleWithConcurrency reports both outcomes and keeps successes', async () => {
    const settled = await settleWithConcurrency([1, 2, 3], 3, async (n) => {
      if (n === 2) throw new Error('bad item')
      return n * 10
    })
    expect(settled).toHaveLength(3)
    expect(settled[0]).toEqual({ status: 'fulfilled', value: 10 })
    expect(settled[1].status).toBe('rejected')
    expect(settled[2]).toEqual({ status: 'fulfilled', value: 30 })
  })

  it('limit above item count still runs everything', async () => {
    const results = await mapWithConcurrency(['a', 'b'], 10, async (v) => v.toUpperCase())
    expect(results).toEqual(['A', 'B'])
  })
})

describe('mediaProtocol.parseRangeHeader', () => {
  it('returns null when no range header is present', () => {
    expect(parseRangeHeader(null, 1000)).toBeNull()
  })

  it('parses open-ended and closed ranges', () => {
    expect(parseRangeHeader('bytes=0-', 1000)).toEqual({ start: 0, end: 999 })
    expect(parseRangeHeader('bytes=100-199', 1000)).toEqual({ start: 100, end: 199 })
    expect(parseRangeHeader('bytes=500-', 1000)).toEqual({ start: 500, end: 999 })
  })

  it('clamps end beyond the file and rejects unsatisfiable starts', () => {
    expect(parseRangeHeader('bytes=0-99999', 1000)).toEqual({ start: 0, end: 999 })
    expect(parseRangeHeader('bytes=1000-', 1000)).toBe('unsatisfiable')
    expect(parseRangeHeader('bytes=900-800', 1000)).toBe('unsatisfiable')
  })

  it('rejects malformed range headers', () => {
    expect(parseRangeHeader('items=1-2', 1000)).toBe('invalid')
  })
})
