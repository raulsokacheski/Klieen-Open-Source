/**
 * Regras do Postgres local dentro de uma transação.
 * ROLLBACK no fim: não grava consultório, paciente nem horário de teste.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
import pg from 'pg'

function loadEnvLocal() {
  const file = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '.env.local')
  if (!fs.existsSync(file)) return
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const eq = trimmed.indexOf('=')
    if (eq < 1) continue
    let value = trimmed.slice(eq + 1).trim()
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1)
    }
    if (process.env[trimmed.slice(0, eq).trim()] === undefined) {
      process.env[trimmed.slice(0, eq).trim()] = value
    }
  }
}

function appConfig() {
  return {
    host: process.env.POSTGRES_HOST,
    port: Number(process.env.POSTGRES_PORT ?? 5432),
    database: process.env.POSTGRES_DB ?? 'klieen',
    user: process.env.POSTGRES_USER_APP ?? 'klieen_app',
    password: process.env.SERVICE_PASSWORD_64_APP,
  }
}

async function ensurePatient(client, businessId, phone, name) {
  const key = name.trim().toLowerCase()
  const found = await client.query(
    `SELECT business_patient_id
       FROM public.patient_identity_aliases
      WHERE business_id = $1 AND phone_digits = $2 AND normalized_name = $3`,
    [businessId, phone, key],
  )
  if (found.rows[0]) return found.rows[0].business_patient_id
  const created = await client.query(
    `INSERT INTO public.business_patients (business_id, canonical_name, canonical_phone)
     VALUES ($1, $2, $3)
     RETURNING id`,
    [businessId, name.trim().toUpperCase(), phone],
  )
  const patientId = created.rows[0].id
  await client.query(
    `INSERT INTO public.patient_identity_aliases (
       business_id, business_patient_id, phone_digits, normalized_name, display_name
     ) VALUES ($1, $2, $3, $4, $5)`,
    [businessId, patientId, phone, key, name.trim().toUpperCase()],
  )
  return patientId
}

async function insertBooking(client, input) {
  const created = await client.query(
    `INSERT INTO public.booking_requests (
       business_id, patient_name, patient_phone, preferred_date, preferred_time,
       status, professional_id, professional_name, service_duration_min, business_patient_id
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'Teste', 30, $8)
     RETURNING id`,
    [
      input.businessId,
      input.name,
      input.phone,
      input.date,
      input.time,
      input.status,
      input.professionalId,
      input.patientId,
    ],
  )
  return created.rows[0].id
}

async function run() {
  loadEnvLocal()
  const client = new pg.Client(appConfig())
  await client.connect()
  try {
    await client.query('BEGIN')
    await client.query('SELECT checked_in_at FROM public.booking_requests WHERE false')

    const user = await client.query(
      `INSERT INTO public.app_users (email, password_hash, email_confirmed_at)
       VALUES ($1, 'test', now())
       RETURNING id`,
      [`local-db-test-${crypto.randomUUID()}@example.com`],
    )
    const userId = user.rows[0].id
    const business = await client.query(
      `INSERT INTO public.businesses (user_id, name, slug)
       VALUES ($1, 'Teste local', $2)
       RETURNING id`,
      [userId, `teste-${crypto.randomUUID().slice(0, 8)}`],
    )
    const businessId = business.rows[0].id
    const professional = await client.query(
      `INSERT INTO public.business_professionals (business_id, name)
       VALUES ($1, 'Profissional teste')
       RETURNING id`,
      [businessId],
    )
    const professionalId = professional.rows[0].id

    const samePhone = '11999990001'
    const otherPhone = '5511999990002'
    const first = await ensurePatient(client, businessId, samePhone, 'Ana Costa')
    const second = await ensurePatient(client, businessId, samePhone, 'ANA COSTA')
    const third = await ensurePatient(client, businessId, otherPhone, 'Ana Costa')
    assert.equal(first, second)
    assert.notEqual(first, third)

    await insertBooking(client, {
      businessId, professionalId, patientId: first, name: 'ANA COSTA', phone: samePhone,
      date: '2026-10-02', time: '09:00', status: 'scheduled',
    })
    await insertBooking(client, {
      businessId, professionalId, patientId: second, name: 'ANA COSTA', phone: samePhone,
      date: '2026-10-02', time: '10:00', status: 'scheduled',
    })
    const linked = await client.query(
      `SELECT count(DISTINCT business_patient_id)::int AS patients,
              count(*)::int AS bookings
         FROM public.booking_requests
        WHERE business_id = $1 AND patient_phone = $2`,
      [businessId, samePhone],
    )
    assert.equal(linked.rows[0].patients, 1)
    assert.equal(linked.rows[0].bookings, 2)

    const openA = await insertBooking(client, {
      businessId, professionalId, patientId: first, name: 'ANA COSTA', phone: samePhone,
      date: '2026-10-05', time: '09:00', status: 'scheduled',
    })
    const openB = await insertBooking(client, {
      businessId, professionalId, patientId: first, name: 'ANA COSTA', phone: samePhone,
      date: '2026-10-05', time: '10:00', status: 'scheduled',
    })
    await client.query(
      `UPDATE public.booking_requests SET session_started_at = now() WHERE id = $1`,
      [openA],
    )
    await client.query('SAVEPOINT second_open_session')
    await assert.rejects(
      client.query(`UPDATE public.booking_requests SET session_started_at = now() WHERE id = $1`, [openB]),
      (error) => error.code === '23505',
    )
    await client.query('ROLLBACK TO SAVEPOINT second_open_session')

    await client.query(
      `UPDATE public.booking_requests SET session_paused_at = now() WHERE id = $1`,
      [openA],
    )
    await client.query(
      `UPDATE public.booking_requests
          SET session_started_at = now(), checked_in_at = now()
        WHERE id = $1`,
      [openB],
    )
    const paused = await client.query(
      `SELECT session_paused_at IS NOT NULL AS paused
         FROM public.booking_requests
        WHERE id = $1`,
      [openA],
    )
    assert.equal(paused.rows[0].paused, true)
    await client.query('SAVEPOINT resume_while_busy')
    await assert.rejects(
      client.query(
        `UPDATE public.booking_requests
            SET session_paused_at = NULL
          WHERE id = $1`,
        [openA],
      ),
      (error) => error.code === '23505',
    )
    await client.query('ROLLBACK TO SAVEPOINT resume_while_busy')
    await client.query(
      `UPDATE public.booking_requests
          SET session_ended_at = now(), status = 'done'
        WHERE id = $1`,
      [openB],
    )
    const resumed = await client.query(
      `UPDATE public.booking_requests
          SET session_pause_accumulated_seconds = session_pause_accumulated_seconds
                + GREATEST(0, floor(extract(epoch FROM (now() - session_paused_at)))::int),
              session_paused_at = NULL
        WHERE id = $1
        RETURNING session_paused_at, session_pause_accumulated_seconds`,
      [openA],
    )
    assert.equal(resumed.rows[0].session_paused_at, null)
    assert.ok(resumed.rows[0].session_pause_accumulated_seconds >= 0)

    const hours = await client.query(
      `INSERT INTO public.professional_schedules (professional_id, day_of_week, start_time, end_time)
       SELECT p.id, day_of_week, '08:00'::time, '18:00'::time
         FROM public.business_professionals p
         CROSS JOIN unnest($2::int[]) AS day_of_week
        WHERE p.business_id = $1 AND p.is_active = true
       RETURNING id`,
      [businessId, [1, 2, 3, 4, 5]],
    )
    assert.equal(hours.rowCount, 5)

    await insertBooking(client, {
      businessId, professionalId, patientId: first, name: 'ANA COSTA', phone: samePhone,
      date: '2026-10-06', time: '09:00', status: 'cancelled',
    })
    await insertBooking(client, {
      businessId, professionalId, patientId: first, name: 'ANA COSTA', phone: samePhone,
      date: '2026-10-06', time: '10:00', status: 'scheduled',
    })
    const busy = await client.query(
      `SELECT to_char(preferred_time, 'HH24:MI') AS start
         FROM public.booking_requests
        WHERE business_id = $1
          AND professional_id = $2
          AND preferred_date = '2026-10-06'::date
          AND status <> 'cancelled'
          AND preferred_time IS NOT NULL
        ORDER BY preferred_time`,
      [businessId, professionalId],
    )
    assert.deepEqual(busy.rows.map((row) => row.start), ['10:00'])

    const todayOnly = await client.query(
      `SELECT count(*)::int AS n
         FROM public.booking_requests
        WHERE business_id = $1
          AND preferred_date = '2026-10-02'::date
          AND status <> 'cancelled'`,
      [businessId],
    )
    assert.equal(todayOnly.rows[0].n, 2)

    const fichaBooking = await insertBooking(client, {
      businessId, professionalId, patientId: first, name: 'ANA COSTA', phone: samePhone,
      date: '2026-10-07', time: '09:00', status: 'scheduled',
    })
    const payload = JSON.stringify({ queixa: 'dor', refracao: '', conduta: 'retorno' })
    const insertFicha = `INSERT INTO public.clinical_ficha_records (
         business_id, business_patient_id, professional_id, booking_id, payload, created_by
       ) VALUES ($1, $2, $3, $4, $5::jsonb, $6)
       ON CONFLICT (booking_id) DO UPDATE
          SET payload = EXCLUDED.payload,
              updated_at = now(),
              created_by = EXCLUDED.created_by
        WHERE clinical_ficha_records.business_id = EXCLUDED.business_id`
    await client.query(insertFicha, [businessId, first, professionalId, fichaBooking, payload, userId])
    await client.query(insertFicha, [
      businessId,
      first,
      professionalId,
      fichaBooking,
      JSON.stringify({ queixa: 'dor', refracao: '-1.00', conduta: 'retorno' }),
      userId,
    ])
    const ficha = await client.query(
      `SELECT count(*)::int AS n, max(payload->>'refracao') AS refracao
         FROM public.clinical_ficha_records
        WHERE booking_id = $1 AND business_id = $2`,
      [fichaBooking, businessId],
    )
    assert.equal(ficha.rows[0].n, 1)
    assert.equal(ficha.rows[0].refracao, '-1.00')
    await client.query(insertFicha, [
      businessId,
      first,
      professionalId,
      openA,
      JSON.stringify({ queixa: 'consulta anterior', refracao: '', conduta: '' }),
      userId,
    ])
    const history = await client.query(
      `SELECT br.id
         FROM public.clinical_ficha_records f
         JOIN public.booking_requests br
           ON br.id = f.booking_id
          AND br.business_id = f.business_id
        WHERE f.business_id = $1
          AND f.business_patient_id = $2
          AND f.booking_id <> $3
          AND br.status <> 'cancelled'`,
      [businessId, first, fichaBooking],
    )
    assert.ok(history.rows.some((row) => row.id === openA))

    const live = await client.query(
      `SELECT count(*) FILTER (
                WHERE br.session_started_at IS NOT NULL
                  AND br.session_ended_at IS NULL
                  AND br.status <> 'done'
              )::int AS open_count
         FROM public.booking_requests br
         JOIN public.businesses b
           ON b.id = br.business_id
          AND b.user_id = $2
        WHERE br.business_id = $1`,
      [businessId, userId],
    )
    assert.equal(live.rows[0].open_count, 1)
    console.log('test:local-db ok')
  } finally {
    await client.query('ROLLBACK').catch(() => undefined)
    await client.end()
  }
}

run().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
