/**
 * Retorno e prévia da agenda no Postgres local.
 * Prova a lista do RPC. Só chama o cron se a lista for só o ensaio, e para antes de WhatsApp/Evolution.
 *
 * node --experimental-transform-types --import ./scripts/register-local-ts.mjs scripts/smoke-return-agenda-crons.ts
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import pg from 'pg'
import { getAdminPool, getPool } from '../src/lib/db/client.ts'
import { AGENDA_PREVIEW_CRON_WINDOW_MINUTES } from '../src/lib/notifications/agenda-preview-utils.ts'
import { createAdminClient } from '../src/lib/db-client/admin.ts'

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

async function main() {
  loadEnvLocal()
  const host = process.env.POSTGRES_HOST ?? ''
  if (!host || host.includes('supabase.co') || host.includes('supabase.com')) fail('host remoto')

  const stamp = Date.now().toString(36)
  const email = `retorno-${stamp}@klieen.local`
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
  let recallId: string | null = null
  let bodyOk = false

  try {
    const created = await owner.query<{ id: string }>(
      `WITH created AS (
         INSERT INTO auth.users (email, encrypted_password, email_confirmed_at, role, aud)
         VALUES ($1, 'local', now(), 'authenticated', 'authenticated')
         RETURNING id
       )
       INSERT INTO public.app_users (id, email, password_hash, full_name, is_business_account, email_confirmed_at)
       SELECT id, $1, 'local', 'Cron Retorno', true, now() FROM created
       RETURNING id`,
      [email],
    )
    userId = created.rows[0]?.id ?? null
    if (!userId) fail('cadastro falhou')
    await owner.query(
      `INSERT INTO public.user_profiles (user_id, full_name, is_business_account)
       VALUES ($1, 'Cron Retorno', true)`,
      [userId],
    )

    const business = await owner.query<{ id: string }>(
      `INSERT INTO public.businesses (
         user_id, name, slug, phone, city, state,
         return_reminders_enabled, return_reminder_whatsapp_enabled, agenda_preview_enabled
       ) VALUES ($1, $2, $3, '5541999990002', 'Curitiba', 'PR', true, false, true)
       RETURNING id`,
      [userId, `Clinica ${stamp}`, `retorno-${stamp}`],
    )
    businessId = business.rows[0]?.id ?? null
    if (!businessId) fail('negócio sem id')

    const professional = await owner.query<{ id: string }>(
      `INSERT INTO public.business_professionals (
         business_id, name, profession, is_active,
         return_reminders_enabled, return_reminder_whatsapp_enabled,
         agenda_preview_enabled, booking_notifications_enabled
       ) VALUES ($1, $2, 'Optometrista', true, true, false, true, true)
       RETURNING id`,
      [businessId, `Dra ${stamp}`],
    )
    const professionalId = professional.rows[0]?.id
    if (!professionalId) fail('profissional sem id')

    const patient = await owner.query<{ id: string }>(
      `INSERT INTO public.business_patients (business_id, canonical_name, canonical_phone)
       VALUES ($1, $2, '5541999990002')
       RETURNING id`,
      [businessId, `Paciente ${stamp}`],
    )
    const patientId = patient.rows[0]?.id
    if (!patientId) fail('paciente sem id')

    const source = await owner.query<{ id: string }>(
      `INSERT INTO public.booking_requests (
         business_id, patient_name, patient_phone, preferred_date, preferred_time,
         professional_id, professional_name, status, business_patient_id
       ) VALUES (
         $1, $2, '5541999990002',
         (now() AT TIME ZONE 'America/Sao_Paulo')::date - 1,
         '08:00', $3, $4, 'scheduled', $5
       )
       RETURNING id`,
      [businessId, `Origem ${stamp}`, professionalId, `Dra ${stamp}`, patientId],
    )
    const sourceId = source.rows[0]?.id
    if (!sourceId) fail('consulta de origem sem id')

    const recall = await owner.query<{ id: string }>(
      `INSERT INTO public.consultation_recalls (
         business_id, professional_id, source_booking_request_id,
         patient_name, patient_phone, interval_months, consultation_at, due_date, status
       ) VALUES (
         $1, $2, $3, $4, '5541999990002', 6,
         now() - interval '6 months',
         (now() AT TIME ZONE 'America/Sao_Paulo')::date,
         'scheduled'
       )
       RETURNING id`,
      [businessId, professionalId, sourceId, `Paciente ${stamp}`],
    )
    recallId = recall.rows[0]?.id ?? null
    if (!recallId) fail('retorno sem id')

    const tomorrow = await owner.query<{ id: string; preferred_date: string }>(
      `INSERT INTO public.booking_requests (
         business_id, patient_name, patient_phone, preferred_date, preferred_time,
         professional_id, professional_name, status, business_patient_id, service_duration_min
       ) VALUES (
         $1, $2, '5541999990002',
         (now() AT TIME ZONE 'America/Sao_Paulo')::date + 1,
         '09:00', $3, $4, 'scheduled', $5, 30
       )
       RETURNING id, preferred_date::text`,
      [businessId, `Amanha ${stamp}`, professionalId, `Dra ${stamp}`, patientId],
    )
    const tomorrowId = tomorrow.rows[0]?.id
    const tomorrowDate = tomorrow.rows[0]?.preferred_date ?? ''
    if (!tomorrowId || !tomorrowDate) fail('consulta de amanhã sem id')

    const admin = createAdminClient()
    const dueRecalls = await admin.rpc('get_consultation_recalls_due', { p_window_days: 0 })
    const recallRows = asRows(dueRecalls.data)
    const recallHit = recallRows.some((row) => sameId(row, 'recall_id', recallId!))
    console.log(
      `retorno ${dueRecalls.error ? 'erro' : `${recallRows.length} linhas`}${recallHit ? ' com o ensaio' : ''}`,
    )
    if (dueRecalls.error || !recallHit) fail('get_consultation_recalls_due não listou o retorno')

    const dueAgenda = await admin.rpc('get_professionals_due_agenda_preview', {
      p_window_minutes: AGENDA_PREVIEW_CRON_WINDOW_MINUTES,
      p_ignore_time_window: true,
    })
    const agendaRows = asRows(dueAgenda.data)
    const agendaHit = agendaRows.some((row) => sameId(row, 'professional_id', professionalId))
    const agendaDay = agendaRows.find((row) => sameId(row, 'professional_id', professionalId))
    const agendaDate = dayText(agendaDay?.target_date)
    console.log(
      `prévia ${dueAgenda.error ? 'erro' : `${agendaRows.length} linhas`}${agendaHit ? ' com o ensaio' : ''}`,
    )
    if (dueAgenda.error || !agendaHit) fail('get_professionals_due_agenda_preview não listou o profissional')
    if (typeof agendaDay?.target_date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(agendaDate)) {
      fail('data da prévia não veio como texto YYYY-MM-DD')
    }
    if (agendaDate !== tomorrowDate) fail(`prévia apontou ${agendaDate} e a consulta é ${tomorrowDate}`)

    const recallOnly = onlyThese(recallRows, 'recall_id', recallId)
    const agendaOnly = onlyThese(agendaRows, 'professional_id', professionalId)

    if (recallOnly) {
      const { runSendReturnRemindersCron } = await import('../src/lib/notifications/return-reminder-cron.ts')
      const result = await runSendReturnRemindersCron()
      console.log(
        `cron retorno sent ${result.sent} marked_due ${result.marked_due} skipped ${result.skipped} errors ${result.errors}`,
      )
      if (result.sent !== 0 || result.errors !== 0 || result.marked_due < 1) {
        fail('cron de retorno não marcou o ensaio sem enviar')
      }
      const marked = await owner.query<{ status: string }>(
        `SELECT status FROM public.consultation_recalls WHERE id = $1`,
        [recallId],
      )
      if (marked.rows[0]?.status !== 'due') fail('retorno de ensaio não ficou due')
    } else {
      console.log('cron retorno interrompido antes do envio: a lista tem outras linhas')
    }

    const tomorrowBookings = await admin
      .from('booking_requests')
      .select('id')
      .eq('business_id', businessId)
      .eq('professional_id', professionalId)
      .eq('preferred_date', tomorrowDate)
      .eq('status', 'scheduled')
      .not('preferred_time', 'is', null)
    const tomorrowCount = Array.isArray(tomorrowBookings.data) ? tomorrowBookings.data.length : 0
    console.log(`consulta de amanhã ${tomorrowBookings.error ? 'erro' : `${tomorrowCount} linhas`}`)
    if (tomorrowBookings.error || tomorrowCount < 1) fail('a prévia não leu a consulta de amanhã')

    if (agendaOnly) {
      const devices = await owner.query<{ n: number }>(
        `SELECT count(*)::int AS n FROM public.user_push_devices WHERE user_id = $1`,
        [userId],
      )
      const plan = await owner.query<{ preview: string }>(
        `SELECT COALESCE(sp.features->>'whatsapp_agenda_preview', 'false') AS preview
           FROM public.business_subscriptions bs
           JOIN public.subscription_plans sp ON sp.id = bs.plan_id
          WHERE bs.business_id = $1`,
        [businessId],
      )
      const pushDevices = devices.rows[0]?.n ?? 0
      const previewOn = plan.rows.some((row) => row.preview === 'true')
      if (pushDevices === 0 && !previewOn) {
        const { runSendProfessionalAgendaPreviewCron } = await import(
          '../src/lib/notifications/agenda-preview-cron.ts'
        )
        const result = await runSendProfessionalAgendaPreviewCron({ ignoreTimeWindow: true })
        console.log(`cron prévia sent ${result.sent} skipped ${result.skipped} errors ${result.errors}`)
        if (result.sent !== 0 || result.errors !== 0 || result.skipped < 1) {
          fail('cron da prévia não parou antes do envio')
        }
      } else {
        console.log('cron prévia interrompido antes do envio: plano com prévia ou push do ensaio')
      }
    } else {
      console.log('cron prévia interrompido antes do envio: a lista tem outras linhas')
    }

    bodyOk = true
    console.log('smoke-return-agenda-crons ok')
  } finally {
    let leftover = false
    if (userId) {
      await owner.query('DELETE FROM auth.users WHERE id = $1', [userId])
      const left = await owner.query<{ users: number; businesses: number; recalls: number; bookings: number }>(
        `SELECT
           (SELECT count(*)::int FROM auth.users WHERE id = $1) AS users,
           (SELECT count(*)::int FROM public.businesses WHERE id = $2) AS businesses,
           (SELECT count(*)::int FROM public.consultation_recalls WHERE id = $3) AS recalls,
           (SELECT count(*)::int FROM public.booking_requests WHERE business_id = $2) AS bookings`,
        [userId, businessId, recallId],
      )
      const row = left.rows[0]
      leftover = Boolean(row && (row.users > 0 || row.businesses > 0 || row.recalls > 0 || row.bookings > 0))
      console.log(leftover ? 'ensaio ainda no banco' : 'ensaio apagado')
    }
    await owner.end()
    await getPool().end()
    await getAdminPool().end()
    if (bodyOk && leftover) fail('sobrou ensaio')
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : 'falha')
  process.exit(1)
})
