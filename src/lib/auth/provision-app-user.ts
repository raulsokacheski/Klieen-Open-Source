import 'server-only'

import { hashPassword } from '@/lib/auth/password'
import { queryAdmin } from '@/lib/db/client'

export type ProvisionAppUserInput = {
  email: string
  password: string
  fullName: string
  phone: string | null
  isBusinessAccount: boolean
  /** Default true (sandbox / sem SMTP). Com SMTP no cadastro, passar false. */
  emailConfirmed?: boolean
}

/** Cria auth.users, app_users e user_profiles com o mesmo UUID. */
export async function provisionAppUser(input: ProvisionAppUserInput): Promise<{ id: string }> {
  const email = input.email.trim().toLowerCase()
  const confirmed = input.emailConfirmed !== false
  const rows = await queryAdmin<{ id: string }>(
    `WITH created AS (
       INSERT INTO auth.users (
         email, encrypted_password, email_confirmed_at, raw_user_meta_data, role, aud
       ) VALUES (
         $1, $2,
         CASE WHEN $7::boolean THEN now() ELSE NULL END,
         $3::jsonb, 'authenticated', 'authenticated'
       )
       RETURNING id
     ),
     app AS (
       INSERT INTO public.app_users (
         id, email, password_hash, full_name, phone, is_business_account, email_confirmed_at
       )
       SELECT id, $1, $2, $4, $5, $6,
              CASE WHEN $7::boolean THEN now() ELSE NULL END
         FROM created
       RETURNING id
     ),
     profile AS (
       INSERT INTO public.user_profiles (user_id, full_name, phone, is_business_account)
       SELECT id, $4, $5, $6 FROM app
       ON CONFLICT (user_id) DO NOTHING
       RETURNING user_id
     )
     SELECT id FROM app`,
    [
      email,
      hashPassword(input.password),
      JSON.stringify({ full_name: input.fullName, is_business_account: input.isBusinessAccount }),
      input.fullName,
      input.phone,
      input.isBusinessAccount,
      confirmed,
    ],
  )
  const id = rows[0]?.id
  if (!id) throw new Error('cadastro sem id')
  return { id }
}

/** Conta convidada (sem senha) aguardando aceite do e-mail. */
export async function provisionInvitedAppUser(email: string): Promise<{ id: string }> {
  const normalized = email.trim().toLowerCase()
  const rows = await queryAdmin<{ id: string }>(
    `WITH created AS (
       INSERT INTO auth.users (
         email, encrypted_password, email_confirmed_at, raw_user_meta_data, role, aud
       ) VALUES ($1, NULL, NULL, '{}'::jsonb, 'authenticated', 'authenticated')
       RETURNING id
     ),
     app AS (
       INSERT INTO public.app_users (
         id, email, password_hash, full_name, phone, is_business_account, email_confirmed_at
       )
       SELECT id, $1, NULL, '', NULL, false, NULL FROM created
       RETURNING id
     ),
     profile AS (
       INSERT INTO public.user_profiles (user_id, full_name, phone, is_business_account)
       SELECT id, '', NULL, false FROM app
       ON CONFLICT (user_id) DO NOTHING
       RETURNING user_id
     )
     SELECT id FROM app`,
    [normalized],
  )
  const id = rows[0]?.id
  if (!id) throw new Error('convite sem id')
  return { id }
}
