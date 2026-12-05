/**
 * Encerrar pelo check-out (markBookingDoneWithBilling) grava o lembrete em consultation_recalls.
 * O RPC do cron lista essa linha. Não dispara WhatsApp, e-mail, Evolution nem Asaas.
 *
 * node --experimental-transform-types --import ./scripts/register-local-ts.mjs scripts/smoke-checkout-recall.ts
 */
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import pg from 'pg'
import { signSessionToken } from '../src/lib/auth/session-token.ts'
import { getAdminPool, getPool } from '../src/lib/db/client.ts'
import type { ConsultationBillingInput } from '../src/lib/consultation-billing.ts'
import { createAdminClient } from '../src/lib/db-client/admin.ts'

const INTERVAL_MONTHS = 1

const BILLING: ConsultationBillingInput = {
  wasCharged: false,
  amountCents: null,
  paymentSplits: [],
  notes: null,
}

type RecallRow = {
  id: string
  business_id: string
  source_booking_request_id: string
  patient_name: string
  patient_phone: string
  interval_months: number
  due_date: string
  status: string
  whatsapp_sent_at: string | null
}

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

function asRows(data: unknown): Record<string, unknown>[] {
  if (!Array.isArray(data)) return []
  return data.filter((row): row is Record<string, unknown> => Boolean(row) && typeof row === 'object')
}

function sameId(row: Record<string, unknown>, key: string, id: string): boolean {
  return String(row[key] ?? '') === id
}

function onlyThese(rows: Record<string, unknown>[], key: string, id: string): boolean {
  return rows.length > 0 && rows.every((row) => sameId(row, key, id))
}

function dayText(value: unknown): string {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const y = value.getFullYear()
    const m = String(value.getMonth() + 1).padStart(2, '0')
    const d = String(value.getDate()).padStart(2, '0')
    return `${y}-${m}-${d}`
  }
  return String(value ?? '').slice(0, 10)
}

async function readRecall(bookingId: string): Promise<RecallRow | null> {
  const { createClient } = await import('../src/lib/db-client/server.ts')
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('consultation_recalls')
    .select(
      'id, business_id, source_booking_request_id, patient_name, patient_phone, interval_months, due_date, status, whatsapp_sent_at',
    )
    .eq('source_booking_request_id', bookingId)
    .maybeSingle()
  if (error) fail(error.message)
  return (data as RecallRow | null) ?? null
}

async function main() {
  loadEnvLocal()
  const host = process.env.POSTGRES_HOST ?? ''
  if (!host || host.includes('supabase.co') || host.includes('supabase.com')) fail('host remoto')

  const stamp = Date.now().toString(36)
  const email = `checkout-recall-${stamp}@klieen.local`
  const phone = '5541999990006'
  const patientName = `Paciente ${stamp}`
  const owner = new pg.Client({
    host,
    port: Number(process.env.POSTGRES_PORT ?? 5432),
    database: process.env.POSTGRES_DB ?? 'klieen',
    user: process.env.POSTGRES_USER_OWNER ?? 'klieen_owner',
    password: process.env.SERVICE_PASSWORD_64_OWNER || process.env.SERVICE_PASSWORD_OWNER,
  })
  await owner.connect()

  let userId: string | null = null
  let businessId: string | null = null
  let bookingId: string | null = null
  let recallId: string | null = null

  try {
    const created = await owner.query<{ id: string }>(
      `WITH created AS (
         INSERT INTO auth.users (email, encrypted_password, email_confirmed_at, role, aud)
         VALUES ($1, 'local', now(), 'authenticated', 'authenticated')
         RETURNING id
       )
       INSERT INTO public.app_users (id, email, password_hash, full_name, is_business_account, email_confirmed_at)
       SELECT id, $1, 'local', 'Encerra Retorno', true, now() FROM created
       RETURNING id`,
      [email],
    )
    userId = created.rows[0]?.id ?? null
    if (!userId) fail('cadastro falhou')
    await owner.query(
      `INSERT INTO public.user_profiles (user_id, full_name, is_business_account)
       VALUES ($1, 'Encerra Retorno', true)`,
      [userId],
    )

    const business = await owner.query<{ id: string }>(
      `INSERT INTO public.businesses (
         user_id, name, slug, phone, city, state,
         return_reminders_enabled, return_reminder_whatsapp_enabled
       ) VALUES ($1, $2, $3, $4, 'Curitiba', 'PR', true, false)
       RETURNING id`,
      [userId, `Clinica ${stamp}`, `checkout-recall-${stamp}`, phone],
    )
    businessId = business.rows[0]?.id ?? null
    if (!businessId) fail('negócio sem id')

    const plan = await owner.query<{ slug: string; feature: string | null }>(
      `UPDATE public.business_subscriptions bs
          SET plan_id = sp.id
         FROM public.subscription_plans sp
        WHERE bs.business_id = $1
          AND sp.slug = 'pro'
        RETURNING sp.slug, sp.features->>'return_reminders' AS feature`,
      [businessId],
    )
    if (plan.rows[0]?.slug !== 'pro' || plan.rows[0]?.feature !== 'true') {
      fail('plano Pro sem return_reminders')
    }

    const professional = await owner.query<{ id: string }>(
      `INSERT INTO public.business_professionals (
         business_id, name, profession, is_active,
         return_reminders_enabled, return_reminder_whatsapp_enabled, booking_notifications_enabled
       ) VALUES ($1, $2, 'Optometrista', true, true, false, true)
       RETURNING id`,
      [businessId, `Dra ${stamp}`],
    )
    const professionalId = professional.rows[0]?.id
    if (!professionalId) fail('profissional sem id')

    const patient = await owner.query<{ id: string }>(
      `INSERT INTO public.business_patients (business_id, canonical_name, canonical_phone)
       VALUES ($1, $2, $3)
       RETURNING id`,
      [businessId, patientName, phone],
    )
    const patientId = patient.rows[0]?.id
    if (!patientId) fail('paciente sem id')

    const booking = await owner.query<{ id: string }>(
      `INSERT INTO public.booking_requests (
         business_id, patient_name, patient_phone, preferred_date, preferred_time,
         professional_id, professional_name, status, business_patient_id
       )
       SELECT $1, $2, $3, (now() AT TIME ZONE 'America/Sao_Paulo')::date, '10:15',
              $4, $5, 'scheduled', $6
       RETURNING id`,
      [businessId, patientName, phone, professionalId, `Dra ${stamp}`, patientId],
    )
    bookingId = booking.rows[0]?.id ?? null
    if (!bookingId) fail('consulta sem id')

    const sid = crypto.randomUUID()
    const exp = Math.floor(Date.now() / 1000) + 60 * 30
    const token = await signSessionToken({ sub: userId, sid, exp, biz: true })
    if (!token) fail('SESSION_SECRET ausente')
    await owner.query(
      `INSERT INTO public.app_sessions (id, user_id, token_hash, expires_at)
       VALUES ($1, $2, $3, to_timestamp($4))`,
      [sid, userId, createHash('sha256').update(token).digest('hex'), exp],
    )
    ;(globalThis as { __klieenCookieJar?: Record<string, string> }).__klieenCookieJar = {
      klieen_session: token,
      active_business_id: businessId,
      selected_professional_id: professionalId,
    }

    const actions = await import('../src/lib/actions/booking-request.ts')
    const ended = await actions.markBookingDoneWithBilling(bookingId, BILLING, {
      intervalMonths: INTERVAL_MONTHS,
    })
    console.log(`markBookingDoneWithBilling ${ended.error ?? 'ok'}`)
    if (ended.error) fail(ended.error)

    const recall = await readRecall(bookingId)
    if (!recall) fail('consultation_recalls sem linha do check-out')
    recallId = recall.id
    const dueDate = dayText(recall.due_date)
    console.log(
      `retorno gravado id=${recall.id} booking=${recall.source_booking_request_id} intervalo=${recall.interval_months} due=${dueDate} status=${recall.status}`,
    )
    if (recall.source_booking_request_id !== bookingId) fail('retorno não liga ao booking')
    if (recall.business_id !== businessId) fail('retorno não liga ao negócio')
    if (recall.patient_phone !== phone || recall.patient_name !== patientName) fail('retorno não liga ao paciente')
    if (Number(recall.interval_months) !== INTERVAL_MONTHS) fail(`intervalo gravado: ${recall.interval_months}`)
    if (recall.status !== 'scheduled') fail(`status do retorno: ${recall.status}`)
    if (recall.whatsapp_sent_at) fail('retorno nasceu com envio')
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) fail(`due_date ilegível: ${dueDate}`)

    const window = await owner.query<{ days: number }>(
      `SELECT (due_date - (now() AT TIME ZONE 'America/Sao_Paulo')::date)::int AS days
         FROM public.consultation_recalls
        WHERE id = $1`,
      [recallId],
    )
    const windowDays = window.rows[0]?.days
    if (windowDays == null || windowDays < 1) fail(`janela do ensaio: ${windowDays ?? 'vazia'}`)

    const admin = createAdminClient()
    const dueRecalls = await admin.rpc('get_consultation_recalls_due', { p_window_days: windowDays })
    const recallRows = asRows(dueRecalls.data)
    const recallHit = recallRows.some((row) => sameId(row, 'recall_id', recallId!))
    console.log(
      `get_consultation_recalls_due janela ${windowDays} ${dueRecalls.error ? 'erro' : `${recallRows.length} linhas`}${recallHit ? ' com o ensaio' : ''}`,
    )
    if (dueRecalls.error || !recallHit) fail('get_consultation_recalls_due não listou o retorno do check-out')

    if (onlyThese(recallRows, 'recall_id', recallId)) {
      const { runSendReturnRemindersCron } = await import('../src/lib/notifications/return-reminder-cron.ts')
      const result = await runSendReturnRemindersCron()
      console.log(
        `cron retorno sent ${result.sent} marked_due ${result.marked_due} skipped ${result.skipped} errors ${result.errors}`,
      )
      if (result.sent !== 0 || result.errors !== 0) fail('cron de retorno enviou ou falhou')
      const after = await readRecall(bookingId)
      if (after?.whatsapp_sent_at || after?.status === 'notified') fail('retorno do ensaio foi enviado')
    } else {
      console.log('cron retorno interrompido antes do envio (sent 0): a lista tem outras linhas')
    }

    console.log('smoke-checkout-recall ok')
  } finally {
    let leftover: string | null = null
    try {
      if (userId) {
        await owner.query('DELETE FROM auth.users WHERE id = $1', [userId])
        const left = await owner.query<{
          auth_users: number
          app_users: number
          sessions: number
          profiles: number
          businesses: number
          bookings: number
          professionals: number
          patients: number
          recalls: number
        }>(
          `SELECT
             (SELECT count(*)::int FROM auth.users WHERE id = $1) AS auth_users,
             (SELECT count(*)::int FROM public.app_users WHERE id = $1) AS app_users,
             (SELECT count(*)::int FROM public.app_sessions WHERE user_id = $1) AS sessions,
             (SELECT count(*)::int FROM public.user_profiles WHERE user_id = $1) AS profiles,
             (SELECT count(*)::int FROM public.businesses WHERE user_id = $1 OR id = $2::uuid) AS businesses,
             (SELECT count(*)::int FROM public.booking_requests WHERE id = $3::uuid OR business_id = $2::uuid) AS bookings,
             (SELECT count(*)::int FROM public.business_professionals WHERE business_id = $2::uuid) AS professionals,
             (SELECT count(*)::int FROM public.business_patients WHERE business_id = $2::uuid) AS patients,
             (SELECT count(*)::int FROM public.consultation_recalls WHERE id = $4::uuid OR business_id = $2::uuid OR source_booking_request_id = $3::uuid) AS recalls`,
          [userId, businessId, bookingId, recallId],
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
      await owner.end()
      await getPool().end()
      await getAdminPool().end()
    }
    if (leftover) throw new Error(leftover)
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : 'falha')
  process.exit(1)
})
