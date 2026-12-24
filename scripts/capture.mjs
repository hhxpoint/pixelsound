import { _electron as electron } from 'playwright-core'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { ensureFixtures } from './make-fixtures.mjs'

const root = path.resolve(import.meta.dirname, '..')
const shots = path.join(root, 'docs', 'screenshots')
fs.mkdirSync(shots, { recursive: true })
for (const file of fs.readdirSync(shots)) {
  if (file.endsWith('.png')) fs.rmSync(path.join(shots, file), { force: true })
}
const fixtures = await ensureFixtures()
const demoRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'pixelsound-demo-'))
const outputDir = path.join(demoRoot, 'Pictures', 'Pixelsound')
fs.mkdirSync(outputDir, { recursive: true })
const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'pixelsound-capture-'))
fs.writeFileSync(
  path.join(userData, 'settings.json'),
  JSON.stringify(
    {
      language: 'en',
      theme: 'dark',
      outputMode: 'custom',
      customOutputDir: outputDir,
      imageConcurrency: 3,
      audioConcurrency: 2,
      notifications: false,
      revealAfterExport: false,
      confirmOnClose: false
    },
    null,
    2
  )
)

const executablePath = path.join(root, 'node_modules', 'electron', 'dist', 'electron.exe')
// Host environments that are themselves Electron apps (IDEs, AI assistants)
// leak ELECTRON_RUN_AS_NODE=1, which would make our binary boot as plain
// Node and crash on `electron.app`. Strip it so the app boots as Electron.
const launchEnv = { ...process.env, PIXELSOUND_USER_DATA: userData }
delete launchEnv.ELECTRON_RUN_AS_NODE
delete launchEnv.ELECTRON_NO_ATTACH_CONSOLE
const app = await electron.launch({
  executablePath,
  args: [root],
  env: launchEnv
})
const page = await app.firstWindow()
const failures = []
page.on('pageerror', (error) => {
  failures.push(String(error))
  console.log('[pageerror]', error.message)
})
page.on('console', (message) => {
  if (message.type() === 'error') console.log('[console]', message.text())
})

await app.evaluate(
  ({ dialog }, state) => {
    globalThis.__psStub = state
    dialog.showOpenDialog = async (...args) => {
      const options = args.length >= 2 ? args[1] : args[0]
      const properties = options?.properties ?? []
      if (properties.includes('openDirectory')) {
        return { canceled: false, filePaths: [globalThis.__psStub.folder] }
      }
      const extensions = (options?.filters ?? []).flatMap((filter) => filter.extensions ?? [])
      if (extensions.includes('mp3') || extensions.includes('wav')) {
        return { canceled: false, filePaths: globalThis.__psStub.audio }
      }
      return { canceled: false, filePaths: globalThis.__psStub.images }
    }
    dialog.showMessageBox = async () => ({ response: 0, checkboxChecked: false })
  },
  { images: [fixtures.images[0]], audio: fixtures.audio, folder: outputDir }
)

async function settle(ms = 700) {
  await page.waitForTimeout(ms)
  await page.mouse.move(4, 4)
}

async function screenshot(name) {
  await settle(500)
  await page.screenshot({ path: path.join(shots, name) })
  console.log('captured', name)
}

const VIEW_IDS = {
  Home: 'home',
  'Image Studio': 'studio',
  'Batch Convert': 'batch',
  'Audio Studio': 'audio',
  Queue: 'queue',
  History: 'history',
  Settings: 'settings'
}

async function nav(label) {
  const view = VIEW_IDS[label]
  if (!view) throw new Error(`Unknown view label: ${label}`)
  await page.locator(`button[data-view="${view}"]`).click()
  await settle(400)
}

await page.waitForSelector('text=Studio overview', { timeout: 30_000 })
await page.addStyleTag({
  content: '[data-sonner-toaster]{opacity:0 !important; pointer-events:none !important;}'
})

await nav('Image Studio')
await page.getByRole('button', { name: 'Open image', exact: true }).first().click()
await page.waitForSelector('.checker img[src^="data:image/webp"]', { timeout: 30_000 })
await settle(800)

await page.getByRole('button', { name: 'Filters', exact: true }).click()
await page.locator('button').filter({ hasText: 'Vivid' }).first().click()
await settle(800)
await page.getByRole('button', { name: 'Watermark', exact: true }).click()
await page.locator('section[aria-hidden="false"] aside button[role="switch"]').first().click()
await page.getByRole('button', { name: 'Badge', exact: true }).click()
await settle(300)
await page.getByTestId('preview-rendering').waitFor({ state: 'hidden', timeout: 30_000 })
await page.getByRole('button', { name: 'Adjust', exact: true }).click()
await settle(400)
await screenshot('image-studio.png')

await page.getByRole('button', { name: 'Crop', exact: true }).click()
await page.waitForSelector('text=Crop image', { timeout: 15_000 })
await page.waitForSelector('[data-testid="crop-preview"]', { timeout: 30_000 })
await page.waitForSelector('button:has-text("1:1")', { timeout: 5_000 })
await page.getByRole('button', { name: '1:1', exact: true }).click()
await settle(700)
await screenshot('crop.png')
await page.getByRole('button', { name: 'Cancel', exact: true }).last().click()
await settle(300)

await page.getByRole('button', { name: 'Export', exact: true }).last().click()
await settle(300)
await page.getByRole('button', { name: 'Export image', exact: true }).click()
await page.waitForSelector('text=Reveal', { timeout: 30_000 })
await settle(500)

await nav('Audio Studio')
await page.getByRole('button', { name: 'Add audio', exact: true }).first().click()
await page.waitForSelector('[data-trim-handle]', { timeout: 30_000 })
await settle(500)
await page.getByRole('button', { name: 'Play', exact: true }).click()
await page.waitForTimeout(2500)
const playbackOk = await page.evaluate(() => {
  const audio = document.querySelector('audio')
  return Boolean(audio && audio.readyState >= 2 && !audio.paused && audio.currentTime > 0.05)
})
const pause = page.getByRole('button', { name: 'Pause', exact: true })
if (await pause.count()) await pause.click()
if (!playbackOk) throw new Error('Audio proxy playback failed')
console.log('audio proxy playback verified')
await page.getByRole('button', { name: 'Podcast', exact: true }).click()
await settle(400)
const startField = page.getByTestId('trim-start')
const endField = page.getByTestId('trim-end')
await startField.fill('2')
await startField.press('Tab')
await endField.fill('12')
await endField.press('Tab')
await settle(300)
const waveformBox = await page.getByTestId('waveform').boundingBox()
if (waveformBox) {
  await page.mouse.click(
    waveformBox.x + waveformBox.width * 0.28,
    waveformBox.y + waveformBox.height * 0.5
  )
}
await settle(500)
await screenshot('audio-studio.png')

const convertButton = page.getByRole('button', { name: /^Convert/ })
const convertBox = await convertButton.boundingBox()
const viewport = await page.evaluate(() => ({
  width: window.innerWidth,
  height: window.innerHeight
}))
if (
  !convertBox ||
  convertBox.y < 0 ||
  convertBox.y + convertBox.height > viewport.height
) {
  throw new Error(`Convert button is not inside the viewport: ${JSON.stringify(convertBox)}`)
}
await convertButton.click()
await page.waitForTimeout(250)
await screenshot('queue-active.png')
await page.waitForTimeout(5000)

await app.evaluate((_electron, images) => {
  globalThis.__psStub.images = images
}, fixtures.images)
await nav('Batch Convert')
await page.getByRole('button', { name: 'Add images', exact: true }).first().click()
await page.waitForSelector('text=demo-dunes.jpg', { timeout: 30_000 })
await page.getByRole('button', { name: 'Web', exact: true }).click()
await settle(600)
await screenshot('batch.png')
await page.getByRole('button', { name: /^Start conversion/ }).click()
await page.waitForTimeout(4500)

await nav('Queue')
await settle(700)
await screenshot('queue.png')

await nav('History')
await page
  .locator('section[aria-hidden="false"]')
  .getByText('demo-ridge.jpg')
  .first()
  .waitFor({ timeout: 15_000 })
await screenshot('history.png')

await nav('Settings')
await settle(900)
await screenshot('settings.png')

await nav('Home')
await page
  .waitForFunction(
    () =>
      document
        .querySelector('[data-testid="optical-bench"]')
        ?.getAttribute('data-fallback') === 'false',
    undefined,
    { timeout: 30_000 }
  )
  .catch(() => {})
await settle(900)
await screenshot('home.png')

await app.close()
if (failures.length) {
  console.error('Page errors:', failures)
  process.exitCode = 1
}
console.log('Done. Screenshots in', shots)
