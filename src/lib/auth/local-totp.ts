/**
 * MFA TOTP local (Postgres) — enroll / challenge / verify / unenroll / listFactors.
 * Segredo cifrado com PROFILE_ENCRYPTION_KEY (encryptField). Sem SMTP.
 */
import 'server-only'

import { randomUUID } from 'node:crypto'
import * as OTPAuth from 'otpauth'
import QRCode from 'qrcode'

import { decryptField, encryptField } from '@/lib/crypto'
import { queryAdmin } from '@/lib/db/client'

const TOTP_ISSUER = 'Klieen'
const CHALLENGE_TTL_MINUTES = 5

export type TotpFactorRow = {
  id: string
  user_id: string
  friendly_name: string
  factor_type: string
  status: string
  secret_enc: string
  created_at: string
  updated_at: string
  verified_at: string | null
}

export type TotpFactorPublic = {
  id: string
  friendly_name: string
  factor_type: 'totp'
  status: string
  created_at: string
  updated_at: string
}

type AuthError = { message: string }

function err(message: string): { data: null; error: AuthError } {
  return { data: null, error: { message } }
}

function toPublicFactor(row: TotpFactorRow): TotpFactorPublic {
  return {
    id: row.id,
    friendly_name: row.friendly_name,
    factor_type: 'totp',
    status: row.status,
    created_at: row.created_at,
    updated_at: row.updated_at,
  }
}

function buildTotp(secretBase32: string, label: string): OTPAuth.TOTP {
  return new OTPAuth.TOTP({
    issuer: TOTP_ISSUER,
    label: label || 'conta',
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret: OTPAuth.Secret.fromBase32(secretBase32),
  })
}

function validateTotpCode(secretBase32: string, code: string, label: string): boolean {
  const normalized = code.replace(/\s/g, '')
  if (!/^\d{6}$/.test(normalized)) return false
  const totp = buildTotp(secretBase32, label)
  const delta = totp.validate({ token: normalized, window: 1 })
  return delta !== null
}

async function loadFactorForUser(
  userId: string,
  factorId: string,
): Promise<TotpFactorRow | null> {
  const rows = await queryAdmin<TotpFactorRow>(
    `SELECT id, user_id, friendly_name, factor_type, status, secret_enc,
            created_at::text, updated_at::text, verified_at::text
       FROM public.app_user_totp_factors
      WHERE id = $1 AND user_id = $2`,
    [factorId, userId],
  )
  return rows[0] ?? null
}

export async function hasVerifiedTotpFactor(userId: string): Promise<boolean> {
  const rows = await queryAdmin<{ id: string }>(
    `SELECT id FROM public.app_user_totp_factors
      WHERE user_id = $1 AND status = 'verified'
      LIMIT 1`,
    [userId],
  )
  return Boolean(rows[0])
}

export async function listTotpFactors(userId: string) {
  const rows = await queryAdmin<TotpFactorRow>(
    `SELECT id, user_id, friendly_name, factor_type, status, secret_enc,
            created_at::text, updated_at::text, verified_at::text
       FROM public.app_user_totp_factors
      WHERE user_id = $1
      ORDER BY created_at ASC`,
    [userId],
  )
  const all = rows.map(toPublicFactor)
  const totp = all.filter((f) => f.status === 'verified')
  return {
    data: { totp, phone: [] as TotpFactorPublic[], all },
    error: null as AuthError | null,
  }
}

export async function enrollTotpFactor(
  userId: string,
  email: string | null,
  input?: { factorType?: string; friendlyName?: string },
) {
  if (input?.factorType && input.factorType !== 'totp') {
    return err('Tipo de fator não suportado neste ambiente.')
  }

  const verified = await queryAdmin<{ id: string }>(
    `SELECT id FROM public.app_user_totp_factors
      WHERE user_id = $1 AND status = 'verified'
      LIMIT 1`,
    [userId],
  )
  if (verified[0]) {
    return err('A autenticação em dois fatores já está ativa.')
  }

  const secret = new OTPAuth.Secret({ size: 20 })
  const secretBase32 = secret.base32
  const friendlyName = (input?.friendlyName ?? 'App autenticador').trim() || 'App autenticador'
  const label = (email ?? 'conta').trim() || 'conta'
  const totp = buildTotp(secretBase32, label)
  const uri = totp.toString()

  let qrCode: string
  try {
    qrCode = await QRCode.toDataURL(uri)
  } catch {
    return err('Não foi possível gerar o QR Code. Tente novamente.')
  }

  let secretEnc: string
  try {
    secretEnc = encryptField(secretBase32)
  } catch {
    return err('Criptografia de fator indisponível neste ambiente.')
  }
  if (!secretEnc) {
    return err('Criptografia de fator indisponível neste ambiente.')
  }

  const id = randomUUID()
  try {
    await queryAdmin(
      `INSERT INTO public.app_user_totp_factors
         (id, user_id, friendly_name, factor_type, status, secret_enc)
       VALUES ($1, $2, $3, 'totp', 'unverified', $4)`,
      [id, userId, friendlyName, secretEnc],
    )
  } catch (error) {
    console.error('mfa enroll:', error instanceof Error ? error.message : 'falha')
    return err('Não foi possível iniciar a configuração do autenticador.')
  }

  return {
    data: {
      id,
      type: 'totp' as const,
      friendly_name: friendlyName,
      totp: {
        qr_code: qrCode,
        secret: secretBase32,
        uri,
      },
    },
    error: null as AuthError | null,
  }
}

export async function challengeTotpFactor(userId: string, input?: { factorId?: string }) {
  const factorId = input?.factorId?.trim() ?? ''
  if (!factorId) return err('Fator inválido.')

  const factor = await loadFactorForUser(userId, factorId)
  if (!factor) return err('Fator não encontrado.')

  const id = randomUUID()
  try {
    await queryAdmin(
      `INSERT INTO public.app_user_totp_challenges (id, factor_id, user_id, expires_at)
       VALUES ($1, $2, $3, now() + ($4::text || ' minutes')::interval)`,
      [id, factorId, userId, String(CHALLENGE_TTL_MINUTES)],
    )
  } catch (error) {
    console.error('mfa challenge:', error instanceof Error ? error.message : 'falha')
    return err('Não foi possível iniciar a verificação.')
  }

  const expiresAt = new Date(Date.now() + CHALLENGE_TTL_MINUTES * 60_000).toISOString()
  return {
    data: { id, type: 'totp' as const, expires_at: expiresAt },
    error: null as AuthError | null,
  }
}

export async function verifyTotpFactor(
  userId: string,
  input?: { factorId?: string; challengeId?: string; code?: string },
) {
  const factorId = input?.factorId?.trim() ?? ''
  const challengeId = input?.challengeId?.trim() ?? ''
  const code = (input?.code ?? '').replace(/\s/g, '')

  if (!factorId || !challengeId) return err('Sessão de verificação inválida.')
  if (!/^\d{6}$/.test(code)) return err('Código inválido. Verifique o app autenticador e tente novamente.')

  const challenges = await queryAdmin<{ id: string; factor_id: string }>(
    `SELECT id, factor_id
       FROM public.app_user_totp_challenges
      WHERE id = $1 AND user_id = $2 AND factor_id = $3 AND expires_at > now()`,
    [challengeId, userId, factorId],
  )
  if (!challenges[0]) {
    return err('Desafio expirado ou inválido. Tente novamente.')
  }

  const factor = await loadFactorForUser(userId, factorId)
  if (!factor) return err('Fator não encontrado.')

  let secretBase32: string
  try {
    secretBase32 = decryptField(factor.secret_enc)
  } catch {
    return err('Não foi possível validar o código. Tente novamente.')
  }
  if (!secretBase32) {
    return err('Não foi possível validar o código. Tente novamente.')
  }

  if (!validateTotpCode(secretBase32, code, factor.friendly_name)) {
    return err('Código inválido. Verifique o app autenticador e tente novamente.')
  }

  await queryAdmin(`DELETE FROM public.app_user_totp_challenges WHERE id = $1`, [challengeId])

  if (factor.status !== 'verified') {
    try {
      await queryAdmin(
        `UPDATE public.app_user_totp_factors
            SET status = 'verified',
                verified_at = now(),
                updated_at = now()
          WHERE id = $1 AND user_id = $2 AND status = 'unverified'`,
        [factorId, userId],
      )
    } catch (error) {
      console.error('mfa verify:', error instanceof Error ? error.message : 'falha')
      return err('Não foi possível ativar o autenticador. Tente novamente.')
    }
  }

  return {
    data: {
      id: challengeId,
      factor_type: 'totp' as const,
    },
    error: null as AuthError | null,
  }
}

export async function unenrollTotpFactor(userId: string, input?: { factorId?: string }) {
  const factorId = input?.factorId?.trim() ?? ''
  if (!factorId) return err('Fator inválido.')

  const deleted = await queryAdmin<{ id: string }>(
    `DELETE FROM public.app_user_totp_factors
      WHERE id = $1 AND user_id = $2
      RETURNING id`,
    [factorId, userId],
  )
  if (!deleted[0]) return err('Fator não encontrado.')

  return { data: { id: factorId }, error: null as AuthError | null }
}
