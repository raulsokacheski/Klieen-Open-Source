import { sessionSecret } from '@/lib/auth/postgres-auth'

export const APP_SESSION_COOKIE = 'klieen_session'

export type SessionAal = 'aal1' | 'aal2'

export type SessionTokenPayload = {
  sub: string
  sid: string
  exp: number
  biz?: boolean
  /** Nível AAL da sessão. Ausente em tokens antigos → trata como aal1. */
  aal?: SessionAal
}

export function sessionPayloadAal(payload: SessionTokenPayload): SessionAal {
  return payload.aal === 'aal2' ? 'aal2' : 'aal1'
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
}

function base64UrlToBytes(value: string): Uint8Array | null {
  const padded = value.replaceAll('-', '+').replaceAll('_', '/')
  const pad = padded.length % 4 === 0 ? '' : '='.repeat(4 - (padded.length % 4))
  try {
    const binary = atob(padded + pad)
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
    return bytes
  } catch {
    return null
  }
}

async function hmacKey(): Promise<CryptoKey | null> {
  const secret = sessionSecret()
  if (!secret) return null
  return crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify'],
  )
}

export async function signSessionToken(payload: SessionTokenPayload): Promise<string | null> {
  const key = await hmacKey()
  if (!key) return null
  const body = bytesToBase64Url(new TextEncoder().encode(JSON.stringify(payload)))
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(body))
  return `v1.${body}.${bytesToBase64Url(new Uint8Array(signature))}`
}

export async function verifySessionToken(token: string | undefined): Promise<SessionTokenPayload | null> {
  if (!token?.startsWith('v1.')) return null
  const [, body, signature] = token.split('.')
  if (!body || !signature) return null
  const key = await hmacKey()
  const signatureBytes = base64UrlToBytes(signature)
  if (!key || !signatureBytes) return null
  const ok = await crypto.subtle.verify(
    'HMAC',
    key,
    signatureBytes.buffer as ArrayBuffer,
    new TextEncoder().encode(body),
  )
  if (!ok) return null
  const bodyBytes = base64UrlToBytes(body)
  if (!bodyBytes) return null
  try {
    const parsed = JSON.parse(new TextDecoder().decode(bodyBytes)) as SessionTokenPayload
    if (!parsed.sub || !parsed.sid || typeof parsed.exp !== 'number') return null
    if (parsed.exp * 1000 <= Date.now()) return null
    return parsed
  } catch {
    return null
  }
}
