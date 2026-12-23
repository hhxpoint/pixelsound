import { describe, expect, it } from 'vitest'
import { buildAudioConversionArgs, buildAudioFilterChain, parseOutTimeSeconds } from '../src/main/services/audioPipeline'
import { watermarkSvg, orientedDimensions } from '../src/main/services/imagePipeline'
import { DEFAULT_AUDIO_OPTIONS, DEFAULT_IMAGE_RECIPE } from '../src/shared/constants'
import type { AudioOutputOptions, AudioTrim, WatermarkSettings } from '../src/shared/types'

function audioOptions(overrides: Partial<AudioOutputOptions>): AudioOutputOptions {
  return { ...DEFAULT_AUDIO_OPTIONS, ...overrides }
}

function conversionArgs(
  overrides: Partial<AudioOutputOptions>,
  trim: AudioTrim | null = null
) {
  return buildAudioConversionArgs(
    {
      ffmpegPath: 'ffmpeg',
      sourcePath: 'C:/music/song.wav',
      outputPath: 'C:/out/song.out',
      options: audioOptions(overrides),
      trim,
      durationMs: 60_000
    },
    'C:/out/song.part-1.tmp'
  )
}

describe('audio conversion argument matrix', () => {
  it('mp3 uses libmp3lame with the requested bitrate', () => {
    const args = conversionArgs({ format: 'mp3', bitrate: 320 })
    expect(args).toContain('libmp3lame')
    expect(args).toContain('-b:a')
    expect(args[args.indexOf('-b:a') + 1]).toBe('320k')
    expect(args[args.indexOf('-f') + 1]).toBe('mp3')
  })

  it('m4a uses the ipod muxer and faststart', () => {
    const args = conversionArgs({ format: 'm4a', bitrate: 256 })
    expect(args).toContain('aac')
    expect(args[args.indexOf('-f') + 1]).toBe('ipod')
    expect(args).toContain('+faststart')
  })

  it('wav bit depth selects the pcm codec', () => {
    expect(conversionArgs({ format: 'wav', bitDepth: 16 })).toContain('pcm_s16le')
    expect(conversionArgs({ format: 'wav', bitDepth: 24 })).toContain('pcm_s24le')
  })

  it('aiff bit depth selects big-endian pcm', () => {
    expect(conversionArgs({ format: 'aiff', bitDepth: 16 })).toContain('pcm_s16be')
    expect(conversionArgs({ format: 'aiff', bitDepth: 24 })).toContain('pcm_s24be')
  })

  it('flac compression levels map to valid values', () => {
    const fast = conversionArgs({ format: 'flac', flacCompression: 'fast' })
    expect(fast[fast.indexOf('-compression_level') + 1]).toBe('0')
    const max = conversionArgs({ format: 'flac', flacCompression: 'maximum' })
    expect(max[max.indexOf('-compression_level') + 1]).toBe('8')
  })

  it('opus always resamples to a legal rate', () => {
    // 'keep' and any rate libopus rejects fall through to 48 kHz.
    const kept = conversionArgs({ format: 'opus', sampleRate: 'keep' })
    expect(kept[kept.indexOf('-ar') + 1]).toBe('48000')
    const forced = conversionArgs({ format: 'opus', sampleRate: 44100 })
    expect(forced[forced.indexOf('-ar') + 1]).toBe('48000')
    // 48 kHz is in both the UI vocabulary and libopus's legal set.
    const legal = conversionArgs({ format: 'opus', sampleRate: 48000 })
    expect(legal[legal.indexOf('-ar') + 1]).toBe('48000')
    // Other formats keep their requested rate untouched (22050 is legal
    // for non-opus encoders).
    const mp3kept = conversionArgs({ format: 'mp3', sampleRate: 'keep' })
    expect(mp3kept.indexOf('-ar')).toBe(-1)
  })

  it('ogg uses libvorbis', () => {
    expect(conversionArgs({ format: 'ogg' })).toContain('libvorbis')
  })

  it('normalization and gain produce the expected filter chain', () => {
    expect(buildAudioFilterChain(audioOptions({ gainDb: 3.5, normalize: false }))).toBe('volume=3.5dB')
    expect(buildAudioFilterChain(audioOptions({ gainDb: 0, normalize: true }))).toBe(
      'loudnorm=I=-16:TP=-1.5:LRA=11'
    )
    const both = buildAudioFilterChain(audioOptions({ gainDb: -2, normalize: true }))
    expect(both).toBe('volume=-2.0dB,loudnorm=I=-16:TP=-1.5:LRA=11')
  })

  it('trim before input and duration after input', () => {
    const args = conversionArgs({}, { start: 5, end: 15 })
    const ss = args.indexOf('-ss')
    const input = args.indexOf('-i')
    const t = args.indexOf('-t')
    expect(ss).toBeGreaterThan(-1)
    expect(ss).toBeLessThan(input)
    expect(t).toBeGreaterThan(input)
    expect(args[ss + 1]).toBe('5.000')
    expect(args[t + 1]).toBe('10.000')
  })

  it('rejects empty trim ranges', () => {
    expect(() => conversionArgs({}, { start: 10, end: 10.01 })).toThrow(/trim range is empty/)
  })

  it('metadata stripping disables map_metadata', () => {
    const stripped = conversionArgs({ stripMetadata: true })
    expect(stripped[stripped.indexOf('-map_metadata') + 1]).toBe('-1')
    const kept = conversionArgs({ stripMetadata: false })
    expect(kept[kept.indexOf('-map_metadata') + 1]).toBe('0')
  })

  it('mono/stereo channel forcing', () => {
    const mono = conversionArgs({ channels: 'mono' })
    expect(mono[mono.indexOf('-ac') + 1]).toBe('1')
    const stereo = conversionArgs({ channels: 'stereo' })
    expect(stereo[stereo.indexOf('-ac') + 1]).toBe('2')
  })
})

describe('parseOutTimeSeconds', () => {
  it('parses progress lines; FFmpeg emits microseconds even on the _ms key', () => {
    expect(parseOutTimeSeconds('out_time_us=1500000')).toBe(1.5)
    // FFmpeg quirk: out_time_ms actually carries microseconds.
    expect(parseOutTimeSeconds('out_time_ms=2000000')).toBe(2)
  })

  it('ignores non-progress lines', () => {
    expect(parseOutTimeSeconds('frame= 12 fps=0.0')).toBeNull()
    expect(parseOutTimeSeconds('out_time_us=')).toBeNull()
    expect(parseOutTimeSeconds('')).toBeNull()
  })
})

describe('watermark SVG matrix', () => {
  const base: WatermarkSettings = {
    ...DEFAULT_IMAGE_RECIPE.watermark,
    enabled: true,
    text: '© 2026 Pixelsound'
  }

  it('returns null when disabled or blank', () => {
    expect(watermarkSvg(1000, 800, { ...base, enabled: false })).toBeNull()
    expect(watermarkSvg(1000, 800, { ...base, text: '   ' })).toBeNull()
  })

  it('positions nine ways without throwing and keeps anchors consistent', () => {
    const positions = [
      'top-left', 'top-center', 'top-right',
      'middle-left', 'center', 'middle-right',
      'bottom-left', 'bottom-center', 'bottom-right'
    ] as WatermarkSettings['position'][]
    for (const position of positions) {
      const svg = watermarkSvg(1200, 900, { ...base, position })
      expect(svg).toBeTruthy()
      const text = svg!.toString('utf8')
      if (position.endsWith('center') || position === 'center') {
        expect(text).toContain('text-anchor="middle"')
      }
      if (position.endsWith('right')) {
        expect(text).toContain('text-anchor="end"')
      }
      if (position.endsWith('left')) {
        expect(text).toContain('text-anchor="start"')
      }
    }
  })

  it('escapes XML-unsafe text', () => {
    const svg = watermarkSvg(800, 600, { ...base, text: 'a & b <img> "x" \'y\'' })
    const text = svg!.toString('utf8')
    expect(text).toContain('&amp;')
    expect(text).toContain('&lt;img&gt;')
    expect(text).toContain('&quot;')
    expect(text).toContain('&apos;')
    expect(text).not.toContain('<img>')
  })

  it('badge style draws a rounded rect, plain style adds stroke', () => {
    const badge = watermarkSvg(800, 600, { ...base, style: 'badge' })!.toString('utf8')
    expect(badge).toContain('<rect')
    expect(badge).toContain('rx=')
    const plain = watermarkSvg(800, 600, { ...base, style: 'plain' })!.toString('utf8')
    expect(plain).not.toContain('<rect')
    expect(plain).toContain('paint-order="stroke fill"')
  })

  it('multi-line text renders one text element per line up to 4', () => {
    const svg = watermarkSvg(800, 600, { ...base, text: 'one\ntwo\nthree\nfour\nfive' })
    const text = svg!.toString('utf8')
    expect((text.match(/<text /g) ?? []).length).toBe(4)
    expect(text).not.toContain('five')
  })
})

describe('orientedDimensions', () => {
  it('swaps for EXIF quarter-turn orientations', () => {
    expect(orientedDimensions({ width: 400, height: 200, orientation: 6 }, 0)).toEqual({
      width: 200,
      height: 400
    })
    expect(orientedDimensions({ width: 400, height: 200, orientation: 1 }, 0)).toEqual({
      width: 400,
      height: 200
    })
  })

  it('swaps again for 90/270 rotation', () => {
    expect(orientedDimensions({ width: 400, height: 200, orientation: 1 }, 90)).toEqual({
      width: 200,
      height: 400
    })
    expect(orientedDimensions({ width: 400, height: 200, orientation: 1 }, 180)).toEqual({
      width: 400,
      height: 200
    })
    expect(orientedDimensions({ width: 400, height: 200, orientation: 6 }, 90)).toEqual({
      width: 400,
      height: 200
    })
  })
})
