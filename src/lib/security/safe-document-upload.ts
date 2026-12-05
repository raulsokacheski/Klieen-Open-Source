/**
 * Validação de uploads de documentos (verificação de conta, etc.).
 * Camadas: extensão, MIME declarado, assinatura binária (magic bytes) e padrões perigosos.
 */

export const SAFE_DOCUMENT_MAX_BYTES_DEFAULT = 8 * 1024 * 1024

export const SAFE_DOCUMENT_ACCEPT =
  'application/pdf,image/jpeg,image/png,image/webp,.pdf,.png,.jpg,.jpeg,.webp'

export const SAFE_DOCUMENT_FORMATS_LABEL = 'PDF, JPG, PNG ou WebP'

export type SafeDocumentKind = 'pdf' | 'jpeg' | 'png' | 'webp'

type ByteSource = Buffer | Uint8Array

const ALLOWED_MIME_BY_KIND: Record<SafeDocumentKind, string> = {
  pdf: 'application/pdf',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
}

const ALLOWED_MIME = new Set(Object.values(ALLOWED_MIME_BY_KIND))

const ALLOWED_EXT = new Set(['pdf', 'png', 'jpg', 'jpeg', 'webp'])

/** Extensões perigosas em qualquer parte do nome (ex.: foto.pdf.exe). */
const DANGEROUS_EXTENSIONS = new Set([
  'exe',
  'msi',
  'bat',
  'cmd',
  'com',
  'scr',
  'ps1',
  'vbs',
  'js',
  'mjs',
  'cjs',
  'jar',
  'apk',
  'dmg',
  'app',
  'deb',
  'rpm',
  'sh',
  'bash',
  'php',
  'phtml',
  'asp',
  'aspx',
  'jsp',
  'html',
  'htm',
  'xhtml',
  'svg',
  'xml',
  'zip',
  'rar',
  '7z',
  'gz',
  'tar',
  'bz2',
  'iso',
  'dll',
  'sys',
  'hta',
  'lnk',
  'reg',
  'docm',
  'xlsm',
  'pptm',
])

const DANGEROUS_START_SIGNATURES: Array<{ label: string; bytes: number[] }> = [
  { label: 'executável Windows', bytes: [0x4d, 0x5a] },
  { label: 'executável ELF', bytes: [0x7f, 0x45, 0x4c, 0x46] },
  { label: 'arquivo compactado', bytes: [0x50, 0x4b, 0x03, 0x04] },
  { label: 'arquivo compactado', bytes: [0x50, 0x4b, 0x05, 0x06] },
  { label: 'arquivo compactado', bytes: [0x50, 0x4b, 0x07, 0x08] },
]

const DANGEROUS_PDF_MARKERS = [
  '/javascript',
  '/js',
  '/launch',
  '/openaction',
  '/embeddedfile',
]

const DANGEROUS_CONTENT_SNIPPETS = [
  '<script',
  'javascript:',
  '<!doctype html',
  '<html',
  '<svg',
  '<?php',
  '#!/bin/',
  '#!/usr/bin/',
]

function byteLength(source: ByteSource): number {
  return source.length
}

function byteAt(source: ByteSource, index: number): number {
  return source[index] ?? 0
}

function startsWith(source: ByteSource, bytes: number[]): boolean {
  if (byteLength(source) < bytes.length) return false
  for (let i = 0; i < bytes.length; i += 1) {
    if (byteAt(source, i) !== bytes[i]) return false
  }
  return true
}

function asciiSlice(source: ByteSource, start: number, end: number): string {
  const limit = Math.min(end, byteLength(source))
  let out = ''
  for (let i = start; i < limit; i += 1) {
    const code = byteAt(source, i)
    if (code < 32 || code > 126) {
      out += ' '
      continue
    }
    out += String.fromCharCode(code)
  }
  return out
}

function normalizeMime(mimeType: string): string {
  return mimeType.toLowerCase().split(';')[0].trim()
}

function fileNameParts(fileName: string): { baseName: string; extension: string; segments: string[] } {
  const trimmed = fileName.trim()
  const segments = trimmed
    .split('.')
    .map((part) => part.trim().toLowerCase())
    .filter(Boolean)
  const extension = segments.length > 1 ? (segments[segments.length - 1] ?? '') : ''
  const baseName = trimmed.replace(/[/\\]/g, '_')
  return { baseName, extension, segments }
}

export function sanitizeUploadFileName(fileName: string, maxLength = 120): string {
  return fileName.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, maxLength)
}

export function detectDocumentKind(source: ByteSource): SafeDocumentKind | null {
  if (startsWith(source, [0x25, 0x50, 0x44, 0x46, 0x2d])) return 'pdf'
  if (startsWith(source, [0xff, 0xd8, 0xff])) return 'jpeg'
  if (startsWith(source, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'png'

  if (
    startsWith(source, [0x52, 0x49, 0x46, 0x46]) &&
    byteLength(source) >= 12 &&
    asciiSlice(source, 8, 12).trim() === 'WEBP'
  ) {
    return 'webp'
  }

  return null
}

function validateFileNameSecurity(fileName: string): string | null {
  const trimmed = fileName.trim()
  if (!trimmed) return 'Nome de arquivo inválido.'

  if (trimmed.includes('/') || trimmed.includes('\\') || trimmed.includes('\0')) {
    return 'Nome de arquivo inválido.'
  }

  const { extension, segments } = fileNameParts(trimmed)
  if (!extension || !ALLOWED_EXT.has(extension)) {
    return `Formato não permitido. Envie ${SAFE_DOCUMENT_FORMATS_LABEL}.`
  }

  for (const segment of segments) {
    if (DANGEROUS_EXTENSIONS.has(segment)) {
      return 'Nome de arquivo não permitido.'
    }
  }

  if (segments.length > 2) {
    const penultimate = segments[segments.length - 2]
    if (penultimate && DANGEROUS_EXTENSIONS.has(penultimate)) {
      return 'Nome de arquivo não permitido.'
    }
  }

  return null
}

function validateDeclaredMime(declaredMime: string, detectedKind: SafeDocumentKind): string | null {
  const mime = normalizeMime(declaredMime)
  if (!mime || !ALLOWED_MIME.has(mime)) {
    return `Formato não permitido. Envie ${SAFE_DOCUMENT_FORMATS_LABEL}.`
  }

  const expected = ALLOWED_MIME_BY_KIND[detectedKind]
  if (mime !== expected) {
    return 'O tipo informado do arquivo não corresponde ao conteúdo real.'
  }

  return null
}

function scanDangerousStartSignatures(source: ByteSource): string | null {
  for (const signature of DANGEROUS_START_SIGNATURES) {
    if (startsWith(source, signature.bytes)) {
      return 'Arquivo bloqueado por motivos de segurança.'
    }
  }
  return null
}

function scanDangerousContent(source: ByteSource): string | null {
  const window = Math.min(byteLength(source), 256 * 1024)
  const ascii = asciiSlice(source, 0, window).toLowerCase()

  for (const snippet of DANGEROUS_CONTENT_SNIPPETS) {
    if (ascii.includes(snippet)) {
      return 'Arquivo bloqueado por motivos de segurança.'
    }
  }

  return null
}

function scanDangerousPdfFeatures(source: ByteSource): string | null {
  const window = Math.min(byteLength(source), 512 * 1024)
  const ascii = asciiSlice(source, 0, window).toLowerCase()

  for (const marker of DANGEROUS_PDF_MARKERS) {
    if (ascii.includes(marker)) {
      return 'PDF com conteúdo executável ou incorporado não é permitido.'
    }
  }

  return null
}

export type SafeDocumentValidationResult =
  | { ok: true; kind: SafeDocumentKind; normalizedMime: string; safeFileName: string }
  | { ok: false; error: string }

export function validateSafeDocumentUpload(input: {
  fileName: string
  declaredMime: string
  buffer: ByteSource
  maxBytes?: number
}): SafeDocumentValidationResult {
  const maxBytes = input.maxBytes ?? SAFE_DOCUMENT_MAX_BYTES_DEFAULT

  if (!Number.isFinite(byteLength(input.buffer)) || byteLength(input.buffer) === 0) {
    return { ok: false, error: 'Selecione um arquivo para enviar.' }
  }

  if (byteLength(input.buffer) > maxBytes) {
    return { ok: false, error: `Arquivo muito grande. O limite é ${Math.round(maxBytes / (1024 * 1024))} MB.` }
  }

  const nameError = validateFileNameSecurity(input.fileName)
  if (nameError) return { ok: false, error: nameError }

  const startError = scanDangerousStartSignatures(input.buffer)
  if (startError) return { ok: false, error: startError }

  const detectedKind = detectDocumentKind(input.buffer)
  if (!detectedKind) {
    return { ok: false, error: `Formato não permitido. Envie ${SAFE_DOCUMENT_FORMATS_LABEL}.` }
  }

  const mimeError = validateDeclaredMime(input.declaredMime, detectedKind)
  if (mimeError) return { ok: false, error: mimeError }

  const contentError = scanDangerousContent(input.buffer)
  if (contentError) return { ok: false, error: contentError }

  if (detectedKind === 'pdf') {
    const pdfError = scanDangerousPdfFeatures(input.buffer)
    if (pdfError) return { ok: false, error: pdfError }
  }

  return {
    ok: true,
    kind: detectedKind,
    normalizedMime: ALLOWED_MIME_BY_KIND[detectedKind],
    safeFileName: sanitizeUploadFileName(input.fileName),
  }
}
