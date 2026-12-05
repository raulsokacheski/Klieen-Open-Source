import { createHash, randomBytes } from 'crypto'

export const MFA_BACKUP_CODE_COUNT = 10
export const MFA_BACKUP_CODE_GROUP = 4

function getBackupPepper(): string {
  const pepper = process.env.MFA_BACKUP_CODE_PEPPER ?? process.env.SUPABASE_SECRET_KEY
  if (!pepper) {
    throw new Error('Missing MFA_BACKUP_CODE_PEPPER or SUPABASE_SECRET_KEY')
  }
  return pepper
}

/** Normaliza entrada do usuário: remove hífens/espaços, maiúsculas. */
export function normalizeBackupCodeInput(raw: string): string {
  return raw.replace(/[\s-]/g, '').toUpperCase()
}

export function hashBackupCode(normalizedCode: string): string {
  return createHash('sha256')
    .update(`${getBackupPepper()}:${normalizedCode}`)
    .digest('hex')
}

/** Gera códigos legíveis (ex.: ABCD-EFGH), 8 caracteres Base32-like. */
export function generateBackupCodes(count = MFA_BACKUP_CODE_COUNT): string[] {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const codes: string[] = []
  const seen = new Set<string>()

  while (codes.length < count) {
    const bytes = randomBytes(8)
    let raw = ''
    for (let i = 0; i < 8; i++) {
      raw += alphabet[bytes[i]! % alphabet.length]
    }
    if (seen.has(raw)) continue
    seen.add(raw)
    codes.push(`${raw.slice(0, MFA_BACKUP_CODE_GROUP)}-${raw.slice(MFA_BACKUP_CODE_GROUP)}`)
  }

  return codes
}

export function isValidBackupCodeFormat(raw: string): boolean {
  const n = normalizeBackupCodeInput(raw)
  return /^[A-Z2-9]{8}$/.test(n)
}

export function formatBackupCodesForDownload(codes: string[]): string {
  return [
    'Klieen — códigos de backup (2FA)',
    'Guarde em local seguro. Cada código só pode ser usado uma vez.',
    '',
    ...codes.map((c, i) => `${String(i + 1).padStart(2, '0')}. ${c}`),
    '',
    `Gerado em: ${new Date().toISOString()}`,
  ].join('\n')
}
