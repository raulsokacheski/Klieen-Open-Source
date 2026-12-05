import { createHmac, timingSafeEqual } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

import { sessionSecret } from '@/lib/auth/postgres-auth'

const PUBLIC_BUCKETS = new Set(['business-assets'])

function rootDir(): string {
  return process.env.KLIEEN_DATA_DIR || path.join(process.cwd(), 'data')
}

function safePath(bucket: string, objectPath: string): string | null {
  if (!/^[a-z0-9-]{1,80}$/i.test(bucket)) return null
  if (!objectPath || objectPath.includes('..') || path.isAbsolute(objectPath)) return null
  const full = path.resolve(rootDir(), bucket, objectPath)
  const base = path.resolve(rootDir(), bucket)
  if (!full.startsWith(base + path.sep) && full !== base) return null
  return full
}

function sign(bucket: string, objectPath: string, exp: number, purpose: 'read' | 'upload' = 'read'): string {
  const secret = sessionSecret() || 'klieen-media'
  const prefix = purpose === 'upload' ? 'up:' : ''
  return createHmac('sha256', secret).update(`${prefix}${bucket}:${objectPath}:${exp}`).digest('base64url')
}

export function mediaUrl(bucket: string, objectPath: string, signed: boolean): string {
  const base = (process.env.NEXT_PUBLIC_APP_URL || process.env.NEXT_PUBLIC_SITE_URL || '').replace(/\/$/, '')
  const encoded = objectPath.split('/').map(encodeURIComponent).join('/')
  if (!signed && PUBLIC_BUCKETS.has(bucket)) return `${base}/api/media/${bucket}/${encoded}`
  const exp = Math.floor(Date.now() / 1000) + 60 * 10
  return `${base}/api/media/${bucket}/${encoded}?exp=${exp}&sig=${sign(bucket, objectPath, exp)}`
}

export function uploadMediaUrl(bucket: string, objectPath: string): string {
  const base = (process.env.NEXT_PUBLIC_APP_URL || process.env.NEXT_PUBLIC_SITE_URL || '').replace(/\/$/, '')
  const encoded = objectPath.split('/').map(encodeURIComponent).join('/')
  const exp = Math.floor(Date.now() / 1000) + 60 * 10
  const sig = sign(bucket, objectPath, exp, 'upload')
  return `${base}/api/media/${bucket}/${encoded}?exp=${exp}&sig=${sig}&up=1`
}

export function writeMediaFile(bucket: string, objectPath: string, bytes: Buffer, contentType?: string): boolean {
  const full = safePath(bucket, objectPath)
  if (!full) return false
  fs.mkdirSync(path.dirname(full), { recursive: true })
  fs.writeFileSync(full, bytes)
  if (contentType) fs.writeFileSync(`${full}.type`, contentType)
  return true
}

export function mediaSignatureOk(bucket: string, objectPath: string, exp: string, sig: string, purpose: 'read' | 'upload' = 'read'): boolean {
  const expiry = Number(exp)
  if (!Number.isFinite(expiry) || expiry * 1000 < Date.now()) return false
  const expected = sign(bucket, objectPath, expiry, purpose)
  const a = Buffer.from(expected)
  const b = Buffer.from(sig)
  return a.length === b.length && timingSafeEqual(a, b)
}

export function readMediaFile(bucket: string, objectPath: string): Buffer | null {
  const full = safePath(bucket, objectPath)
  if (!full || !fs.existsSync(full)) return null
  return fs.readFileSync(full)
}

export function isPublicBucket(bucket: string): boolean {
  return PUBLIC_BUCKETS.has(bucket)
}

export function createPgStorage() {
  return {
    from(bucket: string) {
      return {
        async upload(objectPath: string, body: Buffer | ArrayBuffer | Blob, options?: { contentType?: string }) {
          const full = safePath(bucket, objectPath)
          if (!full) return { data: null, error: { message: 'Caminho inválido' } }
          fs.mkdirSync(path.dirname(full), { recursive: true })
          const bytes = Buffer.isBuffer(body)
            ? body
            : Buffer.from(body instanceof ArrayBuffer ? body : await body.arrayBuffer())
          fs.writeFileSync(full, bytes)
          if (options?.contentType) {
            fs.writeFileSync(`${full}.type`, options.contentType)
          }
          return { data: { path: objectPath }, error: null }
        },
        async remove(paths: string[]) {
          for (const objectPath of paths) {
            const full = safePath(bucket, objectPath)
            if (full && fs.existsSync(full)) fs.unlinkSync(full)
          }
          return { data: paths.map((objectPath) => ({ name: objectPath })), error: null }
        },
        getPublicUrl(objectPath: string) {
          return { data: { publicUrl: mediaUrl(bucket, objectPath, false) } }
        },
        async createSignedUploadUrl(objectPath: string) {
          if (!safePath(bucket, objectPath)) return { data: null, error: { message: 'Caminho inválido' } }
          return {
            data: { signedUrl: uploadMediaUrl(bucket, objectPath), token: '', path: objectPath },
            error: null,
          }
        },
        async createSignedUrl(objectPath: string) {
          return { data: { signedUrl: mediaUrl(bucket, objectPath, true) }, error: null }
        },
        async download(objectPath: string) {
          const bytes = readMediaFile(bucket, objectPath)
          if (!bytes) return { data: null, error: { message: 'Arquivo não encontrado' } }
          return { data: bytes, error: null }
        },
      }
    },
  }
}
