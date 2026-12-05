/**
 * RLS clínica (migrations 385–386) direto no Postgres local como authenticated + app.user_id
 * do vinculado e do secretariado, sem passar pelas actions.
 * Vinculado a A: lê/grava só A (open); DELETE e receita finalizada não passam; B fica fora.
 * Secretariado (unidade principal, A assistido): ficha + declaration/receipt de A ok;
 * B, receita e DELETE fora (SELECT ficha restrito na 386).
 * Apaga o ensaio no fim.
 *
 * node --experimental-transform-types --import ./scripts/register-local-ts.mjs scripts/smoke-clinical-rls-linked.ts
 */
import pg from 'pg'
import {
  cell,
  connectLocalDb,
  createBusinessWithMainLocation,
  createLocation,
  createOwner,
  createProfessional,
  createSecretariado,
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

async function main() {
  const db = await connectLocalDb()
  const stamp = Date.now().toString(36)
  const userIds: string[] = []
  const bizIds: string[] = []
  let actionError: unknown = null

  try {
    const policies = await db.query<{ policyname: string }>(
      `SELECT policyname FROM pg_policies
       WHERE schemaname = 'public' AND tablename IN ('clinical_ficha_records', 'clinical_documents')
       ORDER BY tablename, policyname`,
    )
    const names = policies.rows.map((row) => row.policyname)
    if (names.includes('Linked professional: access clinical ficha records')) {
      fail('policy FOR ALL do vinculado em ficha ainda ativa')
    }
    if (names.includes('Linked professional: access clinical documents')) {
      fail('policy FOR ALL do vinculado em documentos ainda ativa')
    }
    if (names.includes('Secretariado: manage declaration and receipt documents')) {
      fail('policy FOR ALL do secretariado em documentos ainda ativa')
    }
    if (!names.includes('Linked professional: read own clinical ficha records')) {
      fail('policy 385 ficha SELECT ausente')
    }
    if (!names.includes('Secretariado: insert declaration and receipt for assisted')) {
      fail('policy 385 secretariado INSERT ausente')
    }
    if (names.includes('Secretariado: view clinical ficha records')) {
      fail('policy SELECT ampla do secretariado em ficha (335) ainda ativa')
    }
    if (!names.includes('Secretariado: read clinical ficha for assisted')) {
      fail('policy 386 secretariado SELECT ficha assistido ausente')
    }

    const ownerId = await createOwner(db, `dono-rls-clin-${stamp}@klieen.local`, 'Dono RLS Clin')
    userIds.push(ownerId)
    const guestId = await createOwner(db, `guest-rls-clin-${stamp}@klieen.local`, 'Guest RLS Clin', false)
    userIds.push(guestId)
    const secId = await createOwner(db, `sec-rls-clin-${stamp}@klieen.local`, 'Sec RLS Clin', false)
    userIds.push(secId)

    const { businessId, locationId } = await createBusinessWithMainLocation(
      db,
      ownerId,
      `Clinica C ${stamp}`,
      `clinica-c-${stamp}`,
    )
    bizIds.push(businessId)

    const otherOwner = await createOwner(db, `outro-rls-clin-${stamp}@klieen.local`, 'Outro RLS Clin')
    userIds.push(otherOwner)
    const otherBiz = await createBusinessWithMainLocation(
      db,
      otherOwner,
      `Outra C ${stamp}`,
      `outra-c-${stamp}`,
    )
    bizIds.push(otherBiz.businessId)

    const otherLocation = await createLocation(db, businessId, `Unidade 2 ${stamp}`, false)
    const profA = await createProfessional(db, businessId, `Dra A ${stamp}`)
    const profB = await createProfessional(db, businessId, `Dr B ${stamp}`)
    await db.query(
      `UPDATE public.business_professionals SET linked_user_id = $1 WHERE id = $2`,
      [guestId, profA],
    )
    await createSecretariado(db, businessId, secId, locationId, `Secretariado ${stamp}`)
    await db.query(
      `INSERT INTO public.professional_schedules (professional_id, location_id, day_of_week) VALUES ($1, $2, 1)`,
      [profA, locationId],
    )
    // B só tem grade/atendimento na unidade 2 (secretariado sem acesso) → não assistido.
    await db.query(
      `INSERT INTO public.professional_schedules (professional_id, location_id, day_of_week) VALUES ($1, $2, 1)`,
      [profB, otherLocation],
    )

    const patientA = await insertId(
      db,
      `INSERT INTO public.business_patients (business_id, canonical_name, canonical_phone)
       VALUES ($1, $2, '5541999990088') RETURNING id`,
      [businessId, `Pac A ${stamp}`],
      'paciente A',
    )
    const patientB = await insertId(
      db,
      `INSERT INTO public.business_patients (business_id, canonical_name, canonical_phone)
       VALUES ($1, $2, '5541999990089') RETURNING id`,
      [businessId, `Pac B ${stamp}`],
      'paciente B',
    )
    const foreignPatient = await insertId(
      db,
      `INSERT INTO public.business_patients (business_id, canonical_name, canonical_phone)
       VALUES ($1, $2, '5541999990090') RETURNING id`,
      [otherBiz.businessId, `Pac X ${stamp}`],
      'paciente estrangeiro',
    )
    const bookingA = await insertId(
      db,
      `INSERT INTO public.booking_requests (
         business_id, location_id, patient_name, patient_phone, preferred_date, preferred_time,
         professional_id, status, booking_source, service_duration_min, business_patient_id
       ) VALUES ($1, $2, $3, '5541999990088', current_date, '10:00', $4, 'scheduled', 'dashboard_scheduled', 30, $5)
       RETURNING id`,
      [businessId, locationId, `Pac A ${stamp}`, profA, patientA],
      'agendamento A',
    )
    const bookingB = await insertId(
      db,
      `INSERT INTO public.booking_requests (
         business_id, location_id, patient_name, patient_phone, preferred_date, preferred_time,
         professional_id, status, booking_source, service_duration_min, business_patient_id
       ) VALUES ($1, $2, $3, '5541999990089', current_date, '11:00', $4, 'scheduled', 'dashboard_scheduled', 30, $5)
       RETURNING id`,
      [businessId, otherLocation, `Pac B ${stamp}`, profB, patientB],
      'agendamento B',
    )

    const fichaA = await insertId(
      db,
      `INSERT INTO public.clinical_ficha_records (
         business_id, business_patient_id, professional_id, booking_id, specialty_context, payload_enc
       ) VALUES ($1, $2, $3, $4, 'optometria', '{}'::jsonb) RETURNING id`,
      [businessId, patientA, profA, bookingA],
      'ficha A',
    )
    const fichaB = await insertId(
      db,
      `INSERT INTO public.clinical_ficha_records (
         business_id, business_patient_id, professional_id, booking_id, specialty_context, payload_enc
       ) VALUES ($1, $2, $3, $4, 'optometria', '{}'::jsonb) RETURNING id`,
      [businessId, patientB, profB, bookingB],
      'ficha B',
    )
    const lockedRx = await insertId(
      db,
      `INSERT INTO public.clinical_documents (
         business_id, business_patient_id, professional_id, booking_id, document_type, payload_enc, finalized_at
       ) VALUES ($1, $2, $3, $4, 'prescription', '{}'::jsonb, now()) RETURNING id`,
      [businessId, patientA, profA, bookingA],
      'receita travada A',
    )
    const openRx = await insertId(
      db,
      `INSERT INTO public.clinical_documents (
         business_id, business_patient_id, professional_id, booking_id, document_type, payload_enc
       ) VALUES ($1, $2, $3, $4, 'prescription', '{}'::jsonb) RETURNING id`,
      [businessId, patientA, profA, bookingA],
      'receita aberta A',
    )
    const receiptA = await insertId(
      db,
      `INSERT INTO public.clinical_documents (
         business_id, business_patient_id, professional_id, booking_id, document_type, payload_enc
       ) VALUES ($1, $2, $3, $4, 'receipt', '{}'::jsonb) RETURNING id`,
      [businessId, patientA, profA, bookingA],
      'recibo A',
    )
    const receiptB = await insertId(
      db,
      `INSERT INTO public.clinical_documents (
         business_id, business_patient_id, professional_id, booking_id, document_type, payload_enc
       ) VALUES ($1, $2, $3, $4, 'receipt', '{}'::jsonb) RETURNING id`,
      [businessId, patientB, profB, bookingB],
      'recibo B',
    )

    const guest = (text: string, params: unknown[]) => asUser(guestId, text, params)
    const sec = (text: string, params: unknown[]) => asUser(secId, text, params)

    const expectNoRows = async (
      who: typeof guest,
      label: string,
      text: string,
      params: unknown[],
      check: () => Promise<void>,
    ) => {
      const res = await who(text, params)
      if (res.rowCount !== 0) fail(`${label}: afetou ${res.rowCount} linha(s)`)
      await check()
      console.log(`${label}: 0 linhas`)
    }
    const expectRefused = async (who: typeof guest, label: string, text: string, params: unknown[]) => {
      try {
        await who(text, params)
      } catch (error) {
        if (!RLS_DENIED.test(error instanceof Error ? error.message : '')) throw error
        console.log(`${label}: recusado pela RLS`)
        return
      }
      fail(`${label}: banco aceitou`)
    }

    // --- Vinculado ---
    const guestFichas = await guest(
      'SELECT id FROM public.clinical_ficha_records WHERE business_id = $1 ORDER BY id',
      [businessId],
    )
    if (guestFichas.rowCount !== 1 || guestFichas.rows[0]?.id !== fichaA) {
      fail(`vinculado SELECT ficha: viu ${guestFichas.rowCount}`)
    }
    console.log('vinculado SELECT ficha: só A')

    const guestDocs = await guest(
      `SELECT id, document_type FROM public.clinical_documents WHERE business_id = $1 ORDER BY id`,
      [businessId],
    )
    if (guestDocs.rowCount !== 3) fail(`vinculado SELECT docs: ${guestDocs.rowCount}`)
    console.log('vinculado SELECT docs: 3 de A')

    await expectNoRows(
      guest,
      'vinculado DELETE ficha A',
      'DELETE FROM public.clinical_ficha_records WHERE id = $1',
      [fichaA],
      async () => {
        if ((await cell<string>(db, 'SELECT id::text AS v FROM public.clinical_ficha_records WHERE id = $1', fichaA)) !== fichaA) {
          fail('ficha A sumiu')
        }
      },
    )
    await expectNoRows(
      guest,
      'vinculado UPDATE receita finalizada',
      `UPDATE public.clinical_documents SET payload_enc = '{"x":1}'::jsonb WHERE id = $1`,
      [lockedRx],
      async () => {
        const fin = await cell<string>(
          db,
          `SELECT CASE WHEN finalized_at IS NULL THEN 'open' ELSE 'locked' END AS v FROM public.clinical_documents WHERE id = $1`,
          lockedRx,
        )
        if (fin !== 'locked') fail('receita travada mudou')
      },
    )
    await expectRefused(
      guest,
      'vinculado INSERT ficha de B',
      `INSERT INTO public.clinical_ficha_records (
         business_id, business_patient_id, professional_id, booking_id, specialty_context, payload_enc
       ) VALUES ($1, $2, $3, $4, 'optometria', '{}'::jsonb)`,
      [businessId, patientB, profB, bookingB],
    )
    await expectRefused(
      guest,
      'vinculado INSERT ficha com paciente de outro negócio',
      `INSERT INTO public.clinical_ficha_records (
         business_id, business_patient_id, professional_id, booking_id, specialty_context, payload_enc
       ) VALUES ($1, $2, $3, $4, 'optometria', '{}'::jsonb)`,
      [businessId, foreignPatient, profA, bookingA],
    )
    await expectRefused(
      guest,
      'vinculado INSERT ficha com atendimento de B',
      `INSERT INTO public.clinical_ficha_records (
         business_id, business_patient_id, professional_id, booking_id, specialty_context, payload_enc
       ) VALUES ($1, $2, $3, $4, 'optometria', '{}'::jsonb)`,
      [businessId, patientA, profA, bookingB],
    )

    const guestInsert = await guest(
      `INSERT INTO public.clinical_ficha_records (
         business_id, business_patient_id, professional_id, booking_id, specialty_context, payload_enc
       ) VALUES ($1, $2, $3, $4, 'optometria', '{"ok":true}'::jsonb) RETURNING id`,
      [businessId, patientA, profA, bookingA],
    )
    const guestFichaId = (guestInsert.rows[0] as { id?: string } | undefined)?.id ?? fail('INSERT ficha A sem id')
    console.log('vinculado INSERT ficha A: ok')

    if (
      (await guest(
        `UPDATE public.clinical_ficha_records SET payload_enc = '{"u":1}'::jsonb WHERE id = $1`,
        [guestFichaId],
      )).rowCount !== 1
    ) {
      fail('vinculado UPDATE ficha aberta falhou')
    }
    console.log('vinculado UPDATE ficha aberta: 1 linha')

    if (
      (await guest(
        `UPDATE public.clinical_documents SET payload_enc = '{"u":1}'::jsonb WHERE id = $1`,
        [openRx],
      )).rowCount !== 1
    ) {
      fail('vinculado UPDATE receita aberta falhou')
    }
    console.log('vinculado UPDATE receita aberta: 1 linha')

    // --- Secretariado ---
    const secFichas = await sec(
      'SELECT id FROM public.clinical_ficha_records WHERE business_id = $1 ORDER BY id',
      [businessId],
    )
    const secFichaIds = new Set(secFichas.rows.map((row) => (row as { id: string }).id))
    // Inclui fichaA + a ficha que o vinculado acabou de inserir para A; nunca fichaB.
    if (!secFichaIds.has(fichaA) || !secFichaIds.has(guestFichaId) || secFichaIds.has(fichaB)) {
      fail(`secretariado SELECT ficha fora do escopo: ${[...secFichaIds].join(',')}`)
    }
    console.log('secretariado SELECT ficha: só A (sem B)')

    const secDocs = await sec(
      `SELECT id, document_type FROM public.clinical_documents WHERE business_id = $1 ORDER BY id`,
      [businessId],
    )
    const secIds = new Set(secDocs.rows.map((row) => (row as { id: string }).id))
    if (!secIds.has(receiptA) || secIds.has(receiptB) || secIds.has(lockedRx) || secIds.has(openRx)) {
      fail(`secretariado SELECT docs fora do escopo: ${[...secIds].join(',')}`)
    }
    console.log('secretariado SELECT docs: só recibo de A')

    await expectNoRows(
      sec,
      'secretariado DELETE recibo A',
      'DELETE FROM public.clinical_documents WHERE id = $1',
      [receiptA],
      async () => {
        if ((await cell<string>(db, 'SELECT id::text AS v FROM public.clinical_documents WHERE id = $1', receiptA)) !== receiptA) {
          fail('recibo A sumiu')
        }
      },
    )
    await expectRefused(
      sec,
      'secretariado INSERT receita',
      `INSERT INTO public.clinical_documents (
         business_id, business_patient_id, professional_id, booking_id, document_type, payload_enc
       ) VALUES ($1, $2, $3, $4, 'prescription', '{}'::jsonb)`,
      [businessId, patientA, profA, bookingA],
    )
    await expectRefused(
      sec,
      'secretariado INSERT recibo de B',
      `INSERT INTO public.clinical_documents (
         business_id, business_patient_id, professional_id, booking_id, document_type, payload_enc
       ) VALUES ($1, $2, $3, $4, 'receipt', '{}'::jsonb)`,
      [businessId, patientB, profB, bookingB],
    )

    const secInsert = await sec(
      `INSERT INTO public.clinical_documents (
         business_id, business_patient_id, professional_id, booking_id, document_type, payload_enc
       ) VALUES ($1, $2, $3, $4, 'receipt', '{"sec":true}'::jsonb) RETURNING id`,
      [businessId, patientA, profA, bookingA],
    )
    const secReceiptId = (secInsert.rows[0] as { id?: string } | undefined)?.id ?? fail('INSERT recibo A sem id')
    console.log('secretariado INSERT recibo A: ok')

    if (
      (await sec(
        `UPDATE public.clinical_documents SET payload_enc = '{"sec":2}'::jsonb WHERE id = $1`,
        [receiptA],
      )).rowCount !== 1
    ) {
      fail('secretariado UPDATE recibo A falhou')
    }
    console.log('secretariado UPDATE recibo A: 1 linha')

    await expectNoRows(
      sec,
      'secretariado UPDATE recibo B',
      `UPDATE public.clinical_documents SET payload_enc = '{"x":1}'::jsonb WHERE id = $1`,
      [receiptB],
      async () => {
        /* ok se payload não muda — só conferir existência */
        if (!(await cell<string>(db, 'SELECT id::text AS v FROM public.clinical_documents WHERE id = $1', receiptB))) {
          fail('recibo B sumiu')
        }
      },
    )

    // limpa linhas criadas pelo papel authenticated (owner limpa o resto via CASCADE)
    await db.query('DELETE FROM public.clinical_documents WHERE id = $1', [secReceiptId])
    await db.query('DELETE FROM public.clinical_ficha_records WHERE id = $1', [guestFichaId])

    console.log('smoke-clinical-rls-linked ok')
  } catch (error) {
    actionError = error
  } finally {
    await finishRehearsal(db, userIds, bizIds, actionError)
  }
}

runSmoke(main)
