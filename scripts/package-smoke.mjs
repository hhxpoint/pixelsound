import { _electron as electron } from 'playwright-core'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { ensureFixtures } from './make-fixtures.mjs'

const root = path.resolve(import.meta.dirname, '..')
const executablePath =
  process.argv[2] ??
  process.env.PIXELSOUND_EXE ??
  path.join(root, 'release', 'win-unpacked', 'Pixelsound.exe')
if (!fs.existsSync(executablePath)) {
  throw new Error(`Packaged executable not found: ${executablePath}`)
}

const fixtures = await ensureFixtures()
const working = fs.mkdtempSync(path.join(os.tmpdir(), 'pixelsound-packaged-'))
const userData = path.join(working, 'profile')
const outputDir = path.join(working, 'outputs')
fs.mkdirSync(userData, { recursive: true })
fs.mkdirSync(outputDir, { recursive: true })
fs.writeFileSync(
  path.join(userData, 'settings.json'),
  JSON.stringify(
    {
      language: 'en',
      theme: 'dark',
      outputMode: 'custom',
      customOutputDir: outputDir,
      imageConcurrency: 2,
      audioConcurrency: 2,
      notifications: false,
      revealAfterExport: false,
      confirmOnClose: false
    },
    null,
    2
  )
)

const launchEnv = { ...process.env, PIXELSOUND_USER_DATA: userData }
delete launchEnv.ELECTRON_RUN_AS_NODE
delete launchEnv.ELECTRON_NO_ATTACH_CONSOLE

const app = await electron.launch({
  executablePath,
  args: [],
  env: launchEnv
})

try {
  await runSmoke(app)
} finally {
  await app.close().catch(() => undefined)
}

async function runSmoke(app) {
const page = await app.firstWindow()
const pageErrors = []
page.on('pageerror', (error) => pageErrors.push(error.message))
page.on('console', (message) => {
  if (message.type() === 'error') console.log('[console:error]', message.text())
})

await page.waitForSelector('text=Studio overview', { timeout: 45_000 })
console.log('Packaged renderer loaded')

const imageRecipe = {
  rotate: 0,
  flipH: false,
  flipV: false,
  crop: { x: 0.08, y: 0.08, w: 0.84, h: 0.84 },
  adjust: { brightness: 6, contrast: 8, saturation: 10, temperature: 4, sharpen: 12 },
  effect: 'none',
  watermark: {
    enabled: true,
    text: 'PACKAGED SMOKE',
    position: 'bottom-right',
    size: 3,
    opacity: 80,
    color: '#ffffff',
    margin: 3,
    style: 'badge'
  },
  output: {
    format: 'webp',
    quality: 84,
    resizeMode: 'longEdge',
    resizeValue: 900,
    stripMetadata: true
  }
}

const imageJob = await page.evaluate(
  async ({ imagePath, recipe, outputDir }) => {
    const metas = await window.pixelsound.media.probeImages([imagePath])
    if (!metas.length) throw new Error('Image probe failed')
    const id = await window.pixelsound.jobs.enqueueImage({
      sourcePath: imagePath,
      recipe,
      outputDir,
      pattern: 'packaged-image'
    })
    return { id, meta: metas[0] }
  },
  { imagePath: fixtures.images[0], recipe: imageRecipe, outputDir }
)

const analysis = await page.evaluate(async (audioPath) => {
  const result = await window.pixelsound.media.analyzeAudio(audioPath)
  const audio = new Audio(result.previewUrl)
  audio.preload = 'auto'
  audio.muted = true
  const metadata = await new Promise((resolve) => {
    const timer = setTimeout(() => resolve({ ok: false, reason: 'timeout' }), 20_000)
    audio.onloadedmetadata = () => {
      clearTimeout(timer)
      resolve({ ok: audio.duration > 1, duration: audio.duration, readyState: audio.readyState })
    }
    audio.onerror = () => {
      clearTimeout(timer)
      resolve({ ok: false, reason: `media error ${audio.error?.code ?? 'unknown'}` })
    }
  })
  audio.src = ''
  return { peaks: result.peaks.length, ...metadata }
}, fixtures.audio[0])

if (!analysis.ok) throw new Error(`Packaged audio proxy failed: ${analysis.reason}`)
if (analysis.peaks < 100) throw new Error('Packaged waveform peaks missing')
console.log(`Packaged audio proxy loaded (${analysis.duration.toFixed(2)}s, ${analysis.peaks} peaks)`)

const audioOptions = {
  format: 'mp3',
  bitrate: 192,
  bitDepth: 16,
  flacCompression: 'balanced',
  sampleRate: 44100,
  channels: 'mono',
  normalize: true,
  gainDb: 0,
  stripMetadata: false,
  outputDir,
  pattern: 'packaged-audio'
}

const audioJob = await page.evaluate(
  async ({ audioPath, options }) => {
    const before = new Set((await window.pixelsound.jobs.list()).map((job) => job.id))
    await window.pixelsound.jobs.enqueueAudio({
      entries: [{ path: audioPath, trim: { start: 1, end: 5 } }],
      options
    })
    const after = await window.pixelsound.jobs.list()
    const created = after.filter((job) => !before.has(job.id))
    return { ids: created.map((job) => job.id) }
  },
  { audioPath: fixtures.audio[0], options: audioOptions }
)

if (!audioJob.ids.length) throw new Error('No packaged audio job was created')

const terminal = ['completed', 'failed', 'canceled']
const expectedIds = [imageJob.id, ...audioJob.ids]
let jobs = []
const deadline = Date.now() + 120_000
while (Date.now() < deadline) {
  jobs = await page.evaluate(async () => await window.pixelsound.jobs.list())
  const settled = expectedIds.every((id) => {
    const job = jobs.find((item) => item.id === id)
    return job && terminal.includes(job.status)
  })
  if (settled) break
  await page.waitForTimeout(500)
}
if (
  !expectedIds.every((id) => {
    const job = jobs.find((item) => item.id === id)
    return job && terminal.includes(job.status)
  })
) {
  throw new Error('Timed out waiting for packaged jobs to settle')
}
await page.waitForTimeout(300)
jobs = await page.evaluate(async () => await window.pixelsound.jobs.list())
console.log(
  'Jobs:',
  jobs.map((job) => `${job.sourceName}:${job.status}${job.error ? ` (${job.error})` : ''}`).join(' | ')
)
const imageResult = jobs.find((job) => job.id === imageJob.id)
const audioResult = jobs.find((job) => job.id === audioJob.ids[0])
if (!audioResult) {
  console.log('Audio job ids:', audioJob.ids)
  console.log('All job ids:', jobs.map((job) => job.id))
}

if (!imageResult || imageResult.status !== 'completed') {
  throw new Error(`Packaged image export failed: ${imageResult?.error ?? 'unknown'}`)
}
if (!audioResult || audioResult.status !== 'completed') {
  throw new Error(`Packaged audio export failed: ${audioResult?.error ?? 'unknown'}`)
}
for (const [label, job] of [
  ['image', imageResult],
  ['audio', audioResult]
]) {
  if (!job.outputPath || !fs.existsSync(job.outputPath)) {
    throw new Error(`Packaged ${label} output missing: ${job.outputPath}`)
  }
  const stat = fs.statSync(job.outputPath)
  if (stat.size < 500) throw new Error(`Packaged ${label} output suspiciously small`)
  console.log(`Packaged ${label} export OK (${stat.size} bytes): ${path.basename(job.outputPath)}`)
}

const presetCheck = await page.evaluate(async (recipe) => {
  const saved = await window.pixelsound.presets.saveImage({
    name: 'Smoke preset',
    recipe
  })
  const listed = await window.pixelsound.presets.list()
  const target = listed.image.find((item) => item.name === 'Smoke preset')
  if (!target || saved.image.length !== 1) throw new Error('Preset save/list mismatch')
  await window.pixelsound.settings.update({ imageConcurrency: 1 })
  const reset = await window.pixelsound.settings.reset()
  await window.pixelsound.presets.remove('image', target.id)
  const after = await window.pixelsound.presets.list()
  return { resetConcurrency: reset.imageConcurrency, remaining: after.image.length }
}, imageRecipe)
if (presetCheck.remaining !== 0) throw new Error('Preset remove failed in packaged build')
if (!(presetCheck.resetConcurrency >= 1)) throw new Error('Settings reset failed in packaged build')
console.log('Packaged presets and settings reset IPC OK')

if (pageErrors.length) {
  throw new Error(`Renderer errors: ${pageErrors.join(' | ')}`)
}
console.log('Packaged smoke test passed.')
}
