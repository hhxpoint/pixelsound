import { _electron as electron } from 'playwright-core'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const root = path.resolve(import.meta.dirname, '..')
const artifacts = path.join(root, 'tests', '.artifacts')
fs.mkdirSync(artifacts, { recursive: true })
const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'pixelsound-smoke-'))

const executablePath = path.join(root, 'node_modules', 'electron', 'dist', 'electron.exe')
const app = await electron.launch({
  executablePath,
  args: [root],
  env: { ...process.env, PIXELSOUND_USER_DATA: userData }
})

const page = await app.firstWindow()
page.on('console', (message) => console.log(`[console:${message.type()}]`, message.text()))
page.on('pageerror', (error) => console.log('[pageerror]', error.stack ?? error.message))
await page.waitForTimeout(2500)
console.log('title:', await page.title())
const text = (await page.locator('body').innerText()).slice(0, 900)
console.log('body:', text)
await page.screenshot({ path: path.join(artifacts, 'smoke-home.png') })
await app.close()
console.log('screenshot:', path.join(artifacts, 'smoke-home.png'))
