import 'server-only'

import { createHash, randomBytes } from 'node:crypto'

import {
  elevateAppSessionToAal2,
  elevateSessionTokenToAal2,
  issueAppSession,
  readAppUserByToken,
  setAppSessionCookie,
} from '@/lib/auth/app-session-store'
import {
  consumeSignupOrInviteToken,
  issueInviteToken,
} from '@/lib/auth/auth-email-tokens'
import {
  buildLocalPasswordResetLink,
  isAuthEmailLogMode,
  logDevAuthEmail,
} from '@/lib/auth/dev-email'
import {
  challengeTotpFactor,
  enrollTotpFactor,
  hasVerifiedTotpFactor,
  listTotpFactors,
  unenrollTotpFactor,
  verifyTotpFactor,
} from '@/lib/auth/local-totp'
import { hashPassword, verifyPassword } from '@/lib/auth/password'
import { consumePasswordResetToken } from '@/lib/auth/password-reset'
import { provisionAppUser, provisionInvitedAppUser } from '@/lib/auth/provision-app-user'
import { sessionPayloadAal, verifySessionToken } from '@/lib/auth/session-token'
import { canDeliverAuthEmail, deliverAuthEmail } from '@/lib/email/auth-mail'
import { isSmtpEmailConfigured } from '@/lib/email/smtp-config'
import { query, queryAdmin } from '@/lib/db/client'

type AuthState = {
  userId: string | null
  email: string | null
  accessToken: string | null
}

type AppUserRow = {
  id: string
  email: string
  password_hash?: string | null
  full_name: string | null
  is_business_account: boolean
  email_confirmed_at?: string | null
  last_sign_in_at?: string | null
}

function toAuthUser(row: AppUserRow) {
  return {
    id: row.id,
    email: row.email,
    aud: 'authenticated',
    role: 'authenticated',
    email_confirmed_at: row.email_confirmed_at ?? null,
    last_sign_in_at: row.last_sign_in_at ?? null,
    identities: [{ provider: 'email', id: row.id }],
    app_metadata: { provider: 'email' },
    user_metadata: {
      full_name: row.full_name ?? undefined,
      is_business_account: row.is_business_account,
    },
  }
}

async function issueSessionForUser(
  state: AuthState,
  userId: string,
  isBusinessAccount: boolean,
) {
  const issued = await issueAppSession(userId, isBusinessAccount, { aal: 'aal1' })
  if (!issued) return null
  state.userId = userId
  state.accessToken = issued.token
  await setAppSessionCookie(issued.token)
  return issued
}

function uniqueViolation(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === '23505'
}

async function applyUserPatch(
  userId: string,
  attributes: { email?: string; password?: string; data?: Record<string, unknown> },
): Promise<void> {
  if (attributes.password) {
    const hash = hashPassword(attributes.password)
    await queryAdmin(`UPDATE public.app_users SET password_hash = $2, updated_at = now() WHERE id = $1`, [
      userId,
      hash,
    ])
    await queryAdmin(`UPDATE auth.users SET encrypted_password = $2, updated_at = now() WHERE id = $1`, [
      userId,
      hash,
    ])
  }
  if (attributes.email) {
    const email = attributes.email.trim().toLowerCase()
    await queryAdmin(`UPDATE public.app_users SET email = $2, updated_at = now() WHERE id = $1`, [userId, email])
    await queryAdmin(`UPDATE auth.users SET email = $2, updated_at = now() WHERE id = $1`, [userId, email])
  }
  if (attributes.data) {
    await queryAdmin(
      `UPDATE auth.users
          SET raw_user_meta_data = raw_user_meta_data || $2::jsonb,
              updated_at = now()
        WHERE id = $1`,
      [userId, JSON.stringify(attributes.data)],
    )
    if (typeof attributes.data.full_name === 'string') {
      await queryAdmin(`UPDATE public.app_users SET full_name = $2 WHERE id = $1`, [userId, attributes.data.full_name])
      await queryAdmin(`UPDATE public.user_profiles SET full_name = $2 WHERE user_id = $1`, [
        userId,
        attributes.data.full_name,
      ])
    }
  }
}

async function loadUser(state: AuthState, token?: string): Promise<AppUserRow | null> {
  if (token || state.accessToken) {
    const row = await readAppUserByToken(token || state.accessToken || '')
    return row
  }
  if (!state.userId) return null
  const rows = await query<AppUserRow>(
    `SELECT id, email, full_name, is_business_account, email_confirmed_at
       FROM public.app_users
      WHERE id = $1`,
    [state.userId],
  )
  return rows[0] ?? null
}

export function createPgAuth(state: AuthState) {
  const auth = {
    async getUser(token?: string) {
      const row = await loadUser(state, token)
      return {
        data: { user: row ? toAuthUser(row) : null },
        error: row ? null : { message: 'Invalid token' },
      }
    },
    async getClaims() {
      const result = await auth.getUser()
      const user = result.data.user
      if (!user) return { data: null, error: result.error }
      return {
        data: {
          claims: {
            sub: user.id,
            email: user.email,
            role: 'authenticated',
            user_metadata: user.user_metadata,
          },
        },
        error: null,
      }
    },
    async signInWithPassword(input: { email: string; password: string }) {
      const rows = await query<AppUserRow>(
        `SELECT id, email, password_hash, full_name, is_business_account, email_confirmed_at
           FROM public.app_users
          WHERE lower(email) = lower($1)`,
        [input.email],
      )
      const row = rows[0]
      if (!row?.password_hash || !verifyPassword(input.password, row.password_hash)) {
        return { data: { user: null, session: null }, error: { message: 'Invalid login credentials' } }
      }
      if (!row.email_confirmed_at) {
        return {
          data: { user: null, session: null },
          error: { message: 'Email not confirmed' },
        }
      }
      const issued = await issueAppSession(row.id, row.is_business_account, { aal: 'aal1' })
      if (!issued) return { data: { user: null, session: null }, error: { message: 'Authentication failed' } }
      await queryAdmin('UPDATE auth.users SET last_sign_in_at = now() WHERE id = $1', [row.id])
      return {
        data: {
          user: toAuthUser(row),
          session: {
            access_token: issued.token,
            refresh_token: issued.token,
            expires_at: issued.expiresAt,
          },
        },
        error: null,
      }
    },
    async signUp(input: {
      email: string
      password: string
      options?: { data?: { full_name?: string; phone?: string; is_business_account?: boolean } }
    }) {
      try {
        const meta = input.options?.data
        const created = await provisionAppUser({
          email: input.email,
          password: input.password,
          fullName: meta?.full_name ?? '',
          phone: meta?.phone ?? null,
          isBusinessAccount: meta?.is_business_account === true,
        })
        const user = toAuthUser({
          id: created.id,
          email: input.email.trim().toLowerCase(),
          full_name: meta?.full_name ?? null,
          is_business_account: meta?.is_business_account === true,
        })
        const issued = await issueAppSession(created.id, meta?.is_business_account === true, {
          aal: 'aal1',
        })
        return {
          data: {
            user,
            session: issued
              ? { access_token: issued.token, refresh_token: issued.token, expires_at: issued.expiresAt }
              : null,
          },
          error: null,
        }
      } catch (error) {
        if (uniqueViolation(error)) {
          return { data: { user: null, session: null }, error: { message: 'User already registered' } }
        }
        console.error('cadastro:', error instanceof Error ? error.message : 'falha')
        return { data: { user: null, session: null }, error: { message: 'Não foi possível concluir o cadastro' } }
      }
    },
    async updateUser(attributes: { email?: string; password?: string; data?: Record<string, unknown> }) {
      const row = await loadUser(state)
      if (!row) return { data: { user: null }, error: { message: 'Invalid token' } }
      await applyUserPatch(row.id, attributes)
      const next = await loadUser({ ...state, userId: row.id, accessToken: null })
      return { data: { user: next ? toAuthUser(next) : null }, error: null }
    },
    async signOut() {
      return { error: null }
    },
    async signInWithOAuth() {
      return {
        data: { url: null, provider: 'google' },
        error: { message: 'Login com Google não está configurado neste ambiente.' },
      }
    },
    async exchangeCodeForSession() {
      return { data: { session: null, user: null }, error: { message: 'Login com Google não está configurado neste ambiente.' } }
    },
    async resetPasswordForEmail(email: string) {
      if (!canDeliverAuthEmail()) {
        return {
          data: null,
          error: { message: 'Envio de e-mail não está configurado neste ambiente.' },
        }
      }
      const normalized = email.trim().toLowerCase()
      const rows = await queryAdmin<{ id: string }>(
        `SELECT id FROM public.app_users WHERE lower(email) = $1`,
        [normalized],
      )
      const user = rows[0]
      // Sempre 200 sem revelar se o e-mail existe (mesmo contrato do Auth).
      if (!user) {
        if (isAuthEmailLogMode()) logDevAuthEmail('password_reset', normalized, null)
        return { data: {}, error: null }
      }
      const token = randomBytes(32).toString('base64url')
      const tokenHash = createHash('sha256').update(token).digest('hex')
      await queryAdmin(
        `UPDATE public.app_users
            SET password_reset_token_hash = $2,
                password_reset_expires_at = now() + interval '30 minutes'
          WHERE id = $1`,
        [user.id, tokenHash],
      )

      if (isSmtpEmailConfigured()) {
        const sent = await deliverAuthEmail({ kind: 'recovery', to: normalized, token })
        if (!sent.ok) return { data: null, error: { message: sent.error } }
        return { data: {}, error: null }
      }

      const actionLink = buildLocalPasswordResetLink(token)
      logDevAuthEmail('password_reset', normalized, actionLink)
      return { data: { action_link: actionLink }, error: null }
    },
    async verifyOtp(input: { type?: string; token_hash?: string }) {
      const type = (input.type ?? '').trim()
      const tokenHash = (input.token_hash ?? '').trim()
      if (!tokenHash) {
        return { data: { user: null, session: null }, error: { message: 'Invalid token' } }
      }

      if (type === 'recovery') {
        const user = await consumePasswordResetToken(tokenHash)
        if (!user) {
          return { data: { user: null, session: null }, error: { message: 'Invalid token' } }
        }
        const issued = await issueSessionForUser(state, user.id, user.isBusinessAccount)
        if (!issued) {
          return { data: { user: null, session: null }, error: { message: 'Authentication failed' } }
        }
        const row = await loadUser(state)
        return {
          data: {
            user: row ? toAuthUser(row) : null,
            session: {
              access_token: issued.token,
              refresh_token: issued.token,
              expires_at: issued.expiresAt,
            },
          },
          error: null,
        }
      }

      if (type === 'signup' || type === 'invite') {
        const kind = type === 'signup' ? 'signup' : 'invite'
        const user = await consumeSignupOrInviteToken(kind, tokenHash)
        if (!user) {
          return { data: { user: null, session: null }, error: { message: 'Invalid token' } }
        }
        const issued = await issueSessionForUser(state, user.id, user.isBusinessAccount)
        if (!issued) {
          return { data: { user: null, session: null }, error: { message: 'Authentication failed' } }
        }
        const row = await loadUser(state)
        return {
          data: {
            user: row ? toAuthUser(row) : null,
            session: {
              access_token: issued.token,
              refresh_token: issued.token,
              expires_at: issued.expiresAt,
            },
          },
          error: null,
        }
      }

      return {
        data: { user: null, session: null },
        error: { message: 'Tipo de confirmação não suportado neste ambiente.' },
      }
    },
    mfa: {
      async listFactors() {
        const row = await loadUser(state)
        if (!row) {
          return {
            data: { totp: [], phone: [], all: [] },
            error: { message: 'Não autenticado.' },
          }
        }
        return listTotpFactors(row.id)
      },
      /**
       * AAL local: claim `aal` no token HMAC + factors verified em app_user_totp_factors.
       * Senha sozinha → aal1; com TOTP verified e aal1 → next aal2; após mfa.verify → aal2/aal2.
       */
      async getAuthenticatorAssuranceLevel() {
        const row = await loadUser(state)
        if (!row) {
          return {
            data: { currentLevel: null, nextLevel: null },
            error: { message: 'Não autenticado.' },
          }
        }

        let current: 'aal1' | 'aal2' = 'aal1'
        const token = state.accessToken
        if (token) {
          const payload = await verifySessionToken(token)
          if (payload && payload.sub === row.id) {
            current = sessionPayloadAal(payload)
          }
        }

        const hasTotp = await hasVerifiedTotpFactor(row.id)
        if (!hasTotp) {
          return { data: { currentLevel: current, nextLevel: current }, error: null }
        }
        return {
          data: {
            currentLevel: current,
            nextLevel: 'aal2' as const,
          },
          error: null,
        }
      },
      async enroll(input?: { factorType?: string; friendlyName?: string }) {
        const row = await loadUser(state)
        if (!row) return { data: null, error: { message: 'Não autenticado.' } }
        return enrollTotpFactor(row.id, row.email, input)
      },
      async challenge(input?: { factorId?: string }) {
        const row = await loadUser(state)
        if (!row) return { data: null, error: { message: 'Não autenticado.' } }
        return challengeTotpFactor(row.id, input)
      },
      async verify(input?: { factorId?: string; challengeId?: string; code?: string }) {
        const row = await loadUser(state)
        if (!row) return { data: null, error: { message: 'Não autenticado.' } }
        const result = await verifyTotpFactor(row.id, input)
        if (result.error) return result

        // Eleva sessão para AAL2 (login MFA ou confirmação de enroll).
        try {
          if (state.accessToken) {
            const next = await elevateSessionTokenToAal2(state.accessToken)
            if (next) {
              state.accessToken = next
              await setAppSessionCookie(next)
            }
          } else {
            await elevateAppSessionToAal2()
          }
        } catch {
          // Scripts fora de request Next: elevação via token já persistiu no DB quando havia accessToken.
        }

        // Mobile `/api/v1/auth/mfa/verify` precisa do Bearer aal2 na resposta (hash antigo inválida).
        const accessToken = state.accessToken ?? ''
        let expiresAt: number | null = null
        if (accessToken) {
          const payload = await verifySessionToken(accessToken)
          expiresAt = payload?.exp ?? null
        }
        const nowSec = Math.floor(Date.now() / 1000)
        const expiresIn = expiresAt != null ? Math.max(0, expiresAt - nowSec) : null

        return {
          data: {
            ...result.data,
            access_token: accessToken,
            refresh_token: accessToken,
            expires_at: expiresAt,
            expires_in: expiresIn,
            user: toAuthUser(row),
          },
          error: null as { message: string } | null,
        }
      },
      async unenroll(input?: { factorId?: string }) {
        const row = await loadUser(state)
        if (!row) return { data: null, error: { message: 'Não autenticado.' } }
        return unenrollTotpFactor(row.id, input)
      },
    },
    admin: {
      async getUserById(userId: string) {
        const rows = await queryAdmin<AppUserRow>(
          `SELECT u.id, u.email, u.full_name, u.is_business_account, u.email_confirmed_at,
                  a.last_sign_in_at
             FROM public.app_users u
             JOIN auth.users a ON a.id = u.id
            WHERE u.id = $1`,
          [userId],
        )
        const row = rows[0]
        return { data: { user: row ? toAuthUser(row) : null }, error: row ? null : { message: 'User not found' } }
      },
      async listUsers(params?: { page?: number; perPage?: number }) {
        const page = params?.page ?? 1
        const perPage = params?.perPage ?? 50
        const rows = await queryAdmin<AppUserRow>(
          `SELECT u.id, u.email, u.full_name, u.is_business_account, u.email_confirmed_at,
                  a.last_sign_in_at
             FROM public.app_users u
             JOIN auth.users a ON a.id = u.id
            ORDER BY u.created_at DESC
            LIMIT $1 OFFSET $2`,
          [perPage, (page - 1) * perPage],
        )
        return { data: { users: rows.map(toAuthUser) }, error: null }
      },
      async updateUserById(
        userId: string,
        attributes: { email?: string; password?: string; user_metadata?: Record<string, unknown> },
      ) {
        await applyUserPatch(userId, {
          email: attributes.email,
          password: attributes.password,
          data: attributes.user_metadata,
        })
        return auth.admin.getUserById(userId)
      },
      async deleteUser(userId: string) {
        await queryAdmin('DELETE FROM auth.users WHERE id = $1', [userId])
        return { data: { user: null }, error: null }
      },
      async inviteUserByEmail(email?: string) {
        const normalized = (email ?? '').trim().toLowerCase()
        if (!normalized) {
          return { data: { user: null }, error: { message: 'Email required' } }
        }
        if (!canDeliverAuthEmail()) {
          return {
            data: { user: null },
            error: { message: 'Envio de e-mail não está configurado neste ambiente.' },
          }
        }

        const existing = await queryAdmin<AppUserRow>(
          `SELECT u.id, u.email, u.full_name, u.is_business_account, u.email_confirmed_at,
                  a.last_sign_in_at
             FROM public.app_users u
             JOIN auth.users a ON a.id = u.id
            WHERE lower(u.email) = $1`,
          [normalized],
        )
        const row = existing[0]
        if (row?.last_sign_in_at) {
          return {
            data: { user: null },
            error: { message: 'A user with this email address has already been registered' },
          }
        }

        let userId = row?.id
        if (!userId) {
          try {
            const created = await provisionInvitedAppUser(normalized)
            userId = created.id
          } catch (error) {
            if (uniqueViolation(error)) {
              return {
                data: { user: null },
                error: { message: 'A user with this email address has already been registered' },
              }
            }
            console.error('convite auth:', error instanceof Error ? error.message : 'falha')
            return { data: { user: null }, error: { message: 'Não foi possível criar o convite' } }
          }
        }

        const token = await issueInviteToken(userId)
        const sent = await deliverAuthEmail({ kind: 'invite', to: normalized, token })
        if (!sent.ok) {
          return { data: { user: null }, error: { message: sent.error } }
        }

        return auth.admin.getUserById(userId)
      },
      async signOut(userId: string) {
        await queryAdmin('DELETE FROM public.app_sessions WHERE user_id = $1', [userId])
        return { data: null, error: null }
      },
    },
  }

  return auth
}
