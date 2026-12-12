#!/usr/bin/env node
/**
 * Fail if any t('key') call targets a JSON object/array without returnObjects.
 * Prevents i18next: "key '…' returned an object instead of string".
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const enPath = path.join(root, 'public/locales/en/translation.json')
const en = JSON.parse(fs.readFileSync(enPath, 'utf8'))

function collectTypes(obj, prefix = '', out = {}) {
  if (obj !== null && typeof obj === 'object' && !Array.isArray(obj)) {
    if (prefix) out[prefix] = 'dict'
    for (const [k, v] of Object.entries(obj)) {
      collectTypes(v, prefix ? `${prefix}.${k}` : k, out)
    }
  } else if (Array.isArray(obj)) {
    if (prefix) out[prefix] = 'list'
  } else if (prefix) {
    out[prefix] = 'leaf'
  }
  return out
}

const types = collectTypes(en)
const objectKeys = new Set(
  Object.entries(types)
    .filter(([, t]) => t === 'dict' || t === 'list')
    .map(([k]) => k)
)

const callRe = /\bt\(\s*(['"`])([a-zA-Z0-9_.]+)\1/g
const collisions = []

function walk(dir) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ent.name === 'node_modules' || ent.name === '.next') continue
    const full = path.join(dir, ent.name)
    if (ent.isDirectory()) {
      walk(full)
      continue
    }
    if (!/\.(tsx?|jsx?)$/.test(ent.name)) continue
    const text = fs.readFileSync(full, 'utf8')
    let m
    callRe.lastIndex = 0
    while ((m = callRe.exec(text))) {
      const key = m[2]
      if (!objectKeys.has(key)) continue
      const window = text.slice(m.index, m.index + 220)
      if (window.includes('returnObjects')) continue
      const line = text.slice(0, m.index).split('\n').length
      collisions.push({
        file: path.relative(root, full),
        line,
        key,
        type: types[key],
      })
    }
  }
}

walk(path.join(root, 'src'))

if (collisions.length) {
  console.error('i18n key collisions (object/list used as string):\n')
  for (const c of collisions) {
    console.error(`  ${c.file}:${c.line}  t('${c.key}') → ${c.type}`)
  }
  console.error(
    '\nFix: rename the nested object (e.g. receive → receivePage) or use a *Label string key.'
  )
  process.exit(1)
}

console.log('i18n key collision check passed.')
