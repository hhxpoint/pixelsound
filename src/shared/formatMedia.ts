export function sampleRateLabel(rate: number | null | undefined): string {
  if (!rate || !Number.isFinite(rate) || rate <= 0) return '—'
  if (rate >= 1000) {
    const khz = rate / 1000
    return `${Number.isInteger(khz) ? khz : Number(khz.toFixed(2))} kHz`
  }
  return `${rate} Hz`
}

export type ChannelMode = 'mono' | 'stereo' | 'multi' | 'unknown'

export function channelMode(channels: number | null | undefined): ChannelMode {
  if (channels === 1) return 'mono'
  if (channels === 2) return 'stereo'
  if (typeof channels === 'number' && Number.isInteger(channels) && channels > 2) return 'multi'
  return 'unknown'
}

export function bitrateLabel(kbps: number | null | undefined): string {
  if (!kbps || !Number.isFinite(kbps) || kbps <= 0) return '—'
  return `${Math.round(kbps)} kbps`
}
