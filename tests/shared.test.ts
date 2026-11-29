import { describe, expect, it } from 'vitest'
import {
  collisionName,
  expandPattern,
  extensionFor,
  sanitizeFileStem,
  stemOf
} from '../src/shared/naming'
import {
  cropFromPoints,
  enforceAspect,
  flipCropHorizontal,
  flipCropVertical,
  rotateCrop
} from '../src/shared/geometry'
import {
  buildAudioFilterChain,
  parseOutTimeSeconds
} from '../src/main/services/audioPipeline'
import {
  validateAudioOptions,
  validateImageRecipe
} from '../src/shared/validation'
import { DEFAULT_AUDIO_OPTIONS, DEFAULT_IMAGE_RECIPE } from '../src/shared/constants'

describe('naming', () => {
  it('expands pattern tokens and sanitizes the result', () => {
    const result = expandPattern('{name}-{format}-{index}', {
      name: 'Golden hour: study 04',
      format: 'webp',
      index: 3,
      now: new Date(2026, 10, 29, 7, 8, 9)
    })
    expect(result).toBe('Golden hour study 04-webp-3')
  })

  it('removes illegal characters and keeps a fallback stem', () => {
    expect(sanitizeFileStem('a<>:"/\\|?*b')).toBe('ab')
    expect(sanitizeFileStem('   ...   ')).toBe('untitled')
  })

  it('creates collision suffixes and normalizes extensions', () => {
    expect(collisionName('photo', 0, 'webp')).toBe('photo.webp')
    expect(collisionName('photo', 2, 'webp')).toBe('photo-2.webp')
    expect(extensionFor('jpeg')).toBe('jpg')
    expect(extensionFor('m4a')).toBe('m4a')
    expect(stemOf('summer.trip.jpg')).toBe('summer.trip')
  })
})

describe('crop geometry', () => {
  it('maps a crop around a clockwise rotation', () => {
    const crop = { x: 0.1, y: 0.2, w: 0.3, h: 0.4 }
    const rotated = rotateCrop(crop, 90)
    expect(rotated.x).toBeCloseTo(0.4, 8)
    expect(rotated.y).toBeCloseTo(0.1, 8)
    expect(rotated.w).toBeCloseTo(0.4, 8)
    expect(rotated.h).toBeCloseTo(0.3, 8)
    const restored = rotateCrop(rotated, 270)
    expect(restored.x).toBeCloseTo(crop.x, 8)
    expect(restored.y).toBeCloseTo(crop.y, 8)
    expect(restored.w).toBeCloseTo(crop.w, 8)
    expect(restored.h).toBeCloseTo(crop.h, 8)
  })

  it('flips crops around the image center', () => {
    const horizontal = flipCropHorizontal({ x: 0.1, y: 0.2, w: 0.3, h: 0.4 })
    expect(horizontal.x).toBeCloseTo(0.6, 8)
    expect(horizontal.y).toBeCloseTo(0.2, 8)
    expect(horizontal.w).toBeCloseTo(0.3, 8)
    expect(horizontal.h).toBeCloseTo(0.4, 8)
    const vertical = flipCropVertical({ x: 0.1, y: 0.2, w: 0.3, h: 0.4 })
    expect(vertical.x).toBeCloseTo(0.1, 8)
    expect(vertical.y).toBeCloseTo(0.4, 8)
    expect(vertical.w).toBeCloseTo(0.3, 8)
    expect(vertical.h).toBeCloseTo(0.4, 8)
  })

  it('normalizes drag rectangles regardless of drag direction', () => {
    const result = cropFromPoints(0.8, 0.7, 0.2, 0.1)
    expect(result.x).toBeCloseTo(0.2, 8)
    expect(result.y).toBeCloseTo(0.1, 8)
    expect(result.w).toBeCloseTo(0.6, 8)
    expect(result.h).toBeCloseTo(0.6, 8)
  })

  it('applies square and portrait aspect ratios inside bounds', () => {
    const square = enforceAspect({ x: 0.1, y: 0.1, w: 0.8, h: 0.5 }, 1, 2)
    expect(square.w * 2).toBeCloseTo(square.h, 5)
    expect(square.x).toBeGreaterThanOrEqual(0)
    expect(square.y).toBeGreaterThanOrEqual(0)
    expect(square.x + square.w).toBeLessThanOrEqual(1)
    expect(square.y + square.h).toBeLessThanOrEqual(1)
  })
})

describe('audio argument building', () => {
  it('parses ffmpeg progress timestamps', () => {
    expect(parseOutTimeSeconds('out_time_us=2500000')).toBe(2.5)
    expect(parseOutTimeSeconds('out_time_ms=1250000')).toBe(1.25)
    expect(parseOutTimeSeconds('progress=continue')).toBeNull()
  })

  it('builds normalization and gain filter chains', () => {
    expect(
      buildAudioFilterChain({
        ...DEFAULT_AUDIO_OPTIONS,
        gainDb: -3,
        normalize: true
      })
    ).toBe('volume=-3.0dB,loudnorm=I=-16:TP=-1.5:LRA=11')
    expect(
      buildAudioFilterChain({ ...DEFAULT_AUDIO_OPTIONS, gainDb: 0, normalize: false })
    ).toBe('')
  })
})

describe('validation', () => {
  it('clamps recipe sliders and watermark values', () => {
    const recipe = validateImageRecipe({
      ...structuredClone(DEFAULT_IMAGE_RECIPE),
      adjust: {
        brightness: 1000,
        contrast: -500,
        saturation: 12,
        temperature: -500,
        sharpen: -20
      },
      watermark: {
        ...DEFAULT_IMAGE_RECIPE.watermark,
        opacity: 500,
        size: 80,
        color: 'red'
      }
    })
    expect(recipe.adjust).toMatchObject({
      brightness: 100,
      contrast: -100,
      saturation: 12,
      temperature: -100,
      sharpen: 0
    })
    expect(recipe.watermark.opacity).toBe(100)
    expect(recipe.watermark.size).toBe(14)
    expect(recipe.watermark.color).toBe('#ffffff')
  })

  it('validates audio options against the format specification', () => {
    const options = validateAudioOptions({
      ...DEFAULT_AUDIO_OPTIONS,
      format: 'opus',
      bitrate: 999,
      gainDb: 100,
      pattern: '  '
    })
    expect(options.bitrate).toBe(192)
    expect(options.gainDb).toBe(24)
    expect(options.pattern).toBe('{name}')
  })
})
