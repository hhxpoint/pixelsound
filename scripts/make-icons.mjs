import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'
import pngToIco from 'png-to-ico'

const root = path.resolve(import.meta.dirname, '..')
const svg = await readFile(path.join(root, 'build', 'icon.svg'))
const sizes = [16, 24, 32, 48, 64, 128, 256, 512, 1024]
const outDir = path.join(root, 'build')
const pngPaths = []

for (const size of sizes) {
  const target = path.join(outDir, size === 1024 ? 'icon.png' : `icon-${size}.png`)
  await sharp(svg, { density: 384 }).resize(size, size).png().toFile(target)
  if (size <= 256) pngPaths.push(target)
}

await sharp(svg, { density: 384 }).resize(1024, 1024).png().toFile(path.join(outDir, 'icon.png'))
await writeFile(path.join(outDir, 'icon.ico'), await pngToIco(pngPaths))
console.log('Icons generated:', sizes.join(', '))
