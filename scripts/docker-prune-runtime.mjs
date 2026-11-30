#!/usr/bin/env node
/**
 * Shrink the runtime image without changing app behavior:
 * - drop musl sharp binaries (debian/glibc image)
 * - drop unused @icons-pack icon files (keep only icons we import)
 * - drop Prisma client extras not needed at runtime
 * - drop docs / source maps / TypeScript stubs from node_modules
 */
import fs from 'node:fs'
import path from 'node:path'

const root = process.cwd()

function rm(p) {
  fs.rmSync(p, { recursive: true, force: true })
}

function walk(dir, onFile) {
  if (!fs.existsSync(dir)) return
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) walk(full, onFile)
    else onFile(full)
  }
}

function pruneMuslSharp(base) {
  const img = path.join(base, '@img')
  if (!fs.existsSync(img)) return
  for (const name of fs.readdirSync(img)) {
    if (name.includes('musl')) rm(path.join(img, name))
  }
}

function pruneIcons(pkgRoot, keep) {
  if (!fs.existsSync(pkgRoot)) return
  const iconsDir = path.join(pkgRoot, 'icons')
  if (fs.existsSync(iconsDir)) {
    for (const file of fs.readdirSync(iconsDir)) {
      const base = file.replace(/\.(mjs|cjs|d\.ts)$/, '')
      if (!keep.has(base)) rm(path.join(iconsDir, file))
    }
  }

  const mjs = [...keep]
    .map((name) => `export { default as ${name}, defaultColor as ${name}Hex } from './icons/${name}.mjs';`)
    .join('\n')
  const cjs = [
    `'use strict';`,
    ...[...keep].flatMap((name) => [
      `const ${name}Mod = require('./icons/${name}.cjs');`,
      `exports.${name} = ${name}Mod.default;`,
      `exports.${name}Hex = ${name}Mod.defaultColor;`,
    ]),
  ].join('\n')

  fs.writeFileSync(path.join(pkgRoot, 'index.mjs'), `${mjs}\n`)
  fs.writeFileSync(path.join(pkgRoot, 'index.cjs'), `${cjs}\n`)
  // Keep types usable for tooling; runtime does not need the full declaration dump.
  fs.writeFileSync(
    path.join(pkgRoot, 'index.d.ts'),
    [...keep]
      .map(
        (name) =>
          `export { default as ${name}, defaultColor as ${name}Hex } from './icons/${name}';`
      )
      .join('\n') + '\n'
  )
}

function prunePrismaClient(base) {
  const client = path.join(base, '.prisma', 'client')
  if (!fs.existsSync(client)) return
  for (const name of fs.readdirSync(client)) {
    if (
      name === 'deno' ||
      name.startsWith('wasm') ||
      name.startsWith('edge') ||
      name.endsWith('.d.ts')
    ) {
      rm(path.join(client, name))
    }
  }
}

function pruneNoise(base) {
  walk(base, (file) => {
    const baseName = path.basename(file)
    if (
      baseName.endsWith('.map') ||
      baseName.endsWith('.md') ||
      baseName === 'LICENSE' ||
      baseName === 'LICENSE.txt' ||
      baseName === 'CHANGELOG.md' ||
      baseName === 'CHANGES' ||
      baseName === 'Makefile'
    ) {
      rm(file)
    }
  })
}

const keepIcons = new Set(['SiGithub'])

for (const modules of [
  path.join(root, 'node_modules'),
  path.join(root, '.next', 'node_modules'),
]) {
  pruneMuslSharp(modules)
  pruneIcons(path.join(modules, '@icons-pack', 'react-simple-icons'), keepIcons)
  prunePrismaClient(modules)
  // @bitauth ships large VMB test fixtures unused at runtime
  rm(path.join(modules, '@bitauth', 'libauth', 'build', 'lib', 'vmb-tests'))
  pruneNoise(modules)
}

// Runtime does not need the yarn lockfile; migrate uses the local prisma binary.
rm(path.join(root, 'yarn.lock'))

// Standalone tracing can copy unused source trees into the image.
for (const extra of ['src', 'tests', 'docs', 'coverage']) {
  rm(path.join(root, extra))
}

console.log('docker-prune-runtime: done')
