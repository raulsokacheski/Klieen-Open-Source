/**
 * Gravações clínicas (ficha e documentos) com escopo derivado da sessão. Atores: dono V (vítima,
 * profissionais A e B), dono W (intruso com cookie active_business_id em V), convidado vinculado
 * a A e secretariado da unidade principal (assiste A, que tem grade lá; B fica fora).
 * (a) intruso e (b) convidado em registros de B: erro seguro e nada muda; (c) secretariado: sem
 * receita, sem profissional não assistido; recibo do assistido grava; (d) dono e convidado gravam
 * e o banco reflete (conteúdo muda, vínculos da linha não; receita travada não troca de tipo).
 * Não envia e-mail. Apaga o ensaio no fim.
 *
 * node --experimental-transform-types --import ./scripts/register-local-ts.mjs scripts/smoke-clinical-writes-scope.ts
 */
import { randomBytes } from 'node:crypto'
import pg from 'pg'
import {
  UNSAFE_ERROR,
  captureTranslatorErrors,
  cell,
  connectLocalDb,
  createBusinessWithMainLocation,
  createLocation,
  createOwner,
  createProfessional,
  createSecretariado,
  errorOf,
  fail,
  finishRehearsal,
  insertId,
  openSession,
  runSmoke,
  type ActionResult,
} from './smoke-owner-helpers.ts'

const RLS_DENIED = /row-level security/i
const EMPTY_HTML = '<p>ensaio</p>'

async function grantClinicPlan(db: pg.Client, businessId: string) {
  await db.query(
    `INSERT INTO public.business_subscriptions (business_id, plan_id, starts_at, expires_at)
     SELECT $1, id, now(), now() + interval '30 days' FROM public.subscription_plans WHERE slug = 'clinica'
     ON CONFLICT (business_id) DO UPDATE SET plan_id = EXCLUDED.plan_id, expires_at = EXCLUDED.expires_at`,
    [businessId],
  )
}

const createPatient = (db: pg.Client, businessId: string, label: string) =>
  insertId(
    db,
    `INSERT INTO public.business_patients (business_id, canonical_name, canonical_phone)
     VALUES ($1, $2, '5541999990077') RETURNING id`,
    [businessId, `Paciente ${label}`],
    `paciente ${label}`,
  )

const createBooking = (db: pg.Client, businessId: string, locationId: string, professionalId: string, patientId: string, label: string) =>
  insertId(
    db,
    `INSERT INTO public.booking_requests (
       business_id, location_id, patient_name, patient_phone, preferred_date, preferred_time,
       professional_id, status, booking_source, service_duration_min, business_patient_id
     ) VALUES ($1, $2, $3, '5541999990077', current_date, '10:00', $4, 'scheduled', 'dashboard_scheduled', 30, $5)
     RETURNING id`,
    [businessId, locationId, `Paciente ${label}`, professionalId, patientId],
    `agendamento ${label}`,
  )

/** Estado clínico observável do negócio (ids, vínculos, trava, tipo e carimbo de atualização). */
const snapshot = (db: pg.Client, businessId: string) =>
  cell<string>(
    db,
    `SELECT concat_ws('#',
       (SELECT string_agg(concat_ws('|', id, professional_id, business_patient_id, booking_id, finalized_at, updated_at), ',' ORDER BY id)
          FROM public.clinical_ficha_records WHERE business_id = $1),
       (SELECT string_agg(concat_ws('|', id, professional_id, business_patient_id, booking_id, document_type, finalized_at, updated_at), ',' ORDER BY id)
          FROM public.clinical_documents WHERE business_id = $1)) AS v`,
    businessId,
  )

const rowOf = (db: pg.Client, table: 'clinical_ficha_records' | 'clinical_documents', id: string) =>
  cell<string>(
    db,
    `SELECT concat_ws('|', professional_id, business_patient_id, booking_id, CASE WHEN finalized_at IS NULL THEN 'open' ELSE 'locked' END, updated_at) AS v
     FROM public.${table} WHERE id = $1`,
    id,
  )

async function main() {
  const db = await connectLocalDb()
  // Chave efêmera só se o ambiente não tiver uma: as linhas cifradas do ensaio são apagadas no fim.
  process.env.PROFILE_ENCRYPTION_KEY ||= randomBytes(32).toString('hex')
  const stamp = Date.now().toString(36)
  const guestEmail = `convidado-clinico-${stamp}@klieen.local`
  const userIds: string[] = []
  const bizIds: string[] = []
  let actionError: unknown = null
  let translator: ReturnType<typeof captureTranslatorErrors> | null = null

  try {
    const ownerId = await createOwner(db, `dono-clinico-${stamp}@klieen.local`, 'Dono Clinico')
    const intruderId = await createOwner(db, `intruso-clinico-${stamp}@klieen.local`, 'Intruso Clinico')
    const guestId = await createOwner(db, guestEmail, 'Convidado Clinico', false)
    const secId = await createOwner(db, `secretariado-clinico-${stamp}@klieen.local`, 'Secretariado Clinico', false)
    userIds.push(ownerId, intruderId, guestId, secId)

    const { businessId, locationId } = await createBusinessWithMainLocation(db, ownerId, `Clinica C ${stamp}`, `clinica-c-${stamp}`)
    const foreign = await createBusinessWithMainLocation(db, intruderId, `Clinica X ${stamp}`, `clinica-x-${stamp}`)
    bizIds.push(businessId, foreign.businessId)
    await grantClinicPlan(db, businessId)
    await grantClinicPlan(db, foreign.businessId)
    const profA = await createProfessional(db, businessId, `Dra A ${stamp}`)
    const profB = await createProfessional(db, businessId, `Dr B ${stamp}`)
    await createSecretariado(db, businessId, secId, locationId, `Secretariado ${stamp}`)
    await db.query(
      `INSERT INTO public.professional_schedules (professional_id, location_id, day_of_week) VALUES ($1, $2, 1)`,
      [profA, locationId],
    )
    const schemaId = await insertId(
      db,
      `INSERT INTO public.prontuario_schemas (business_id, name, schema_kind, is_active)
       VALUES ($1, 'Saúde ocular', 'clinical_saude_ocular', true) RETURNING id`,
      [businessId],
      'ficha clínica',
    )
    const patient = await createPatient(db, businessId, `P ${stamp}`)
    const otherPatient = await createPatient(db, businessId, `Q ${stamp}`)
    const foreignPatient = await createPatient(db, foreign.businessId, `W ${stamp}`)
    const bookingA = await createBooking(db, businessId, locationId, profA, patient, `A ${stamp}`)
    // B atende só numa segunda unidade: sem grade nem agendamento na unidade do secretariado.
    const secondLocation = await createLocation(db, businessId, `Unidade 2 ${stamp}`, false)
    const bookingB = await createBooking(db, businessId, secondLocation, profB, patient, `B ${stamp}`)

    translator = captureTranslatorErrors()
    const professionals = await import('../src/lib/actions/professionals.ts')
    const ficha = await import('../src/lib/actions/clinical-ficha.ts')
    const docs = await import('../src/lib/actions/clinical-documents.ts')
    const bookings = await import('../src/lib/actions/booking-request.ts')

    const asOwnerOf = (professionalId: string) => () =>
      openSession(db, ownerId, businessId, { extraCookies: { selected_professional_id: professionalId } })
    const asIntruder = () => openSession(db, intruderId, businessId)
    const asGuest = () => openSession(db, guestId, businessId, { businessAccount: false })
    const asSec = () => openSession(db, secId, businessId, { businessAccount: false })

    await asOwnerOf(profA)()
    const invite = await professionals.sendProfessionalInvite(profA, guestEmail)
    if ('error' in invite) fail(`convite: ${invite.error}`)
    if (invite.emailSent !== false) fail('a action tratou o e-mail como enviado')
    await asGuest()
    const accepted = await professionals.respondToInvite(invite.inviteId, true)
    if ('error' in accepted) fail(`aceite: ${accepted.error}`)

    const fichaInput = (professionalId: string, extra: Record<string, unknown> = {}) => ({
      schemaId,
      professionalId,
      specialtyContext: 'optometria' as const,
      payload: {},
      renderedHtml: EMPTY_HTML,
      skipDerivedDocs: true,
      ...extra,
    })
    const docInput = (professionalId: string, documentType: 'receipt' | 'prescription' | 'declaration', extra: Record<string, unknown> = {}) => ({
      businessPatientId: patient,
      professionalId,
      documentType,
      payload: {},
      renderedHtml: EMPTY_HTML,
      ...extra,
    })
    const mustId = async (label: string, run: () => Promise<{ error?: string; id?: string }>) => {
      const result = await run()
      if (result.error || !result.id) fail(`${label}: falhou "${result.error ?? 'sem id'}"`)
      console.log(`${label}: gravou`)
      return result.id
    }
    const expectDenied = async (label: string, asActor: () => Promise<void>, run: () => Promise<ActionResult | { error?: string }>) => {
      const before = await snapshot(db, businessId)
      await asActor()
      const message = errorOf((await run()) as ActionResult) ?? fail(`${label}: conseguiu gravar`)
      if (UNSAFE_ERROR.test(message)) fail(`${label}: erro inseguro "${message}"`)
      if ((await snapshot(db, businessId)) !== before) fail(`${label}: banco mudou`)
      console.log(`${label}: negado "${message}"`)
    }

    // Fixtures legítimas: ficha/receita de B (dono com seletor em B) e ficha de A (convidado).
    await asOwnerOf(profB)()
    const fichaB = await mustId('(d) dono grava ficha do atendimento de B', () => ficha.saveClinicalFichaRecord(fichaInput(profB, { bookingId: bookingB })))
    const fichaBAvulsa = await mustId('(d) dono grava ficha avulsa de B', () => ficha.saveClinicalFichaRecord(fichaInput(profB, { businessPatientId: patient })))
    const rxB = await mustId('(d) dono grava receita avulsa de B', () => docs.saveClinicalDocument(docInput(profB, 'prescription')))
    await asGuest()
    const fichaA = await mustId('(d) convidado grava ficha do próprio atendimento', () => ficha.saveClinicalFichaRecord(fichaInput(profA, { bookingId: bookingA })))
    const guestFicha = await rowOf(db, 'clinical_ficha_records', fichaA)
    if (guestFicha?.startsWith(`${profA}|${patient}|${bookingA}|open`) !== true) {
      fail(`(d) ficha do convidado com vínculos inesperados: ${guestFicha}`)
    }

    // (a) dono de outro negócio com cookie no negócio da vítima.
    await expectDenied('(a) intruso edita ficha de A', asIntruder, () => ficha.saveClinicalFichaRecord(fichaInput(profA, { id: fichaA, bookingId: bookingA })))
    await expectDenied('(a) intruso cria ficha no atendimento de B', asIntruder, () => ficha.saveClinicalFichaRecord(fichaInput(profB, { bookingId: bookingB })))
    await expectDenied('(a) intruso finaliza ficha avulsa de B', asIntruder, () => ficha.finalizeClinicalFichaRecord(fichaBAvulsa))
    await expectDenied('(a) intruso gera receita da ficha de B', asIntruder, () => ficha.createPrescriptionFromFicha(fichaB))
    await expectDenied('(a) intruso gera declaração da ficha de A', asIntruder, () => ficha.createDeclarationFromFicha(fichaA))
    await expectDenied('(a) intruso grava recibo para A', asIntruder, () => docs.saveClinicalDocument(docInput(profA, 'receipt')))
    await expectDenied('(a) intruso finaliza receita de B', asIntruder, () => docs.finalizeClinicalPrescriptionRecord(rxB))
    await expectDenied('(a) intruso confirma receita de B', asIntruder, () => docs.confirmClinicalPrescription(rxB))

    // (b) convidado vinculado a A tentando registros do profissional B.
    await expectDenied('(b) convidado cria ficha para B', asGuest, () => ficha.saveClinicalFichaRecord(fichaInput(profB, { bookingId: bookingB })))
    await expectDenied('(b) convidado cria ficha própria no atendimento de B', asGuest, () => ficha.saveClinicalFichaRecord(fichaInput(profA, { bookingId: bookingB })))
    await expectDenied('(b) convidado edita ficha de B dizendo ser A', asGuest, () => ficha.saveClinicalFichaRecord(fichaInput(profA, { id: fichaB })))
    await expectDenied('(b) convidado finaliza ficha avulsa de B', asGuest, () => ficha.finalizeClinicalFichaRecord(fichaBAvulsa))
    await expectDenied('(b) convidado gera receita da ficha de B', asGuest, () => ficha.createPrescriptionFromFicha(fichaB))
    await expectDenied('(b) convidado gera declaração da ficha de B', asGuest, () => ficha.createDeclarationFromFicha(fichaB))
    await expectDenied('(b) convidado grava recibo para B', asGuest, () => docs.saveClinicalDocument(docInput(profB, 'receipt')))
    await expectDenied('(b) convidado edita receita de B', asGuest, () => docs.saveClinicalDocument(docInput(profA, 'prescription', { id: rxB })))
    await expectDenied('(b) convidado finaliza receita de B', asGuest, () => docs.finalizeClinicalPrescriptionRecord(rxB))
    await expectDenied('(b) convidado grava recibo com paciente de outro negócio', asGuest, () =>
      docs.saveClinicalDocument(docInput(profA, 'receipt', { businessPatientId: foreignPatient, bookingId: bookingA })))

    // (c) secretariado: nunca receita; só profissional assistido (A) na unidade permitida.
    await expectDenied('(c) secretariado grava receita de A', asSec, () => docs.saveClinicalDocument(docInput(profA, 'prescription')))
    await expectDenied('(c) secretariado finaliza receita de B', asSec, () => docs.finalizeClinicalPrescriptionRecord(rxB))
    await expectDenied('(c) secretariado grava recibo de B (não assistido)', asSec, () => docs.saveClinicalDocument(docInput(profB, 'receipt', { bookingId: bookingB })))
    await expectDenied('(c) secretariado finaliza ficha avulsa de B', asSec, () => ficha.finalizeClinicalFichaRecord(fichaBAvulsa))
    await expectDenied('(c) secretariado grava ficha de A (pré-atendimento)', asSec, () => ficha.saveClinicalFichaRecord(fichaInput(profA, { id: fichaA })))
    await asSec()
    const secReceipt = await mustId('(c) secretariado grava recibo de A (assistido)', () => docs.saveClinicalDocument(docInput(profA, 'receipt', { bookingId: bookingA })))
    if ((await rowOf(db, 'clinical_documents', secReceipt))?.startsWith(`${profA}|${patient}|${bookingA}|open`) !== true) {
      fail('(c) recibo do secretariado com vínculos inesperados')
    }

    // (d) gravações legítimas refletidas no banco.
    await asGuest()
    const beforeEdit = await rowOf(db, 'clinical_ficha_records', fichaA)
    await mustId('(d) convidado edita a própria ficha (tenta trocar paciente)', () =>
      ficha.saveClinicalFichaRecord(fichaInput(profA, { id: fichaA, businessPatientId: otherPatient })))
    const afterEdit = await rowOf(db, 'clinical_ficha_records', fichaA)
    if (!afterEdit || afterEdit === beforeEdit) fail('(d) edição do convidado não refletiu')
    if (!afterEdit.startsWith(`${profA}|${patient}|${bookingA}|`)) fail('(d) edição trocou vínculos da ficha')

    const derived = await ficha.saveClinicalFichaRecord(fichaInput(profA, { id: fichaA, skipDerivedDocs: false }))
    if (derived.error || !derived.createdTerm || !derived.createdDeclaration) {
      fail(`(d) documentos derivados da ficha do convidado: ${JSON.stringify(derived)}`)
    }
    const derivedDocs = await cell<number>(
      db,
      `SELECT count(*)::int AS v FROM public.clinical_documents
       WHERE booking_id = $1 AND document_type = 'declaration' AND source_ficha_id IS NOT NULL`,
      bookingA,
    )
    if (derivedDocs !== 2) fail(`(d) declaração + termo derivados no banco: ${derivedDocs}`)
    console.log('(d) convidado salva ficha e o servidor deriva declaração + termo no próprio escopo')

    await asOwnerOf(profB)()
    const finalized = errorOf(await ficha.finalizeClinicalFichaRecord(fichaBAvulsa))
    if (finalized) fail(`(d) dono finaliza ficha avulsa de B: ${finalized}`)
    if ((await rowOf(db, 'clinical_ficha_records', fichaBAvulsa))?.includes('|locked|') !== true) fail('(d) ficha avulsa não travou')
    console.log('(d) dono finaliza ficha avulsa de B: travada')
    const rxLocked = errorOf(await docs.finalizeClinicalPrescriptionRecord(rxB))
    if (rxLocked) fail(`(d) dono finaliza receita de B: ${rxLocked}`)
    console.log('(d) dono finaliza receita avulsa de B: travada')

    await expectDenied('(b) convidado cria adendo na ficha de B', asGuest, () =>
      ficha.createClinicalFichaAddendum({ parentId: fichaBAvulsa, reason: 'correção', payload: {}, renderedHtml: EMPTY_HTML }))
    await expectDenied('(b) convidado cria adendo na receita de B', asGuest, () =>
      docs.createClinicalPrescriptionAddendum({ parentId: rxB, reason: 'correção', payload: {}, renderedHtml: EMPTY_HTML }))
    await expectDenied('(d) dono troca tipo da receita travada', asOwnerOf(profB), () =>
      docs.saveClinicalDocument(docInput(profB, 'declaration', { id: rxB })))

    await asOwnerOf(profB)()
    await mustId('(d) dono cria adendo na ficha de B', () =>
      ficha.createClinicalFichaAddendum({ parentId: fichaBAvulsa, reason: 'correção', payload: {}, renderedHtml: EMPTY_HTML }))
    await mustId('(d) dono cria adendo na receita de B', () =>
      docs.createClinicalPrescriptionAddendum({ parentId: rxB, reason: 'correção', payload: {}, renderedHtml: EMPTY_HTML }))
    const addenda = await cell<number>(
      db,
      `SELECT ((SELECT count(*) FROM public.clinical_ficha_records WHERE parent_id IS NOT NULL AND business_id = $1)
             + (SELECT count(*) FROM public.clinical_documents WHERE parent_id IS NOT NULL AND business_id = $1))::int AS v`,
      businessId,
    )
    if (addenda !== 2) fail(`(d) adendos no banco: ${addenda}`)

    await asGuest()
    const ended = await bookings.endSessionAndMarkDone(bookingA)
    if (ended.error) fail(`(d) convidado encerra o próprio atendimento: ${ended.error}`)
    const openAfterEnd = await cell<number>(
      db,
      `SELECT ((SELECT count(*) FROM public.clinical_ficha_records WHERE booking_id = $1 AND finalized_at IS NULL)
             + (SELECT count(*) FROM public.clinical_documents
                 WHERE booking_id = $1 AND document_type = 'declaration' AND finalized_at IS NULL))::int AS v`,
      bookingA,
    )
    if (openAfterEnd !== 0) fail(`(d) encerramento deixou ${openAfterEnd} registro(s) clínico(s) abertos`)
    console.log('(d) convidado encerra o atendimento: ficha e declarações travadas')

    const unexpected = translator.errors.filter((line) => !RLS_DENIED.test(line))
    if (unexpected.length > 0) fail(`tradutor: ${unexpected.join(' | ')}`)
    console.log('smoke-clinical-writes-scope ok')
  } catch (error) {
    actionError = error
  } finally {
    translator?.restore()
    // professional_id é ON DELETE RESTRICT: apaga o clínico antes da cascata dos negócios.
    await db.query('DELETE FROM public.clinical_documents WHERE business_id = ANY($1::uuid[])', [bizIds]).catch(() => undefined)
    await db.query('DELETE FROM public.clinical_ficha_records WHERE business_id = ANY($1::uuid[])', [bizIds]).catch(() => undefined)
    await finishRehearsal(db, userIds, bizIds, actionError)
  }
}

runSmoke(main)
