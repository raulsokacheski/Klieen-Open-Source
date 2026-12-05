/**
 * Lado do dono: cancela convite pendente, desvincula e exclui profissional vinculado.
 * Um intruso (dono de outro negócio, com cookie apontando para o negócio alheio) tenta
 * as mesmas actions e deve receber erro seguro sem alterar dados.
 * Não envia e-mail. Apaga os usuários de ensaio no fim.
 *
 * node --experimental-transform-types --import ./scripts/register-local-ts.mjs scripts/smoke-owner-revoke-professional.ts
 */
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import pg from 'pg'
import { signSessionToken } from '../src/lib/auth/session-token.ts'
import { getAdminPool, getPool } from '../src/lib/db/client.ts'

type CookieJar = { __klieenCookieJar?: Record<string, string> }

function loadEnvLocal() {
  const file = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '.env.local')
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const eq = trimmed.indexOf('=')
    if (eq < 1) continue
    const key = trimmed.slice(0, eq).trim()
    let value = trimmed.slice(eq + 1).trim()
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1)
    }
    if (process.env[key] === undefined) process.env[key] = value
  }
}

function fail(message: string): never {
  throw new Error(message)
}

async function openSession(db: pg.Client, userId: string, businessAccount: boolean, businessId?: string) {
  const sid = crypto.randomUUID()
  const exp = Math.floor(Date.now() / 1000) + 60 * 30
  const token = await signSessionToken({ sub: userId, sid, exp, biz: businessAccount })
  if (!token) fail('SESSION_SECRET ausente')
  await db.query(
    `INSERT INTO public.app_sessions (id, user_id, token_hash, expires_at)
     VALUES ($1, $2, $3, to_timestamp($4))`,
    [sid, userId, createHash('sha256').update(token).digest('hex'), exp],
  )
  const jar = globalThis as CookieJar
  jar.__klieenCookieJar = businessId
    ? { klieen_session: token, active_business_id: businessId }
    : { klieen_session: token }
}

async function createUser(db: pg.Client, email: string, name: string, businessAccount: boolean) {
  const res = await db.query<{ id: string }>(
    `WITH created AS (
       INSERT INTO auth.users (email, encrypted_password, email_confirmed_at, last_sign_in_at, role, aud)
       VALUES ($1, 'local', now(), now(), 'authenticated', 'authenticated')
       RETURNING id
     )
     INSERT INTO public.app_users (id, email, password_hash, full_name, is_business_account, email_confirmed_at)
     SELECT id, $1, 'local', $2, $3, now() FROM created
     RETURNING id`,
    [email, name, businessAccount],
  )
  const id = res.rows[0]?.id ?? fail(`${name} sem id`)
  await db.query(
    `INSERT INTO public.user_profiles (user_id, full_name, is_business_account) VALUES ($1, $2, $3)`,
    [id, name, businessAccount],
  )
  return id
}

async function createBusiness(db: pg.Client, ownerId: string, name: string, slug: string) {
  const res = await db.query<{ id: string }>(
    `INSERT INTO public.businesses (user_id, name, slug, phone, city, state, account_status)
     VALUES ($1, $2, $3, '41999990000', 'Curitiba', 'PR', 'active')
     RETURNING id`,
    [ownerId, name, slug],
  )
  return res.rows[0]?.id ?? fail('negócio sem id')
}

async function createProfessional(db: pg.Client, businessId: string, name: string) {
  const res = await db.query<{ id: string }>(
    `INSERT INTO public.business_professionals (
       business_id, name, profession, practice_areas, auto_accept_requests, is_active
     ) VALUES ($1, $2, 'Optometrista', $3, false, true)
     RETURNING id`,
    [businessId, name, ['optometria']],
  )
  return res.rows[0]?.id ?? fail('profissional sem id')
}

async function inviteStatus(db: pg.Client, inviteId: string) {
  const res = await db.query<{ status: string }>(
    'SELECT status FROM public.professional_invites WHERE id = $1',
    [inviteId],
  )
  return res.rows[0]?.status ?? null
}

async function professionalRow(db: pg.Client, professionalId: string) {
  const res = await db.query<{ linked_user_id: string | null; linked_user_email: string | null; is_active: boolean }>(
    'SELECT linked_user_id, linked_user_email, is_active FROM public.business_professionals WHERE id = $1',
    [professionalId],
  )
  return res.rows[0] ?? null
}

const UNSAFE_ERROR = /relation|column|violat|permission denied|syntax|postgres|sql|constraint|42\d{3}|23\d{3}/i

function expectSafeError(label: string, result: { error?: string } | { success: true }) {
  if (!('error' in result) || !result.error) fail(`${label}: intruso conseguiu sucesso`)
  if (UNSAFE_ERROR.test(result.error)) fail(`${label}: erro inseguro "${result.error}"`)
  return result.error
}

async function main() {
  loadEnvLocal()
  const host = process.env.POSTGRES_HOST ?? ''
  if (!host || host.includes('supabase.co') || host.includes('supabase.com')) fail('host remoto')

  const stamp = Date.now().toString(36)
  const ownerEmail = `dono-revoga-${stamp}@klieen.local`
  const guestEmail = `convidado-revoga-${stamp}@klieen.local`
  const intruderEmail = `intruso-revoga-${stamp}@klieen.local`
  const businessName = `Clinica ${stamp}`

  const db = new pg.Client({
    host,
    port: Number(process.env.POSTGRES_PORT ?? 5432),
    database: process.env.POSTGRES_DB ?? 'klieen',
    user: process.env.POSTGRES_USER_OWNER ?? 'klieen_owner',
    password: process.env.SERVICE_PASSWORD_64_OWNER || process.env.SERVICE_PASSWORD_OWNER,
  })
  await db.connect()

  const userIds: string[] = []
  let businessId: string | null = null
  let intruderBusinessId: string | null = null
  let actionError: unknown = null
  const translatorErrors: string[] = []

  try {
    const ownerId = await createUser(db, ownerEmail, 'Dono Revoga', true)
    userIds.push(ownerId)
    const guestId = await createUser(db, guestEmail, 'Convidado Revoga', false)
    userIds.push(guestId)
    const intruderId = await createUser(db, intruderEmail, 'Intruso Revoga', true)
    userIds.push(intruderId)
    if (new Set(userIds).size !== 3) fail('uuid repetido entre usuários')

    businessId = await createBusiness(db, ownerId, businessName, `revoga-${stamp}`)
    intruderBusinessId = await createBusiness(db, intruderId, `Intrusa ${stamp}`, `intrusa-${stamp}`)
    const unlinkTargetId = await createProfessional(db, businessId, `Dra Vinculo ${stamp}`)
    const deleteTargetId = await createProfessional(db, businessId, `Dra Exclui ${stamp}`)

    const originalError = console.error.bind(console)
    console.error = (...args: unknown[]) => {
      const line = args.map((item) => (item instanceof Error ? item.message : String(item))).join(' ')
      if (
        (line.startsWith('Postgres query:') || line.startsWith('Postgres rpc:')) &&
        !/column .+ does not exist/i.test(line)
      ) {
        translatorErrors.push(line)
      }
      originalError(...args)
    }

    try {
      const actions = await import('../src/lib/actions/professionals.ts')
      const asOwner = () => openSession(db, ownerId, true, businessId!)
      const asGuest = () => openSession(db, guestId, false, businessId!)
      const asIntruder = () => openSession(db, intruderId, true, businessId!)

      const inviteAndAccept = async (professionalId: string) => {
        await asOwner()
        const created = await actions.sendProfessionalInvite(professionalId, guestEmail)
        if ('error' in created) fail(created.error)
        if (created.emailSent !== false) fail('a action tratou o e-mail como enviado')
        await asGuest()
        const accepted = await actions.respondToInvite(created.inviteId, true)
        if ('error' in accepted) fail(accepted.error)
        await asGuest()
        const ctx = await actions.getLinkedProfessionalContext()
        if (ctx?.businessId !== businessId) fail('convidado vinculado não vê o negócio')
      }

      const expectGuestLostAccess = async (label: string) => {
        await asGuest()
        const ctx = await actions.getLinkedProfessionalContext()
        const summaries = await actions.getLinkedProfessionalBusinessSummaries()
        if (ctx) fail(`${label}: ex-vinculado ainda tem contexto (${ctx.professionalId})`)
        if (summaries.some((row) => row.id === businessId)) fail(`${label}: negócio ainda no resumo`)
      }

      // 1. Cancelar convite pendente
      await asOwner()
      const pending = await actions.sendProfessionalInvite(unlinkTargetId, guestEmail)
      if ('error' in pending) fail(pending.error)
      await asGuest()
      if (!(await actions.getPendingInvitesForUser()).some((row) => row.id === pending.inviteId)) {
        fail('convidado não viu o convite antes do cancelamento')
      }

      await asIntruder()
      const intruderCancel = expectSafeError('cancelar', await actions.cancelProfessionalInvite(pending.inviteId))
      if ((await inviteStatus(db, pending.inviteId)) !== 'pending') fail('intruso alterou o convite')

      await asOwner()
      const cancelled = await actions.cancelProfessionalInvite(pending.inviteId)
      if ('error' in cancelled) fail(`dono não cancelou: ${cancelled.error}`)
      const cancelledStatus = await inviteStatus(db, pending.inviteId)
      if (cancelledStatus !== 'rejected') fail(`status após cancelar: ${cancelledStatus}`)
      if (!('error' in (await actions.cancelProfessionalInvite(pending.inviteId)))) {
        fail('cancelar de novo deveria falhar')
      }
      await asGuest()
      if ((await actions.getPendingInvitesForUser()).some((row) => row.id === pending.inviteId)) {
        fail('convite cancelado ainda aparece para o convidado')
      }

      // 2a. Intruso tenta desvincular / excluir / desativar profissional vinculado
      await inviteAndAccept(unlinkTargetId)
      await asIntruder()
      const intruderUnlink = expectSafeError('desvincular', await actions.unlinkProfessionalAccount(unlinkTargetId))
      const intruderDelete = expectSafeError('excluir', await actions.deleteProfessionalById(unlinkTargetId))
      const intruderToggle = expectSafeError('desativar', await actions.toggleProfessionalById(unlinkTargetId, true))
      const untouched = await professionalRow(db, unlinkTargetId)
      if (!untouched || untouched.linked_user_id !== guestId || !untouched.is_active) {
        fail('intruso alterou o profissional vinculado')
      }

      // 2b. Dono desvincula
      await asOwner()
      const unlinked = await actions.unlinkProfessionalAccount(unlinkTargetId)
      if ('error' in unlinked) fail(`dono não desvinculou: ${unlinked.error}`)
      const afterUnlink = await professionalRow(db, unlinkTargetId)
      if (!afterUnlink) fail('profissional sumiu ao desvincular')
      if (afterUnlink.linked_user_id !== null || afterUnlink.linked_user_email !== null) {
        fail('vínculo continuou no banco após desvincular')
      }
      await expectGuestLostAccess('desvincular')

      await asOwner()
      const toggled = await actions.toggleProfessionalById(unlinkTargetId, true)
      if ('error' in toggled) fail(`dono não desativou: ${toggled.error}`)
      if ((await professionalRow(db, unlinkTargetId))?.is_active !== false) fail('desativar não gravou is_active=false')

      // 2c. Dono exclui profissional vinculado
      await inviteAndAccept(deleteTargetId)
      await asOwner()
      const deleted = await actions.deleteProfessionalById(deleteTargetId)
      if ('error' in deleted) fail(`dono não excluiu: ${deleted.error}`)
      if ((await professionalRow(db, deleteTargetId)) !== null) fail('profissional excluído continuou no banco')
      await expectGuestLostAccess('excluir')

      if (translatorErrors.length > 0) fail(`tradutor: ${translatorErrors.join(' | ')}`)

      console.log(`convite_cancelado=${cancelledStatus}`)
      console.log('desvinculado=linked_user_id nulo')
      console.log('desativado=is_active false')
      console.log(`exclusao=${deleted.mode}`)
      console.log(`intruso_cancelar="${intruderCancel}"`)
      console.log(`intruso_desvincular="${intruderUnlink}"`)
      console.log(`intruso_excluir="${intruderDelete}"`)
      console.log(`intruso_desativar="${intruderToggle}"`)
      console.log('smoke-owner-revoke-professional ok')
    } finally {
      console.error = originalError
    }
  } catch (error) {
    actionError = error
  } finally {
    let leftover: string | null = null
    try {
      if (userIds.length > 0) {
        await db.query('DELETE FROM auth.users WHERE id = ANY($1::uuid[])', [userIds])
        const bizIds = [businessId, intruderBusinessId].filter((id): id is string => Boolean(id))
        const left = await db.query<Record<string, number>>(
          `SELECT
             (SELECT count(*)::int FROM auth.users WHERE id = ANY($1::uuid[])) AS auth_users,
             (SELECT count(*)::int FROM public.app_users WHERE id = ANY($1::uuid[])) AS app_users,
             (SELECT count(*)::int FROM public.app_sessions WHERE user_id = ANY($1::uuid[])) AS sessions,
             (SELECT count(*)::int FROM public.user_profiles WHERE user_id = ANY($1::uuid[])) AS profiles,
             (SELECT count(*)::int FROM public.businesses WHERE user_id = ANY($1::uuid[]) OR id = ANY($2::uuid[])) AS businesses,
             (SELECT count(*)::int FROM public.business_professionals WHERE business_id = ANY($2::uuid[])) AS professionals,
             (SELECT count(*)::int FROM public.professional_invites WHERE business_id = ANY($2::uuid[])) AS invites`,
          [userIds, bizIds],
        )
        const row = left.rows[0]
        const remaining = row
          ? Object.entries(row)
              .filter((entry) => Number(entry[1]) > 0)
              .map((entry) => `${entry[0]}=${entry[1]}`)
          : ['leitura do resto falhou']
        if (remaining.length > 0) leftover = `restou após DELETE auth.users: ${remaining.join(' ')}`
        else console.log('ensaio apagado')
      }
    } catch (error) {
      leftover = error instanceof Error ? error.message : 'falha ao apagar o ensaio'
    } finally {
      await db.end()
      await getPool().end()
      await getAdminPool().end()
    }
    const actionMessage = actionError instanceof Error ? actionError.message : actionError ? 'falha' : null
    if (leftover && actionMessage) throw new Error(`${actionMessage}; ${leftover}`)
    if (leftover) throw new Error(leftover)
    if (actionMessage) throw new Error(actionMessage)
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : 'falha')
  process.exit(1)
})
