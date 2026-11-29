import fs from 'node:fs'
import path from 'node:path'

const root = path.resolve(import.meta.dirname, '..')
const renderer = path.join(root, 'src/renderer/src')
const files = []
function walk(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const full = path.join(directory, entry.name)
    if (entry.isDirectory()) walk(full)
    else if (/\.(tsx|ts)$/.test(entry.name)) files.push(full)
  }
}
walk(renderer)

const usage = new Set()
for (const file of files) {
  const source = fs.readFileSync(file, 'utf8')
  for (const match of source.matchAll(/\bt\(\s*'((?:\\'|[^'])*)'/g)) {
    usage.add(match[1].replace(/\\'/g, "'"))
  }
  for (const match of source.matchAll(/\bt\(\s*"([^"]+)"/g)) {
    usage.add(match[1])
  }
}

const i18n = fs.readFileSync(path.join(renderer, 'lib/i18n.ts'), 'utf8')
const keys = new Map()
for (const line of i18n.split(/\r?\n/)) {
  const match = /^\s*(?:'((?:\\'|[^'])*)'|([A-Za-z_$][\w$]*))\s*:/.exec(line)
  if (match) {
    const key = (match[1] ?? match[2]).replace(/\\'/g, "'")
    keys.set(key, (keys.get(key) ?? 0) + 1)
  }
}

const duplicate = [...keys.entries()].filter(([, count]) => count > 1).map(([key]) => key)
const missing = [...usage].filter((key) => !keys.has(key)).sort()

console.log(`Duplicate keys (${duplicate.length}):`)
for (const key of duplicate) console.log(`  ${JSON.stringify(key)}`)
console.log(`\nMissing Chinese translations (${missing.length}):`)
for (const key of missing) console.log(`  ${JSON.stringify(key)}`)

if (duplicate.length || missing.length) process.exitCode = 1
