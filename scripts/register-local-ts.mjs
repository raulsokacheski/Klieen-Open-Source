/**
 * Resolve @/ e imports sem extensão, e tira server-only / next do caminho do smoke.
 */
import fs from 'node:fs'
import path from 'node:path'
import { registerHooks } from 'node:module'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const empty = new URL('./server-only-empty.cjs', import.meta.url).href
const headersStub = new URL('./next-headers-stub.mjs', import.meta.url).href
const cacheStub = new URL('./next-cache-stub.mjs', import.meta.url).href
const navigationStub = new URL('./next-navigation-stub.mjs', import.meta.url).href

function existingFile(base) {
  const candidates = [
    base,
    `${base}.ts`,
    `${base}.tsx`,
    `${base}.js`,
    `${base}.mjs`,
    `${base}.cjs`,
    `${base}.json`,
    path.join(base, 'index.ts'),
    path.join(base, 'index.tsx'),
    path.join(base, 'index.js'),
  ]
  for (const file of candidates) {
    try {
      if (fs.statSync(file).isFile()) return file
    } catch {
      // próximo candidato
    }
  }
  return null
}

function parentInProject(parentURL) {
  if (!parentURL?.startsWith('file:')) return false
  const file = path.normalize(fileURLToPath(parentURL))
  if (file.includes(`${path.sep}node_modules${path.sep}`)) return false
  return file.startsWith(path.normalize(root))
}

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === 'server-only') return { shortCircuit: true, url: empty }
    if (specifier === 'next/headers') return { shortCircuit: true, url: headersStub }
    if (specifier === 'next/cache') return { shortCircuit: true, url: cacheStub }
    if (specifier === 'next/navigation') return { shortCircuit: true, url: navigationStub }
    // Node ESM exige extensão; o pacote `next` exporta sem `.js` e o smoke quebra no handler direto.
    if (specifier === 'next/server') {
      return { shortCircuit: true, url: pathToFileURL(path.join(root, 'node_modules/next/server.js')).href }
    }

    let abs = null
    if (specifier.startsWith('@/')) {
      abs = path.join(root, 'src', specifier.slice(2))
    } else if (specifier.startsWith('.') && parentInProject(context.parentURL)) {
      abs = path.resolve(path.dirname(fileURLToPath(context.parentURL)), specifier)
    }
    if (abs) {
      const file = existingFile(abs)
      if (file) return { shortCircuit: true, url: pathToFileURL(file).href }
    }
    return nextResolve(specifier, context)
  },
})
