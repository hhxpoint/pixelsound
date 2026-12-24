import { mkdir, readFile, stat, unlink } from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'
import type { Sharp, Metadata } from 'sharp'
import type {
  CropRect,
  FilterThumb,
  ImageAdjustments,
  ImageEffect,
  ImageFileMeta,
  ImageJobRequest,
  ImagePreview,
  ImageRenderRequest,
  ImageRecipe,
  WatermarkSettings
} from '../../shared/types'
import { IMAGE_FILTERS } from '../../shared/constants'
import { extensionFor } from '../../shared/naming'
import { validateImageRecipe } from '../../shared/validation'
import { renameWithRetry } from './fsUtils'

type Matrix3 = [[number, number, number], [number, number, number], [number, number, number]]

const SEPIA_MATRIX: Matrix3 = [
  [0.393, 0.769, 0.189],
  [0.349, 0.686, 0.168],
  [0.272, 0.534, 0.131]
]

function isExifQuarterTurn(orientation: number | undefined): boolean {
  return [5, 6, 7, 8].includes(orientation ?? 1)
}

export function orientedDimensions(
  meta: Pick<Metadata, 'width' | 'height' | 'orientation'>,
  rotate: number
): { width: number; height: number } {
  let width = meta.width ?? 0
  let height = meta.height ?? 0
  if (isExifQuarterTurn(meta.orientation)) [width, height] = [height, width]
  if (rotate === 90 || rotate === 270) [width, height] = [height, width]
  return { width, height }
}

function extractRect(
  crop: CropRect,
  width: number,
  height: number
): { left: number; top: number; width: number; height: number } {
  const left = Math.min(Math.max(0, Math.round(crop.x * width)), Math.max(0, width - 1))
  const top = Math.min(Math.max(0, Math.round(crop.y * height)), Math.max(0, height - 1))
  return {
    left,
    top,
    width: Math.max(1, Math.min(Math.round(crop.w * width), width - left)),
    height: Math.max(1, Math.min(Math.round(crop.h * height), height - top))
  }
}

function adjustPipeline(pipeline: Sharp, adjust: ImageAdjustments, effect: ImageEffect): Sharp {
  let result = pipeline
  if (effect === 'mono') {
    result = result.grayscale()
  } else if (effect === 'sepia') {
    result = result.recomb(SEPIA_MATRIX)
  }

  const temperature = adjust.temperature / 100
  if (Math.abs(temperature) > 0.001) {
    result = result.recomb([
      [1 + temperature * 0.16, 0, 0],
      [0, 1 + temperature * 0.015, 0],
      [0, 0, 1 - temperature * 0.18]
    ] as Matrix3)
  }

  const brightness = Math.max(0.15, 1 + adjust.brightness * 0.006)
  const saturation = 1 + adjust.saturation * 0.009
  if (saturation <= 0.02) {
    result = result.grayscale()
  } else {
    result = result.modulate({ brightness, saturation })
  }

  const contrast = Math.max(0.2, 1 + adjust.contrast * 0.005)
  if (Math.abs(contrast - 1) > 0.001) {
    result = result.linear(contrast, 128 * (1 - contrast))
  }

  if (adjust.sharpen > 0) {
    result = result.sharpen({ sigma: 0.3 + (adjust.sharpen / 100) * 1.5 })
  }
  return result
}

function estimateLineWidth(line: string, fontSize: number): number {
  let units = 0
  for (const char of line) {
    if (/[\u3000-\u9fff\uff00-\uffef]/.test(char)) units += 1
    else if (char === ' ') units += 0.3
    else if (/[A-Z0-9]/.test(char)) units += 0.64
    else units += 0.54
  }
  return units * fontSize
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

export function watermarkSvg(
  width: number,
  height: number,
  settings: WatermarkSettings
): Buffer | null {
  const text = settings.text.trim()
  if (!settings.enabled || !text) return null
  const fontSize = Math.max(10, (width * settings.size) / 100)
  const margin = (width * settings.margin) / 100
  const lines = text.split(/\r?\n/).slice(0, 4)
  const lineHeight = fontSize * 1.24
  const blockHeight = fontSize + lineHeight * (lines.length - 1)
  const padding = fontSize * 0.42
  const estimatedWidth = Math.max(...lines.map((line) => estimateLineWidth(line, fontSize)))
  const isCenter = settings.position.endsWith('center') || settings.position === 'center'
  const isRight = settings.position.endsWith('right')
  const isMiddle =
    settings.position.startsWith('middle') || settings.position === 'center'
  const isBottom = settings.position.startsWith('bottom')

  let anchor = 'start'
  let textX = margin
  if (isCenter) {
    anchor = 'middle'
    textX = width / 2
  } else if (isRight) {
    anchor = 'end'
    textX = width - margin
  }

  let firstBaseline = margin + fontSize * 0.86
  if (isMiddle) firstBaseline = height / 2 - blockHeight / 2 + fontSize * 0.86
  if (isBottom) firstBaseline = height - margin - blockHeight + fontSize * 0.86

  let boxX = margin - padding
  if (isCenter) boxX = width / 2 - estimatedWidth / 2 - padding
  if (isRight) boxX = width - margin - estimatedWidth - padding
  const boxWidth = estimatedWidth + padding * 2
  const boxY = firstBaseline - fontSize * 0.92 - padding
  const boxHeight = blockHeight + padding * 2
  const badgeOpacity = (settings.opacity / 100) * 0.55
  const textOpacity = settings.opacity / 100

  const badge =
    settings.style === 'badge'
      ? `<rect x="${boxX.toFixed(2)}" y="${boxY.toFixed(2)}" width="${boxWidth.toFixed(2)}" height="${boxHeight.toFixed(2)}" rx="${(fontSize * 0.32).toFixed(2)}" fill="rgba(7,9,14,${badgeOpacity.toFixed(3)})"/>`
      : ''
  const textMarkup = lines
    .map((line, index) => {
      const y = firstBaseline + index * lineHeight
      const stroke =
        settings.style === 'plain'
          ? ` stroke="rgba(0,0,0,0.28)" stroke-width="${(fontSize * 0.055).toFixed(2)}" paint-order="stroke fill"`
          : ''
      return `<text x="${textX.toFixed(2)}" y="${y.toFixed(2)}" text-anchor="${anchor}" font-family="'Segoe UI','Microsoft YaHei',Arial,sans-serif" font-size="${fontSize.toFixed(2)}" font-weight="600" fill="${settings.color}" fill-opacity="${textOpacity.toFixed(3)}"${stroke}>${escapeXml(line)}</text>`
    })
    .join('')

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${badge}${textMarkup}</svg>`
  return Buffer.from(svg)
}

interface BuildOptions {
  maxSize?: number
  includeCrop?: boolean
  watermark?: boolean
  forPreview?: boolean
}

async function buildImagePipeline(
  source: string | Buffer,
  recipe: ImageRecipe,
  options: BuildOptions
): Promise<{
  pipeline: Sharp
  width: number
  height: number
  sourceWidth: number
  sourceHeight: number
  meta: Metadata
}> {
  const meta = await sharp(source, { failOn: 'none' }).metadata()
  if (!meta.width || !meta.height) throw new Error('The image has no readable pixel data')

  const oriented = orientedDimensions(meta, recipe.rotate)
  if (!oriented.width || !oriented.height) throw new Error('Invalid image dimensions')

  let pipeline = sharp(source, { failOn: 'none' }).rotate()
  if (recipe.rotate) pipeline = pipeline.rotate(recipe.rotate)
  if (recipe.flipV) pipeline = pipeline.flip()
  if (recipe.flipH) pipeline = pipeline.flop()

  let width = oriented.width
  let height = oriented.height
  if (options.includeCrop !== false && recipe.crop) {
    const rect = extractRect(recipe.crop, oriented.width, oriented.height)
    pipeline = pipeline.extract(rect)
    width = rect.width
    height = rect.height
  }

  let targetWidth = width
  let targetHeight = height
  if (options.forPreview) {
    const maxSize = Math.max(240, options.maxSize ?? 1800)
    const scale = Math.min(1, maxSize / Math.max(width, height))
    targetWidth = Math.max(1, Math.round(width * scale))
    targetHeight = Math.max(1, Math.round(height * scale))
  } else {
    const output = recipe.output
    let scale = 1
    if (output.resizeMode === 'longEdge') {
      scale = Math.min(1, output.resizeValue / Math.max(width, height))
    } else if (output.resizeMode === 'percent') {
      scale = Math.min(4, Math.max(0.01, output.resizeValue / 100))
    }
    targetWidth = Math.max(1, Math.round(width * scale))
    targetHeight = Math.max(1, Math.round(height * scale))
  }

  if (targetWidth !== width || targetHeight !== height) {
    pipeline = pipeline.resize({
      width: targetWidth,
      height: targetHeight,
      fit: 'fill',
      withoutEnlargement: false
    })
  }

  pipeline = adjustPipeline(pipeline, recipe.adjust, recipe.effect)

  const watermark =
    options.watermark !== false && recipe.watermark.enabled
      ? watermarkSvg(targetWidth, targetHeight, recipe.watermark)
      : null
  if (watermark) {
    pipeline = pipeline.composite([{ input: watermark, top: 0, left: 0 }])
  }

  return {
    pipeline,
    width: targetWidth,
    height: targetHeight,
    sourceWidth: oriented.width,
    sourceHeight: oriented.height,
    meta
  }
}

function encodeForFormat(pipeline: Sharp, recipe: ImageRecipe): Sharp {
  const output = recipe.output
  const format = output.format
  if (format === 'jpeg') {
    return pipeline.flatten({ background: '#ffffff' }).jpeg({
      quality: output.quality,
      progressive: true,
      mozjpeg: true
    })
  }
  if (format === 'png') {
    return pipeline.png({ compressionLevel: 9, adaptiveFiltering: true })
  }
  if (format === 'webp') {
    return pipeline.webp({ quality: output.quality, effort: 5, smartSubsample: true })
  }
  if (format === 'avif') {
    return pipeline.avif({ quality: output.quality, effort: 5 })
  }
  return pipeline.tiff({ quality: output.quality, compression: 'lzw' })
}

function toDataUrl(data: Buffer): string {
  return `data:image/webp;base64,${data.toString('base64')}`
}

export async function probeImage(filePath: string): Promise<ImageFileMeta> {
  const fileStat = await stat(filePath)
  const meta = await sharp(filePath, { failOn: 'none' }).metadata()
  if (!meta.width || !meta.height) throw new Error('Unreadable image')
  const oriented = orientedDimensions(meta, 0)
  let thumb: string | null = null
  try {
    const buffer = await sharp(filePath, { failOn: 'none' })
      .rotate()
      .resize({ width: 280, height: 200, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 76, effort: 3 })
      .toBuffer()
    thumb = `data:image/webp;base64,${buffer.toString('base64')}`
  } catch {
    thumb = null
  }
  return {
    path: filePath,
    name: path.basename(filePath),
    ext: path.extname(filePath).slice(1).toLowerCase(),
    format: meta.format ?? 'unknown',
    width: oriented.width,
    height: oriented.height,
    size: fileStat.size,
    orientation: meta.orientation ?? 1,
    mtimeMs: fileStat.mtimeMs,
    thumb
  }
}

export async function renderImagePreview(request: ImageRenderRequest): Promise<ImagePreview> {
  const recipe = validateImageRecipe(request.recipe)
  const built = await buildImagePipeline(request.sourcePath, recipe, {
    forPreview: true,
    includeCrop: request.includeCrop !== false,
    watermark: request.watermark !== false,
    maxSize: request.maxSize ?? 1800
  })
  const { data, info } = await built.pipeline
    .webp({ quality: 84, effort: 4, smartSubsample: true })
    .toBuffer({ resolveWithObject: true })
  return {
    dataUrl: toDataUrl(data),
    width: info.width,
    height: info.height,
    sourceWidth: built.sourceWidth,
    sourceHeight: built.sourceHeight
  }
}

export async function renderFilterThumbs(sourcePath: string): Promise<FilterThumb[]> {
  const input = await readFile(sourcePath)
  // Each filter re-decodes `input`; sharp's internal thread pool serializes
  // the decode work, so the filter count does not multiply resident memory.
  // This batch is small (8 presets) and thumbnails are tiny — Promise.all is
  // appropriate here, unlike the 500-item batch probes.
  const results = await Promise.all(
    IMAGE_FILTERS.map(async (preset) => {
      let pipeline = sharp(input, { failOn: 'none' })
        .rotate()
        .resize({ width: 260, height: 176, fit: 'cover', position: 'centre' })
      pipeline = adjustPipeline(pipeline, preset.adjust, preset.effect)
      const data = await pipeline.webp({ quality: 78, effort: 3 }).toBuffer()
      return { id: preset.id, dataUrl: toDataUrl(data) }
    })
  )
  return results
}

export async function exportImageFile(
  request: ImageJobRequest,
  outputPath: string
): Promise<{ width: number; height: number; size: number }> {
  const recipe = validateImageRecipe(request.recipe)
  const built = await buildImagePipeline(request.sourcePath, recipe, {
    forPreview: false,
    includeCrop: true,
    watermark: recipe.watermark.enabled
  })
  let pipeline = built.pipeline
  if (!recipe.output.stripMetadata) pipeline = pipeline.withMetadata()

  await mkdir(path.dirname(outputPath), { recursive: true })
  const tempPath = `${outputPath}.part-${Date.now()}.${extensionFor(recipe.output.format)}`
  try {
    const info = await encodeForFormat(pipeline, recipe).toFile(tempPath)
    await renameWithRetry(tempPath, outputPath)
    return { width: info.width, height: info.height, size: info.size }
  } catch (error) {
    await unlink(tempPath).catch(() => undefined)
    throw error
  }
}
