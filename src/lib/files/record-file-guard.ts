import fs from 'node:fs/promises'
import path from 'node:path'

const MAX_BYTES = 5 * 1024 * 1024

const MIME_BY_EXT = {
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.pdf': 'application/pdf',
} as const

export type StoredRecordMime = (typeof MIME_BY_EXT)[keyof typeof MIME_BY_EXT]

export function recordFilesRoot(): string {
  const base = process.env.KLIEEN_DATA_DIR?.trim() || path.join(process.cwd(), 'data')
  return path.resolve(base, 'patient-records')
}

export function displayFileName(raw: string): string {
  const base = path.basename(raw).replace(/[\u0000-\u001f]/g, '').trim()
  const cleaned = base.replace(/[^\p{L}\p{N}._ -]/gu, '')
  return (cleaned || 'arquivo').slice(0, 80)
}

export function sniffRecordFile(bytes: Uint8Array): { mime: StoredRecordMime; ext: string } | null {
  if (bytes.byteLength === 0 || bytes.byteLength > MAX_BYTES) return null
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return { mime: 'image/jpeg', ext: '.jpg' }
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return { mime: 'image/png', ext: '.png' }
  }
  if (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) {
    return { mime: 'application/pdf', ext: '.pdf' }
  }
  if (
    bytes.byteLength > 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return { mime: 'image/webp', ext: '.webp' }
  }
  return null
}

export function resolveRecordPath(storagePath: string): string | null {
  if (!/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|png|webp|pdf)$/i.test(storagePath)) return null
  const root = recordFilesRoot()
  const full = path.resolve(root, storagePath)
  const relative = path.relative(root, full)
  if (relative.startsWith('..') || path.isAbsolute(relative)) return null
  return full
}

export async function writeRecordFile(storagePath: string, bytes: Uint8Array): Promise<void> {
  const full = resolveRecordPath(storagePath)
  if (!full) throw new Error('Caminho de arquivo inválido')
  await fs.mkdir(path.dirname(full), { recursive: true })
  await fs.writeFile(full, bytes)
}

export async function removeRecordFile(storagePath: string): Promise<void> {
  const full = resolveRecordPath(storagePath)
  if (!full) return
  await fs.unlink(full).catch(() => undefined)
}
