/**
 * Leituras clínicas (ficha, documento, timeline, arquivo externo, contexto do editor, export-pdf)
 * com escopo derivado da sessão. Atores: dono V (profissionais A e B), dono W (intruso com cookie
 * active_business_id em V), convidado vinculado a A e secretariado da unidade principal (assiste
 * A; B e a segunda unidade ficam fora). (a) intruso não vê nada de V; (b) convidado não vê nada de
 * B; (c) secretariado vê ficha e recibo/declaração de A na unidade permitida, nunca receita, B nem
 * a outra unidade; (d) dono (pelo seletor) e convidado veem o que é deles; (e) export-pdf: 401 sem
 * sessão, 404 idêntico para alheio e inexistente, legítimo passa do escopo (409 sem HTML).
 * Não envia e-mail. Apaga o ensaio no fim.
 *
 * node --experimental-transform-types --import ./scripts/register-local-ts.mjs scripts/smoke-clinical-reads-scope.ts
 */
import { randomBytes } from 'node:crypto'
import pg from 'pg'
import {
  UNSAFE_ERROR,
  captureTranslatorErrors,
  connectLocalDb,
  createBusinessWithMainLocation,
  createLocation,
  createOwner,
  createProfessional,
  createSecretariado,
  fail,
  finishRehearsal,
  insertId,
  openSession,
  runSmoke,
} from './smoke-owner-helpers.ts'
import { checkExportPdf } from './smoke-clinical-reads-export.ts'

const RLS_DENIED = /row-level security/i
const HTML = '<p>ensaio</p>'

type Entry = { id: string; addenda?: Entry[] }

/** Ids visíveis num retorno de action de leitura (erro/null/false = nada visível). */
function visibleIds(result: unknown, label: string): string[] {
  if (result === true) return ['<true>']
  if (!result || typeof result !== 'object') return []
  if (Array.isArray(result)) return (result as Entry[]).map((row) => row.id)
  const r = result as Record<string, unknown>
  if (typeof r.error === 'string' && r.error) {
    if (UNSAFE_ERROR.test(r.error)) fail(`${label}: erro inseguro "${r.error}"`)
    return []
  }
  for (const key of ['record', 'document', 'item']) if (r[key]) return [(r[key] as Entry).id]
  for (const key of ['records', 'documents', 'items']) if (Array.isArray(r[key])) return (r[key] as Entry[]).map((row) => row.id)
  if (Array.isArray(r.groups)) {
    const flat = (items: Entry[]): string[] => items.flatMap((item) => [item.id, ...flat(item.addenda ?? [])])
    return (r.groups as { items: Entry[] }[]).flatMap((group) => flat(group.items))
  }
  if (r.context) return ['<context>']
  if (r.settings) return [(r.settings as { businessId: string }).businessId]
  return []
}

const grantClinicPlan = (db: pg.Client, businessId: string) =>
  db.query(
    `INSERT INTO public.business_subscriptions (business_id, plan_id, starts_at, expires_at)
     SELECT $1, id, now(), now() + interval '30 days' FROM public.subscription_plans WHERE slug = 'clinica'
     ON CONFLICT (business_id) DO UPDATE SET plan_id = EXCLUDED.plan_id, expires_at = EXCLUDED.expires_at`,
    [businessId],
  )

const createBooking = (db: pg.Client, businessId: string, locationId: string, professionalId: string, patientId: string, label: string) =>
  insertId(
    db,
    `INSERT INTO public.booking_requests (
       business_id, location_id, patient_name, patient_phone, preferred_date, preferred_time,
       professional_id, status, booking_source, service_duration_min, business_patient_id
     ) VALUES ($1, $2, $3, '5541999990088', current_date, '11:00', $4, 'scheduled', 'dashboard_scheduled', 30, $5)
     RETURNING id`,
    [businessId, locationId, `Paciente ${label}`, professionalId, patientId],
    `agendamento ${label}`,
  )

const createArchive = (db: pg.Client, businessId: string, patientId: string, professionalId: string | null, bookingId: string | null, ext: string) =>
  insertId(
    db,
    `INSERT INTO public.external_clinical_archives (business_id, business_patient_id, professional_id, booking_id, source, external_id, record_date)
     VALUES ($1, $2, $3, $4, 'iclic', $5, current_date) RETURNING id`,
    [businessId, patientId, professionalId, bookingId, ext],
    `arquivo ${ext}`,
  )

async function main() {
  const db = await connectLocalDb()
  // Chave efêmera só se o ambiente não tiver uma: as linhas cifradas do ensaio são apagadas no fim.
  process.env.PROFILE_ENCRYPTION_KEY ||= randomBytes(32).toString('hex')
  const stamp = Date.now().toString(36)
  const guestEmail = `convidado-leitura-${stamp}@klieen.local`
  const userIds: string[] = []
  const bizIds: string[] = []
  let actionError: unknown = null
  let translator: ReturnType<typeof captureTranslatorErrors> | null = null

  try {
    const ownerId = await createOwner(db, `dono-leitura-${stamp}@klieen.local`, 'Dono Leitura')
    const intruderId = await createOwner(db, `intruso-leitura-${stamp}@klieen.local`, 'Intruso Leitura')
    const guestId = await createOwner(db, guestEmail, 'Convidado Leitura', false)
    const secId = await createOwner(db, `secretariado-leitura-${stamp}@klieen.local`, 'Secretariado Leitura', false)
    userIds.push(ownerId, intruderId, guestId, secId)

    const { businessId, locationId } = await createBusinessWithMainLocation(db, ownerId, `Clinica L ${stamp}`, `clinica-l-${stamp}`)
    const foreign = await createBusinessWithMainLocation(db, intruderId, `Clinica Y ${stamp}`, `clinica-y-${stamp}`)
    bizIds.push(businessId, foreign.businessId)
    await grantClinicPlan(db, businessId)
    await grantClinicPlan(db, foreign.businessId)
    const profA = await createProfessional(db, businessId, `Dra A ${stamp}`)
    const profB = await createProfessional(db, businessId, `Dr B ${stamp}`)
    await createSecretariado(db, businessId, secId, locationId, `Secretariado ${stamp}`)
    await db.query(`INSERT INTO public.professional_schedules (professional_id, location_id, day_of_week) VALUES ($1, $2, 1)`, [profA, locationId])
    const schemaId = await insertId(
      db,
      `INSERT INTO public.prontuario_schemas (business_id, name, schema_kind, is_active)
       VALUES ($1, 'Saúde ocular', 'clinical_saude_ocular', true) RETURNING id`,
      [businessId],
      'ficha clínica',
    )
    const patient = await insertId(
      db,
      `INSERT INTO public.business_patients (business_id, canonical_name, canonical_phone) VALUES ($1, $2, '5541999990088') RETURNING id`,
      [businessId, `Paciente L ${stamp}`],
      'paciente',
    )
    const secondLocation = await createLocation(db, businessId, `Unidade 2 ${stamp}`, false)
    const bookingA = await createBooking(db, businessId, locationId, profA, patient, `A ${stamp}`)
    const bookingA2 = await createBooking(db, businessId, secondLocation, profA, patient, `A2 ${stamp}`)
    const bookingB = await createBooking(db, businessId, secondLocation, profB, patient, `B ${stamp}`)
    const archB = await createArchive(db, businessId, patient, profB, bookingB, `b-${stamp}`)
    const archLegacy = await createArchive(db, businessId, patient, null, null, `legado-${stamp}`)

    translator = captureTranslatorErrors()
    const professionals = await import('../src/lib/actions/professionals.ts')
    const ficha = await import('../src/lib/actions/clinical-ficha.ts')
    const docs = await import('../src/lib/actions/clinical-documents.ts')
    const timeline = await import('../src/lib/actions/clinical-timeline.ts')
    const archives = await import('../src/lib/actions/external-clinical-archives.ts')
    const editor = await import('../src/lib/actions/clinical-editor-context.ts')
    const settings = await import('../src/lib/actions/clinical-document-settings.ts')
    const prontuario = await import('../src/lib/actions/prontuario.ts')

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

    const mustId = async (label: string, run: () => Promise<{ error?: string; id?: string }>) => {
      const result = await run()
      if (result.error || !result.id) fail(`fixture ${label}: "${result.error ?? 'sem id'}"`)
      return result.id
    }
    const saveFicha = (professionalId: string, bookingId: string) =>
      ficha.saveClinicalFichaRecord({ schemaId, professionalId, bookingId, specialtyContext: 'optometria', payload: {}, renderedHtml: HTML, skipDerivedDocs: true })
    const saveDoc = (professionalId: string, documentType: 'receipt' | 'prescription', bookingId: string | null, renderedHtml = HTML) =>
      docs.saveClinicalDocument({ businessPatientId: patient, professionalId, documentType, bookingId, payload: {}, renderedHtml })

    // Fixtures: B pelo dono (seletor em B), A2 pelo dono (seletor em A), A pelo convidado.
    await asOwnerOf(profB)()
    const fichaB = await mustId('ficha B', () => saveFicha(profB, bookingB))
    const rxB = await mustId('receita B', () => saveDoc(profB, 'prescription', null))
    const receiptB = await mustId('recibo B', () => saveDoc(profB, 'receipt', bookingB, ''))
    await asOwnerOf(profA)()
    const receiptA2 = await mustId('recibo A2', () => saveDoc(profA, 'receipt', bookingA2))
    await asGuest()
    const fichaA = await mustId('ficha A', () => saveFicha(profA, bookingA))
    const rxA = await mustId('receita A', () => saveDoc(profA, 'prescription', null))
    const receiptA = await mustId('recibo A', () => saveDoc(profA, 'receipt', bookingA, ''))
    const ofB = [fichaB, rxB, receiptB, archB, profB]

    /** `forbidden = 'all'`: nada pode aparecer; `required`: precisa aparecer. */
    const check = async (label: string, asActor: () => Promise<void>, run: () => Promise<unknown>, rule: { forbidden?: string[] | 'all'; required?: string[] }) => {
      await asActor()
      const ids = visibleIds(await run(), label)
      if (rule.forbidden === 'all' && ids.length > 0) fail(`${label}: vazou ${ids.length} item(ns)`)
      const leaked = Array.isArray(rule.forbidden) ? rule.forbidden.filter((id) => ids.includes(id)) : []
      if (leaked.length > 0) fail(`${label}: vazou ${leaked.length} item(ns) fora do escopo`)
      const missing = (rule.required ?? []).filter((id) => !ids.includes(id))
      if (missing.length > 0) fail(`${label}: faltou ${missing.length} item(ns) legítimo(s)`)
      console.log(`${label}: ok (${ids.length} visível(is))`)
    }
    const none = { forbidden: 'all' as const }

    // (a) dono de outro negócio com cookie no negócio da vítima.
    await check('(a) intruso lê ficha de A', asIntruder, () => ficha.getClinicalFichaRecord(fichaA), none)
    await check('(a) intruso lê receita de B', asIntruder, () => docs.getClinicalDocument(rxB), none)
    await check('(a) intruso lê timeline do paciente', asIntruder, () => timeline.getPatientClinicalTimeline(patient), none)
    await check('(a) intruso lista fichas/documentos do atendimento A', asIntruder, async () => [
      ...visibleIds(await ficha.listClinicalFichaForBooking(bookingA), 'a'),
      ...visibleIds(await docs.listClinicalDocumentsForBooking(bookingA), 'a'),
      ...visibleIds(await ficha.listClinicalFichaForPatient(patient), 'a'),
      ...visibleIds(await docs.listClinicalDocumentsForPatient(patient), 'a'),
    ].map((id) => ({ id })), none)
    await check('(a) intruso lê ficha de sessão do atendimento A', asIntruder, () => ficha.getClinicalFichaForSession(bookingA, schemaId), none)
    await check('(a) intruso lista/lê arquivo externo', asIntruder, async () => [
      ...visibleIds(await archives.listExternalClinicalArchives(patient), 'a'),
      ...visibleIds(await archives.getExternalClinicalArchive(archLegacy), 'a'),
    ].map((id) => ({ id })), none)
    await check('(a) intruso pede contexto do editor de A', asIntruder, () => editor.getClinicalEditorContext(profA), none)
    await check('(a) intruso consulta receita/fichas permitidas de A', asIntruder, async () => [
      ...visibleIds(await prontuario.canUseClinicalPrescription(profA), 'a'),
      ...visibleIds(await ficha.listAllowedClinicalSchemasForProfessional(profA), 'a'),
      ...visibleIds(await prontuario.getClinicalProntuarioSchema(schemaId), 'a'),
    ].map((id) => ({ id })), none)
    await check('(a) intruso lê configurações clínicas', asIntruder, () => settings.getClinicalDocumentSettings(), { forbidden: [businessId] })

    // (b) convidado vinculado a A tentando o profissional B.
    await check('(b) convidado lê ficha de B', asGuest, () => ficha.getClinicalFichaRecord(fichaB), none)
    await check('(b) convidado lê receita de B', asGuest, () => docs.getClinicalDocument(rxB), none)
    await check('(b) convidado lista o atendimento de B', asGuest, async () => [
      ...visibleIds(await ficha.listClinicalFichaForBooking(bookingB), 'b'),
      ...visibleIds(await docs.listClinicalDocumentsForBooking(bookingB), 'b'),
      ...visibleIds(await ficha.getClinicalFichaForSession(bookingB, schemaId), 'b'),
    ].map((id) => ({ id })), none)
    await check('(b) convidado lê arquivo externo de B', asGuest, () => archives.getExternalClinicalArchive(archB), none)
    await check('(b) convidado pede contexto/receita/fichas de B', asGuest, async () => [
      ...visibleIds(await editor.getClinicalEditorContext(profB), 'b'),
      ...visibleIds(await prontuario.canUseClinicalPrescription(profB), 'b'),
      ...visibleIds(await ficha.listAllowedClinicalSchemasForProfessional(profB), 'b'),
    ].map((id) => ({ id })), none)
    await check('(b)(d) convidado: timeline só com A', asGuest, () => timeline.getPatientClinicalTimeline(patient), { forbidden: ofB, required: [fichaA, rxA, receiptA, receiptA2] })
    await check('(b)(d) convidado: arquivos externos sem B', asGuest, () => archives.listExternalClinicalArchives(patient), { forbidden: ofB, required: [archLegacy] })

    // (c) secretariado: assiste A na unidade principal; nunca receita.
    await check('(c) secretariado lê ficha de B', asSec, () => ficha.getClinicalFichaRecord(fichaB), none)
    await check('(c) secretariado lista fichas do atendimento de B', asSec, () => ficha.listClinicalFichaForBooking(bookingB), none)
    await check('(c) secretariado lê receita de A', asSec, () => docs.getClinicalDocument(rxA), none)
    await check('(c) secretariado lê recibo de A na outra unidade', asSec, () => docs.getClinicalDocument(receiptA2), none)
    await check('(c) secretariado lê recibo de A', asSec, () => docs.getClinicalDocument(receiptA), { required: [receiptA] })
    await check('(c) secretariado lê ficha de A (pré-atendimento)', asSec, () => ficha.getClinicalFichaRecord(fichaA), { required: [fichaA] })
    await check('(c) secretariado: timeline só ficha + recibo de A', asSec, () => timeline.getPatientClinicalTimeline(patient), { forbidden: [...ofB, rxA, receiptA2], required: [fichaA, receiptA] })
    await check('(c) secretariado: documentos do paciente sem receita', asSec, () => docs.listClinicalDocumentsForPatient(patient), { forbidden: [...ofB, rxA, receiptA2], required: [receiptA] })
    // A RLS de business_patients já esconde este paciente do secretariado (lista volta erro seguro).
    await check('(c) secretariado: arquivo externo de B oculto', asSec, async () => [
      ...visibleIds(await archives.listExternalClinicalArchives(patient), 'c'),
      ...visibleIds(await archives.getExternalClinicalArchive(archB), 'c'),
    ].map((id) => ({ id })), { forbidden: [archB] })
    await check('(c) secretariado: receita de A indisponível', asSec, () => prontuario.canUseClinicalPrescription(profA), none)
    await check('(c) secretariado: contexto do editor de A', asSec, () => editor.getClinicalEditorContext(profA), { required: ['<context>'] })

    // (d) leituras legítimas.
    await check('(d) dono (seletor A): timeline de A sem B', asOwnerOf(profA), () => timeline.getPatientClinicalTimeline(patient), { forbidden: ofB, required: [fichaA, rxA, receiptA, receiptA2] })
    await check('(d) dono (seletor B): receita e ficha de B', asOwnerOf(profB), async () => [
      ...visibleIds(await docs.getClinicalDocument(rxB), 'd'),
      ...visibleIds(await ficha.getClinicalFichaRecord(fichaB), 'd'),
      ...visibleIds(await archives.getExternalClinicalArchive(archB), 'd'),
    ].map((id) => ({ id })), { required: [rxB, fichaB, archB] })
    await check('(d) dono lê configurações do próprio negócio', asOwnerOf(profA), () => settings.getClinicalDocumentSettings(), { required: [businessId] })
    await check('(d) convidado: ficha, sessão e documentos do próprio atendimento', asGuest, async () => [
      ...visibleIds(await ficha.getClinicalFichaRecord(fichaA), 'd'),
      ...visibleIds(await ficha.getClinicalFichaForSession(bookingA, schemaId), 'd'),
      ...visibleIds(await docs.listClinicalDocumentsForBooking(bookingA), 'd'),
    ].map((id) => ({ id })), { required: [fichaA, receiptA] })
    await check('(d) convidado: contexto, receita e fichas de A', asGuest, async () => [
      ...visibleIds(await editor.getClinicalEditorContext(profA), 'd'),
      ...visibleIds(await prontuario.canUseClinicalPrescription(profA), 'd'),
      ...visibleIds(await ficha.listAllowedClinicalSchemasForProfessional(profA), 'd'),
    ].map((id) => ({ id })), { required: ['<context>', '<true>', schemaId] })

    // (e) export-pdf: HTTP no dev server se responder; senão o handler direto.
    await checkExportPdf({
      asIntruder, asGuest, asSec,
      asOwnerB: asOwnerOf(profB),
      foreignToGuest: fichaB,
      prescriptionA: rxA,
      receiptA,
      receiptB,
      foreignBusinessId: foreign.businessId,
    })

    const unexpected = translator.errors.filter((line) => !RLS_DENIED.test(line))
    if (unexpected.length > 0) fail(`tradutor: ${unexpected.join(' | ')}`)
    console.log('smoke-clinical-reads-scope ok')
  } catch (error) {
    actionError = error
  } finally {
    translator?.restore()
    // professional_id é ON DELETE RESTRICT: apaga o clínico antes da cascata dos negócios.
    await db.query('DELETE FROM public.external_clinical_archives WHERE business_id = ANY($1::uuid[])', [bizIds]).catch(() => undefined)
    await db.query('DELETE FROM public.clinical_documents WHERE business_id = ANY($1::uuid[])', [bizIds]).catch(() => undefined)
    await db.query('DELETE FROM public.clinical_ficha_records WHERE business_id = ANY($1::uuid[])', [bizIds]).catch(() => undefined)
    await finishRehearsal(db, userIds, bizIds, actionError)
  }
}

runSmoke(main)
