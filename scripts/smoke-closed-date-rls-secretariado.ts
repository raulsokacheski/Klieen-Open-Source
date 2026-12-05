/**
 * RLS de business_closed_dates para o secretariado (migration 384), direto no Postgres local
 * como authenticated + app.user_id do secretariado, sem passar pelas actions.
 * Secretariado tem a unidade principal; A tem grade lá (assistido), B não (não assistido).
 * Dia do negócio inteiro e agenda de B: DELETE/UPDATE afetam 0 linhas e INSERT é recusado.
 * Agenda de A na unidade liberada: INSERT/UPDATE/DELETE funcionam. Leitura continua.
 * Apaga o ensaio no fim.
 *
 * node --experimental-transform-types --import ./scripts/register-local-ts.mjs scripts/smoke-closed-date-rls-secretariado.ts
 */
import pg from 'pg'
import {
  cell,
  connectLocalDb,
  createBusinessWithMainLocation,
  createLocation,
  createOwner,
  fail,
  finishRehearsal,
  insertId,
  runSmoke,
} from './smoke-owner-helpers.ts'

const RLS_DENIED = /row-level security/i

function appConfig() {
  return {
    host: process.env.POSTGRES_HOST ?? '',
    port: Number(process.env.POSTGRES_PORT ?? 5432),
    database: process.env.POSTGRES_DB ?? 'klieen',
    user: process.env.POSTGRES_USER_APP ?? 'klieen_app',
    password: process.env.SERVICE_PASSWORD_64_APP || process.env.SERVICE_PASSWORD_APP,
  }
}

/** Mesmo papel do cliente do painel: authenticated com auth.uid() = userId. */
async function asUser(userId: string, text: string, params: unknown[] = []) {
  const client = new pg.Client(appConfig())
  await client.connect()
  try {
    await client.query('BEGIN')
    await client.query(`SELECT set_config('app.user_id', $1, true)`, [userId])
    await client.query(`SELECT set_config('app.role', 'authenticated', true)`)
    await client.query('SET LOCAL ROLE authenticated')
    const result = await client.query(text, params)
    await client.query('COMMIT')
    return result
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    await client.end()
  }
}

function createProfessional(db: pg.Client, businessId: string, name: string) {
  return insertId(
    db,
    `INSERT INTO public.business_professionals (business_id, name, profession, practice_areas, auto_accept_requests, is_active)
     VALUES ($1, $2, 'Optometrista', '{optometria}', false, true) RETURNING id`,
    [businessId, name],
    name,
  )
}

async function createSecretariado(db: pg.Client, businessId: string, userId: string, locationId: string, name: string) {
  const id = await insertId(
    db,
    `INSERT INTO public.business_professionals (
       business_id, name, profession, practice_areas, auto_accept_requests, is_active, professional_type, linked_user_id
     ) VALUES ($1, $2, 'Secretariado', '{}', false, true, 'temp', $3) RETURNING id`,
    [businessId, name, userId],
    name,
  )
  await db.query(
    `INSERT INTO public.professional_agenda_location_access (business_id, professional_id, location_id) VALUES ($1, $2, $3)`,
    [businessId, id, locationId],
  )
}

async function main() {
  const db = await connectLocalDb()
  const stamp = Date.now().toString(36)
  const userIds: string[] = []
  const bizIds: string[] = []
  let actionError: unknown = null

  try {
    const policies = await db.query<{ policyname: string }>(
      `SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = 'business_closed_dates'`,
    )
    const names = policies.rows.map((row) => row.policyname)
    if (names.includes('Secretariado: manage closed dates in allowed locations')) fail('policy da 332 ainda ativa')
    if (!names.includes('Secretariado: manage assisted professional closed dates')) fail('policy da 384 ausente')

    const ownerId = await createOwner(db, `dono-rls-fechado-${stamp}@klieen.local`, 'Dono RLS Fechado')
    userIds.push(ownerId)
    const secId = await createOwner(db, `sec-rls-fechado-${stamp}@klieen.local`, 'Sec RLS Fechado', false)
    userIds.push(secId)
    const { businessId, locationId } = await createBusinessWithMainLocation(db, ownerId, `Clinica R ${stamp}`, `clinica-r-${stamp}`)
    bizIds.push(businessId)
    const otherLocation = await createLocation(db, businessId, `Unidade 2 ${stamp}`, false)
    const profA = await createProfessional(db, businessId, `Dra A ${stamp}`)
    const profB = await createProfessional(db, businessId, `Dr B ${stamp}`)
    await createSecretariado(db, businessId, secId, locationId, `Secretariado ${stamp}`)
    await db.query(
      `INSERT INTO public.professional_schedules (professional_id, location_id, day_of_week) VALUES ($1, $2, 1)`,
      [profA, locationId],
    )

    const seed = (offset: number, loc: string | null, prof: string | null) =>
      insertId(
        db,
        `INSERT INTO public.business_closed_dates (business_id, location_id, date, reason, professional_id)
         VALUES ($1, $2, current_date + $3::int, 'seed', $4) RETURNING id`,
        [businessId, loc, offset, prof],
        'fechamento',
      )
    const reasonOf = (id: string) => cell<string>(db, 'SELECT reason AS v FROM public.business_closed_dates WHERE id = $1', id)
    const profOf = (id: string) => cell<string>(db, 'SELECT professional_id::text AS v FROM public.business_closed_dates WHERE id = $1', id)

    const wholeGlobal = await seed(10, null, null)
    const wholeAtUnit = await seed(11, locationId, null)
    const ofB = await seed(12, locationId, profB)
    const ofA = await seed(13, locationId, profA)

    const sec = (text: string, params: unknown[]) => asUser(secId, text, params)
    const expectNoRows = async (label: string, text: string, params: unknown[], id: string) => {
      const res = await sec(text, params)
      if (res.rowCount !== 0) fail(`${label}: afetou ${res.rowCount} linha(s)`)
      if ((await reasonOf(id)) !== 'seed') fail(`${label}: linha mudou`)
      console.log(`${label}: 0 linhas`)
    }
    const expectRefused = async (label: string, text: string, params: unknown[]) => {
      try {
        await sec(text, params)
      } catch (error) {
        if (!RLS_DENIED.test(error instanceof Error ? error.message : '')) throw error
        console.log(`${label}: recusado pela RLS`)
        return
      }
      fail(`${label}: banco aceitou`)
    }
    const insertSql = `INSERT INTO public.business_closed_dates (business_id, location_id, date, reason, professional_id)
                       VALUES ($1, $2, current_date + $3::int, 'sec', $4)`
    const deleteSql = 'DELETE FROM public.business_closed_dates WHERE id = $1'
    const updateSql = `UPDATE public.business_closed_dates SET reason = 'sec' WHERE id = $1`

    await expectNoRows('DELETE negócio inteiro (sem unidade)', deleteSql, [wholeGlobal], wholeGlobal)
    await expectNoRows('DELETE negócio inteiro (unidade liberada)', deleteSql, [wholeAtUnit], wholeAtUnit)
    await expectNoRows('UPDATE negócio inteiro (unidade liberada)', updateSql, [wholeAtUnit], wholeAtUnit)
    await expectRefused('INSERT negócio inteiro (unidade liberada)', insertSql, [businessId, locationId, 20, null])
    await expectRefused('INSERT negócio inteiro (sem unidade)', insertSql, [businessId, null, 21, null])
    await expectNoRows('DELETE agenda de B (não assistido)', deleteSql, [ofB], ofB)
    await expectNoRows('UPDATE agenda de B (não assistido)', updateSql, [ofB], ofB)
    await expectRefused('INSERT agenda de B (não assistido)', insertSql, [businessId, locationId, 22, profB])
    await expectRefused('INSERT agenda de A em unidade não liberada', insertSql, [businessId, otherLocation, 23, profA])
    await expectRefused('UPDATE agenda de A para negócio inteiro',
      'UPDATE public.business_closed_dates SET professional_id = NULL WHERE id = $1', [ofA])
    await expectRefused('UPDATE agenda de A para B',
      'UPDATE public.business_closed_dates SET professional_id = $2 WHERE id = $1', [ofA, profB])
    if ((await profOf(ofA)) !== profA) fail('agenda de A mudou de profissional')

    const visible = await sec('SELECT count(*)::int AS n FROM public.business_closed_dates WHERE business_id = $1', [businessId])
    if (visible.rows[0]?.n !== 4) fail(`leitura do secretariado: ${visible.rows[0]?.n} de 4`)
    console.log('SELECT do secretariado: 4 de 4 (leitura mantida)')

    const inserted = await sec(`${insertSql} RETURNING id`, [businessId, locationId, 24, profA])
    const newId = (inserted.rows[0] as { id?: string } | undefined)?.id ?? fail('INSERT agenda de A sem id')
    console.log('INSERT agenda de A (assistido): ok')
    if ((await sec(updateSql, [ofA])).rowCount !== 1 || (await reasonOf(ofA)) !== 'sec') fail('UPDATE agenda de A falhou')
    console.log('UPDATE agenda de A (assistido): 1 linha')
    if ((await sec(deleteSql, [newId])).rowCount !== 1) fail('DELETE agenda de A falhou')
    console.log('DELETE agenda de A (assistido): 1 linha')

    console.log('smoke-closed-date-rls-secretariado ok')
  } catch (error) {
    actionError = error
  } finally {
    await finishRehearsal(db, userIds, bizIds, actionError)
  }
}

runSmoke(main)
