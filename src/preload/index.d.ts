import type { PixelsoundApi } from '../shared/types'

declare global {
  interface Window {
    pixelsound: PixelsoundApi
  }
}

export {}
