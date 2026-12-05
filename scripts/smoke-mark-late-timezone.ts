/**
 * mark_late_schedules no fuso America/Sao_Paulo.
 * Ontem (horário já passado) vira late; daqui a 60 min continua scheduled.
 * Apaga o usuário de ensaio no fim.
 *
 * node --experimental-transform-types --import ./scripts/register-local-ts.mjs scripts/smoke-mark-late-timezone.ts
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import pg from 'pg'
import { getAdminPool, getPool } from '../src/lib/db/client.ts'
import { createAdminClient } from '../src/lib/db-client/admin.ts'

const AHEAD_MINUTES = 60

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

async function main() {
  loadEnvLocal()
  const host = process.env.POSTGRES_HOST ?? ''
  if (!host || host.includes('supabase.co') || host.includes('supabase.com')) fail('host remoto')

  const stamp = Date.now().toString(36)
  const email = `late-tz-${stamp}@klieen.local`
  const owner = new pg.Client({
    host,
    port: Number(process.env.POSTGRES_PORT ?? 5432),
    database: process.env.POSTGRES_DB ?? 'klieen',
    user: process.env.POSTGRES_USER_OWNER ?? 'klieen_owner',
    password: process.env.SERVICE_PASSWORD_64_OWNER || process.env.SERVICE_PASSWORD_OWNER,
  })
  await owner.connect()
  let userId: string | null = null

  try {
    const poolBefore = await getAdminPool().query<{ TimeZone: string }>('SHOW timezone')
    const sessionTz = poolBefore.rows[0]?.TimeZone ?? ''
    console.log(`fuso do pool antes da transação: ${sessionTz}`)

    const clock = await owner.query<{
      yesterday_date: string
      yesterday_time: string
      future_date: string
      future_time: string
      yesterday_minutes: number
    }>(
      `SELECT to_char((now() AT TIME ZONE 'America/Sao_Paulo')::date - 1, 'YYYY-MM-DD') AS yesterday_date,
              '08:00' AS yesterday_time,
              to_char(future_local::date, 'YYYY-MM-DD') AS future_date,
              to_char(future_local::time, 'HH24:MI') AS future_time,
              round(extract(epoch FROM (
                (((now() AT TIME ZONE 'America/Sao_Paulo')::date - 1) + time '08:00')
                - (now() AT TIME ZONE 'America/Sao_Paulo')
              )) / 60)::int AS yesterday_minutes
         FROM (SELECT now() AT TIME ZONE 'America/Sao_Paulo' + ($1::int * interval '1 minute') AS future_local) slot`,
      [AHEAD_MINUTES],
    )
    const slot = clock.rows[0]
    if (!slot) fail('relógio de São Paulo indisponível')
    if (slot.yesterday_minutes >= 0) fail('consulta de ontem não está no passado em America/Sao_Paulo')

    const created = await owner.query<{ id: string }>(
      `WITH created AS (
         INSERT INTO auth.users (email, encrypted_password, email_confirmed_at, role, aud)
         VALUES ($1, 'local', now(), 'authenticated', 'authenticated')
         RETURNING id
       )
       INSERT INTO public.app_users (id, email, password_hash, full_name, is_business_account, email_confirmed_at)
       SELECT id, $1, 'local', 'Fuso Late', true, now() FROM created
       RETURNING id`,
      [email],
    )
    userId = created.rows[0]?.id ?? null
    if (!userId) fail('cadastro falhou')

    const business = await owner.query<{ id: string }>(
      `INSERT INTO public.businesses (
         user_id, name, slug, phone, city, state, late_tolerance_minutes
       ) VALUES ($1, $2, $3, '5541999990003', 'Curitiba', 'PR', 15)
       RETURNING id`,
      [userId, `Clinica ${stamp}`, `late-tz-${stamp}`],
    )
    const businessId = business.rows[0]?.id
    if (!businessId) fail('negócio sem id')

    const yesterday = await owner.query<{ id: string }>(
      `INSERT INTO public.booking_requests (
         business_id, patient_name, patient_phone, preferred_date, preferred_time, status
       ) VALUES ($1, $2, '5541999990003', $3::date, $4::time, 'scheduled')
       RETURNING id`,
      [businessId, `Ontem ${stamp}`, slot.yesterday_date, slot.yesterday_time],
    )
    const yesterdayId = yesterday.rows[0]?.id
    if (!yesterdayId) fail('consulta de ontem sem id')

    const future = await owner.query<{ id: string }>(
      `INSERT INTO public.booking_requests (
         business_id, patient_name, patient_phone, preferred_date, preferred_time, status
       )
       SELECT $1, $2, '5541999990003', local_ts::date, local_ts::time, 'scheduled'
         FROM (SELECT now() AT TIME ZONE 'America/Sao_Paulo' + ($3::int * interval '1 minute') AS local_ts) slot
       RETURNING id`,
      [businessId, `Futuro ${stamp}`, AHEAD_MINUTES],
    )
    const futureId = future.rows[0]?.id
    if (!futureId) fail('consulta futura sem id')

    const placed = await owner.query<{ id: string; ahead_minutes: number }>(
      `SELECT id,
              round(extract(epoch FROM (
                ((preferred_date + preferred_time) AT TIME ZONE 'America/Sao_Paulo') - now()
              )) / 60)::int AS ahead_minutes
         FROM public.booking_requests
        WHERE id = ANY($1::uuid[])`,
      [[yesterdayId, futureId]],
    )
    const futureAhead = placed.rows.find((row) => row.id === futureId)?.ahead_minutes
    const yesterdayAhead = placed.rows.find((row) => row.id === yesterdayId)?.ahead_minutes
    console.log(
      `ontem ${slot.yesterday_date} ${slot.yesterday_time} (${yesterdayAhead ?? slot.yesterday_minutes} min em America/Sao_Paulo)`,
    )
    console.log(`futuro ${slot.future_date} ${slot.future_time} (daqui a ${futureAhead ?? '?'} min em America/Sao_Paulo)`)
    if (futureAhead == null || futureAhead < 45 || futureAhead > 90) {
      fail(`consulta futura fora da janela de 45–90 min (${futureAhead ?? 'ausente'})`)
    }

    const admin = createAdminClient()
    const marked = await admin.rpc('mark_late_schedules')
    if (marked.error || typeof marked.data !== 'number') {
      fail(`mark_late_schedules: ${marked.error?.message ?? typeof marked.data}`)
    }

    const after = await owner.query<{ id: string; status: string }>(
      `SELECT id, status FROM public.booking_requests WHERE id = ANY($1::uuid[])`,
      [[yesterdayId, futureId]],
    )
    const yesterdayStatus = after.rows.find((row) => row.id === yesterdayId)?.status ?? ''
    const futureStatus = after.rows.find((row) => row.id === futureId)?.status ?? ''
    console.log(`mark_late_schedules ${marked.data} ontem ${yesterdayStatus} futuro ${futureStatus}`)

    const poolAfter = await getAdminPool().query<{ TimeZone: string }>('SHOW timezone')
    const sessionTzAfter = poolAfter.rows[0]?.TimeZone ?? ''
    console.log(`fuso do pool depois do COMMIT: ${sessionTzAfter}`)
    if (sessionTzAfter !== sessionTz) fail('SET LOCAL vazou para o pool')

    if (yesterdayStatus !== 'late') fail('consulta de ontem não ficou late')
    if (futureStatus !== 'scheduled') fail('consulta futura foi marcada late')

    const app = await getPool().connect()
    try {
      for (const role of ['authenticated', 'anon'] as const) {
        await app.query('BEGIN')
        await app.query(`SET LOCAL TIME ZONE 'America/Sao_Paulo'`)
        await app.query(`SELECT set_config('app.role', $1, true)`, [role])
        await app.query(`SET LOCAL ROLE ${role}`)
        const inside = await app.query<{ TimeZone: string }>('SHOW timezone')
        await app.query('ROLLBACK')
        const outside = await app.query<{ TimeZone: string }>('SHOW timezone')
        const insideTz = inside.rows[0]?.TimeZone ?? ''
        const outsideTz = outside.rows[0]?.TimeZone ?? ''
        console.log(`caminho ${role} dentro ${insideTz} fora ${outsideTz}`)
        if (insideTz !== 'America/Sao_Paulo') fail(`fuso não entrou no caminho ${role}`)
        if (outsideTz === 'America/Sao_Paulo' && sessionTz !== 'America/Sao_Paulo') {
          fail(`fuso vazou no caminho ${role}`)
        }
      }
    } finally {
      app.release()
    }

    console.log('smoke-mark-late-timezone ok')
  } finally {
    if (userId) await owner.query('DELETE FROM auth.users WHERE id = $1', [userId])
    await owner.end()
    await getPool().end()
    await getAdminPool().end()
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : 'falha')
  process.exit(1)
})
