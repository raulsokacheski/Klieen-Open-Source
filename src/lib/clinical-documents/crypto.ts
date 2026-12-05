import {
  decryptModuleData,
  decryptText,
  encryptModuleData,
  encryptText,
} from '@/lib/actions/prontuario-crypto'
import { sanitizeClinicalHtml } from '@/lib/security/sanitize-clinical-html'

export { decryptModuleData, decryptText, encryptModuleData, encryptText }

export function encryptClinicalPayload<T extends Record<string, unknown>>(payload: T) {
  return encryptModuleData(payload)
}

export function decryptClinicalPayload(raw: Record<string, unknown>): Record<string, unknown> {
  return decryptModuleData(raw)
}

export function encryptRenderedHtml(html: string): string | null {
  const sanitized = sanitizeClinicalHtml(html)
  if (!sanitized) return null
  return encryptText(sanitized)
}

export function decryptRenderedHtml(value: string | null | undefined): string {
  if (!value) return ''
  return sanitizeClinicalHtml(decryptText(value))
}
