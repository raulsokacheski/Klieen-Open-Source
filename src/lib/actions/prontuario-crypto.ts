/** Shared encryption helpers for prontuário server actions (no 'use server' — importable). */

import { encryptField, decryptField } from '@/lib/crypto'

export const ENC_PREFIX = 'enc:'

export function encryptText(plaintext: string): string {
  if (!plaintext) return plaintext
  return ENC_PREFIX + encryptField(plaintext)
}

export function decryptText(value: string): string {
  if (!value) return value
  if (value.startsWith(ENC_PREFIX)) {
    return decryptField(value.slice(ENC_PREFIX.length))
  }
  return value
}

export function encryptModuleData(data: Record<string, unknown>): Record<string, unknown> {
  return { _enc: encryptField(JSON.stringify(data)) }
}

export function decryptModuleData(raw: Record<string, unknown>): Record<string, unknown> {
  if (typeof raw._enc === 'string') {
    try {
      return JSON.parse(decryptField(raw._enc)) as Record<string, unknown>
    } catch {
      return {}
    }
  }
  return raw
}
