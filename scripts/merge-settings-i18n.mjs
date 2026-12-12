import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const fragDir = path.join(root, 'public/locales/_fragments')
const settingsEn = JSON.parse(fs.readFileSync(path.join(fragDir, 'settings.en.json'), 'utf8'))
const settingsZh = JSON.parse(fs.readFileSync(path.join(fragDir, 'settings.zh.json'), 'utf8'))

function deepMergeMissing(target, source) {
  for (const key of Object.keys(source)) {
    const sv = source[key]
    if (!(key in target) || target[key] === undefined || target[key] === null) {
      target[key] = sv
      continue
    }
  const tv = target[key]
    if (
      sv &&
      typeof sv === 'object' &&
      !Array.isArray(sv) &&
      tv &&
      typeof tv === 'object' &&
      !Array.isArray(tv)
    ) {
      deepMergeMissing(tv, sv)
    }
  }
}

const localesDir = path.join(root, 'public/locales')
const otherLangs = ['ja', 'ko', 'es', 'fr', 'pt', 'ru', 'hi']

for (const lang of ['en', 'zh', ...otherLangs]) {
  const file = path.join(localesDir, lang, 'translation.json')
  const data = JSON.parse(fs.readFileSync(file, 'utf8'))
  if (lang === 'en') {
    data.settings = settingsEn
  } else if (lang === 'zh') {
    data.settings = settingsZh
  } else {
    if (!data.settings || typeof data.settings !== 'object') data.settings = {}
    deepMergeMissing(data.settings, settingsEn)
  }
  fs.writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`)
}

console.log('Merged settings into', ['en', 'zh', ...otherLangs].join(', '))