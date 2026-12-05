/**
 * Server-only AES-256-GCM field-level encryption for sensitive PII (CPF).
 *
 * Requires the environment variable PROFILE_ENCRYPTION_KEY:
 *   - Must be a 64-character hex string representing 32 random bytes.
 *   - Generate with: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
 *   - Add to .env.local and to your production secrets manager.
 *   - NEVER prefix with NEXT_PUBLIC_ — this is server-only.
 *
 * Ciphertext format stored in DB:  base64(iv) : base64(ciphertext) : base64(authTag)
 */

import 'server-only'
import { createCipheriv, createDecipheriv, randomBytes } from 'crypto'

const ALGORITHM = 'aes-256-gcm'
const IV_BYTES = 16

function getKey(): Buffer {
  const hex = process.env.PROFILE_ENCRYPTION_KEY
  if (!hex) throw new Error('PROFILE_ENCRYPTION_KEY env var is not set')
  const buf = Buffer.from(hex, 'hex')
  if (buf.length !== 32) {
    throw new Error('PROFILE_ENCRYPTION_KEY must be 64 hex characters (32 bytes)')
  }
  return buf
}

/** Encrypt a plaintext string. Returns '' for empty input. */
export function encryptField(plaintext: string): string {
  if (!plaintext) return ''
  const key = getKey()
  const iv = randomBytes(IV_BYTES)
  const cipher = createCipheriv(ALGORITHM, key, iv)
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()
  return `${iv.toString('base64')}:${encrypted.toString('base64')}:${tag.toString('base64')}`
}

/** Decrypt a ciphertext produced by encryptField. Returns '' for empty/invalid input. */
export function decryptField(ciphertext: string): string {
  if (!ciphertext) return ''
  const parts = ciphertext.split(':')
  if (parts.length !== 3) return ''
  const [ivB64, encB64, tagB64] = parts
  const key = getKey()
  const iv = Buffer.from(ivB64, 'base64')
  const encrypted = Buffer.from(encB64, 'base64')
  const tag = Buffer.from(tagB64, 'base64')
  const decipher = createDecipheriv(ALGORITHM, key, iv)
  decipher.setAuthTag(tag)
  return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8')
}
