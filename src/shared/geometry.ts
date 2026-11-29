import type { CropRect } from './types'

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value))
}

export function clampCrop(crop: CropRect): CropRect {
  const x = clamp01(crop.x)
  const y = clamp01(crop.y)
  return {
    x,
    y,
    w: Math.min(clamp01(crop.w), 1 - x),
    h: Math.min(clamp01(crop.h), 1 - y)
  }
}

/** Maps a normalized crop into the coordinate space after a clockwise rotation. */
export function rotateCrop(crop: CropRect, degrees: 90 | 180 | 270): CropRect {
  if (degrees === 90) {
    return clampCrop({ x: 1 - crop.y - crop.h, y: crop.x, w: crop.h, h: crop.w })
  }
  if (degrees === 180) {
    return clampCrop({ x: 1 - crop.x - crop.w, y: 1 - crop.y - crop.h, w: crop.w, h: crop.h })
  }
  return clampCrop({ x: crop.y, y: 1 - crop.x - crop.w, w: crop.h, h: crop.w })
}

export function flipCropHorizontal(crop: CropRect): CropRect {
  return clampCrop({ ...crop, x: 1 - crop.x - crop.w })
}

export function flipCropVertical(crop: CropRect): CropRect {
  return clampCrop({ ...crop, y: 1 - crop.y - crop.h })
}

export interface RectPixels {
  x: number
  y: number
  w: number
  h: number
}

/** A drag rectangle from two arbitrary corners, normalized and clamped. */
export function cropFromPoints(
  ax: number,
  ay: number,
  bx: number,
  by: number
): CropRect {
  const x = Math.min(ax, bx)
  const y = Math.min(ay, by)
  return clampCrop({
    x,
    y,
    w: Math.abs(bx - ax),
    h: Math.abs(by - ay)
  })
}

/** Applies an aspect ratio to a crop while keeping its center and staying in bounds. */
export function enforceAspect(
  crop: CropRect,
  ratio: number | null,
  imageAspect: number
): CropRect {
  if (!ratio) return clampCrop(crop)
  // Convert the normalized rect into image pixels to reason about the true ratio.
  const pxW = crop.w * imageAspect
  const pxH = crop.h
  const centerX = crop.x + crop.w / 2
  const centerY = crop.y + crop.h / 2
  let w: number
  let h: number
  if (pxW / pxH > ratio) {
    h = pxH
    w = h * ratio
  } else {
    w = pxW
    h = w / ratio
  }
  // Convert back into normalized units.
  let normW = w / imageAspect
  let normH = h
  const maxW = Math.min(1, 2 * Math.min(centerX, 1 - centerX))
  const maxH = Math.min(1, 2 * Math.min(centerY, 1 - centerY))
  if (normW > maxW) {
    normW = maxW
    normH = (normW * imageAspect) / ratio
  }
  if (normH > maxH) {
    normH = maxH
    normW = (normH * ratio) / imageAspect
  }
  return clampCrop({
    x: centerX - normW / 2,
    y: centerY - normH / 2,
    w: normW,
    h: normH
  })
}

export function formatCropDimensions(
  crop: CropRect,
  width: number,
  height: number
): { width: number; height: number } {
  return {
    width: Math.max(1, Math.round(crop.w * width)),
    height: Math.max(1, Math.round(crop.h * height))
  }
}
