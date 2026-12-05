/**
 * Ações de paciente (business-patient*.ts) com id alheio. Atores: dono A (vítima), dono B (intruso,
 * cookie active_business_id no negócio de A), convidado vinculado ao profissional A e secretariado.
 * P1 é paciente do profissional A; P2 (com ficha manual M2) é do profissional B.
 * Negado = mensagem segura e o banco não muda. Não envia e-mail. Apaga o ensaio no fim.
 *
 * node --experimental-transform-types --import ./scripts/register-local-ts.mjs scripts/smoke-patient-actions-foreign-id.ts
 */
import pg from 'pg'
import { normalizePatientDisplayName } from '../src/lib/patients/normalize-patient-name.ts'
import { normalizePhoneDigits } from '../src/lib/patients/business-patient.ts'
import {
  UNSAFE_ERROR,
  captureTranslatorErrors,
  cell,
  connectLocalDb,
  createBusinessWithMainLocation,
  createOwner,
  createProfessional,
  createSecretariado,
  errorOf,
  fail,
  finishRehearsal,
  insertId,
  openSession,
  runSmoke,
  syntheticCpf,
  type ActionResult,
} from './smoke-owner-helpers.ts'

const NOT_FOUND = 'Paciente não encontrado.'
const SOURCE_NOT_FOUND = 'Paciente de origem não encontrado.'
const TARGET_NOT_FOUND = 'Paciente de destino não encontrado.'
const NO_BUSINESS = 'Negócio não encontrado.'
const RLS_DENIED = /row-level security/i

type Patient = { id: string; name: string; phone: string }

async function createPatient(db: pg.Client, businessId: string, professionalId: string, label: string): Promise<Patient> {
  const name = normalizePatientDisplayName(`Paciente ${label}`)
  const phone = `5541${String(Date.now() + Math.floor(Math.random() * 1000)).slice(-8)}`
  const id = await insertId(
    db,
    `INSERT INTO public.business_patients (business_id, canonical_name, canonical_phone) VALUES ($1, $2, $3) RETURNING id`,
    [businessId, name, phone],
    `paciente ${label}`,
  )
  await db.query(
    `INSERT INTO public.patient_identity_aliases (business_id, business_patient_id, phone_digits, normalized_name, display_name, source)
     VALUES ($1, $2, $3, public.normalize_patient_name_for_key($4), $4, 'booking')`,
    [businessId, id, normalizePhoneDigits(phone), name],
  )
  await db.query(
    `INSERT INTO public.booking_requests (
       business_id, business_patient_id, patient_name, patient_phone, preferred_date, preferred_time,
       professional_id, status, booking_source, service_duration_min
     ) VALUES ($1, $2, $3, $4, current_date + 3, '10:00', $5, 'scheduled', 'dashboard_scheduled', 30)`,
    [businessId, id, name, phone, professionalId],
  )
  return { id, name, phone }
}

/** Estado observável do paciente: cadastro canônico + nomes nos agendamentos e fichas manuais. */
function snapshot(db: pg.Client, patientId: string) {
  return cell<string>(
    db,
    `SELECT concat_ws('|', bp.canonical_name, bp.canonical_phone, bp.cpf_digits, bp.city,
       (SELECT string_agg(patient_name || patient_phone, ',' ORDER BY id) FROM public.booking_requests WHERE business_patient_id = bp.id),
       (SELECT string_agg(patient_name || patient_phone, ',' ORDER BY id) FROM public.manual_patients WHERE business_patient_id = bp.id)) AS v
     FROM public.business_patients bp WHERE bp.id = $1`,
    patientId,
  )
}

async function main() {
  const db = await connectLocalDb()
  const stamp = Date.now().toString(36)
  const guestEmail = `convidado-paciente-${stamp}@klieen.local`
  const userIds: string[] = []
  const bizIds: string[] = []
  let actionError: unknown = null
  let translator: ReturnType<typeof captureTranslatorErrors> | null = null

  try {
    const ownerId = await createOwner(db, `dono-paciente-${stamp}@klieen.local`, 'Dono Paciente')
    userIds.push(ownerId)
    const intruderId = await createOwner(db, `intruso-paciente-${stamp}@klieen.local`, 'Intruso Paciente')
    userIds.push(intruderId)
    const guestId = await createOwner(db, guestEmail, 'Convidado Paciente', false)
    userIds.push(guestId)
    const secId = await createOwner(db, `secretariado-paciente-${stamp}@klieen.local`, 'Secretariado Paciente', false)
    userIds.push(secId)

    const { businessId, locationId } = await createBusinessWithMainLocation(db, ownerId, `Clinica P ${stamp}`, `clinica-p-${stamp}`)
    bizIds.push(businessId)
    const intruderBiz = await createBusinessWithMainLocation(db, intruderId, `Clinica I ${stamp}`, `clinica-i-${stamp}`)
    bizIds.push(intruderBiz.businessId)
    const profA = await createProfessional(db, businessId, `Dra A ${stamp}`)
    const profB = await createProfessional(db, businessId, `Dr B ${stamp}`)
    await createSecretariado(db, businessId, secId, locationId, `Secretariado ${stamp}`)

    const p1 = await createPatient(db, businessId, profA, `um ${stamp}`)
    const p2 = await createPatient(db, businessId, profB, `dois ${stamp}`)
    const m2 = await insertId(
      db,
      `INSERT INTO public.manual_patients (business_id, patient_name, patient_phone, business_patient_id, professional_id)
       VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [businessId, p2.name, p2.phone, p2.id, profB],
      'ficha manual M2',
    )

    translator = captureTranslatorErrors()
    const professionals = await import('../src/lib/actions/professionals.ts')
    const patients = await import('../src/lib/actions/business-patient.ts')
    const profiles = await import('../src/lib/actions/business-patient-profile.ts')
    const merges = await import('../src/lib/actions/business-patient-merge.ts')
    const contactSync = await import('../src/lib/patients/business-patient-contact-sync.ts')

    const asOwner = () => openSession(db, ownerId, businessId)
    const asIntruder = () => openSession(db, intruderId, businessId)
    const asGuest = () => openSession(db, guestId, businessId, { businessAccount: false })
    const asSec = () => openSession(db, secId, businessId, { businessAccount: false })

    await asOwner()
    const invite = await professionals.sendProfessionalInvite(profA, guestEmail)
    if ('error' in invite) fail(`convite: ${invite.error}`)
    if (invite.emailSent !== false) fail('a action tratou o e-mail como enviado')
    await asGuest()
    const accepted = await professionals.respondToInvite(invite.inviteId, true)
    if ('error' in accepted) fail(`aceite: ${accepted.error}`)

    const profile = (patient: Patient, extra: { newName?: string; cpfRaw?: string; city?: string; manualPatientId?: string } = {}) =>
      profiles.updatePatientProfile({
        businessPatientId: patient.id,
        currentPhone: patient.phone,
        currentName: patient.name,
        newName: extra.newName ?? patient.name,
        newPhone: patient.phone,
        cpfRaw: extra.cpfRaw,
        city: extra.city,
        manualPatientId: extra.manualPatientId,
      }) as Promise<ActionResult>
    // Não é mais action: módulo server-only chamado com o businessId de A; a RLS ainda barra.
    const syncContact = (patient: Patient) =>
      contactSync.syncBusinessPatientContact({
        businessId,
        patientId: patient.id,
        newName: `Invasor ${stamp}`,
        newPhone: patient.phone,
        source: 'booking',
      })
    const m2Name = () => cell<string>(db, 'SELECT patient_name AS v FROM public.manual_patients WHERE id = $1', m2)

    const expectDenied = async (
      label: string,
      asActor: () => Promise<void>,
      expected: string,
      run: () => Promise<ActionResult>,
    ) => {
      const before = [await snapshot(db, p1.id), await snapshot(db, p2.id), await m2Name()]
      await asActor()
      const message = errorOf(await run()) ?? fail(`${label}: conseguiu sucesso`)
      if (UNSAFE_ERROR.test(message)) fail(`${label}: erro inseguro "${message}"`)
      if (message !== expected) fail(`${label}: mensagem inesperada "${message}"`)
      const after = [await snapshot(db, p1.id), await snapshot(db, p2.id), await m2Name()]
      if (after.some((value, i) => value !== before[i])) fail(`${label}: banco mudou`)
      console.log(`${label}: negado "${message}"`)
    }
    const expectOk = async (label: string, asActor: () => Promise<void>, run: () => Promise<ActionResult>) => {
      await asActor()
      const err = errorOf(await run())
      if (err) fail(`${label}: falhou "${err}"`)
    }

    const cpf = syntheticCpf(String(Date.now()))
    const hostile = { newName: `Invasor ${stamp}`, cpfRaw: cpf, city: 'Invasora' }

    await expectDenied('(a) intruso edita P1', asIntruder, NOT_FOUND, () => profile(p1, hostile))
    await expectDenied('(a) intruso sync direto em P1', asIntruder, NOT_FOUND, () => syncContact(p1))
    await expectDenied('(a) intruso unifica P2 em P1', asIntruder, SOURCE_NOT_FOUND, () =>
      merges.mergeBusinessPatients({ sourcePatientId: p2.id, targetPatientId: p1.id }))
    await expectDenied('(a) intruso vincula identidade em P1', asIntruder, TARGET_NOT_FOUND, () =>
      merges.linkPatientToCanonical({ targetPatientId: p1.id, sourcePhone: p2.phone, sourceName: p2.name }))

    await expectDenied('(b) convidado edita P2 (fora do escopo)', asGuest, NOT_FOUND, () => profile(p2, hostile))
    await expectDenied('(b) convidado sync direto em P2', asGuest, NOT_FOUND, () => syncContact(p2))
    await expectDenied('(b) convidado edita P1 com ficha manual de P2', asGuest, NOT_FOUND, () =>
      profile(p1, { newName: `Invasor ${stamp}`, manualPatientId: m2 }))
    await expectDenied('(b) convidado unifica P2 em P1', asGuest, SOURCE_NOT_FOUND, () =>
      merges.mergeBusinessPatients({ sourcePatientId: p2.id, targetPatientId: p1.id }))
    await expectDenied('(b) secretariado edita P1', asSec, NO_BUSINESS, () => profile(p1, hostile))
    await expectDenied('(b) secretariado sync direto em P1', asSec, NOT_FOUND, () => syncContact(p1))

    // Agendamento do profissional A com nome+telefone de P2 e sem vínculo: a RPC de identidade
    // aceita o convidado e devolve P2, mas a RLS esconde P2 dele (UPDATE afeta 0 linhas).
    const lureBooking = await insertId(
      db,
      `INSERT INTO public.booking_requests (
         business_id, patient_name, patient_phone, preferred_date, preferred_time,
         professional_id, status, booking_source, service_duration_min
       ) VALUES ($1, $2, $3, current_date + 4, '11:00', $4, 'scheduled', 'dashboard_scheduled', 30) RETURNING id`,
      [businessId, p2.name, p2.phone, profA],
      'agendamento isca de P2',
    )
    await expectDenied('(b) convidado sincroniza CPF de P2 (invisível)', asGuest, NOT_FOUND, () =>
      patients.syncCpfToBusinessPatient(p2.phone, p2.name, cpf) as Promise<ActionResult>)
    const lureLink = await cell<string>(
      db,
      'SELECT business_patient_id AS v FROM public.booking_requests WHERE id = $1',
      lureBooking,
    )
    if (lureLink !== null) fail('(b) convidado sincroniza CPF de P2: agendamento isca foi vinculado')

    const renamed = normalizePatientDisplayName(`Paciente Renomeado ${stamp}`)
    await expectOk('(c) dono edita P1', asOwner, () => profile(p1, { newName: renamed, cpfRaw: cpf, city: 'Curitiba' }))
    const afterOwner = await snapshot(db, p1.id)
    const expectedOwner = `${renamed}|${p1.phone}|${cpf}|Curitiba|${renamed}${p1.phone}`
    if (afterOwner !== expectedOwner) fail('(c) dono edita P1: banco não refletiu nome/CPF/cidade/agendamento')
    console.log('(c) dono edita P1: nome, CPF, cidade e agendamento atualizados')

    const p1Renamed = { ...p1, name: renamed }
    await expectOk('(c) convidado edita P1 (próprio)', asGuest, () => profile(p1Renamed, { city: 'Londrina' }))
    const city = await cell<string>(db, 'SELECT city AS v FROM public.business_patients WHERE id = $1', p1.id)
    if (city !== 'Londrina') fail('(c) convidado edita P1: cidade não mudou')
    console.log('(c) convidado edita P1 (próprio): cidade atualizada')

    await expectOk('(c) dono remove CPF de P1', asOwner, () => profile(p1Renamed, { cpfRaw: '' }))
    const cpfLeft = await cell<string>(db, 'SELECT cpf_digits AS v FROM public.business_patients WHERE id = $1', p1.id)
    if (cpfLeft !== null) fail('(c) dono remove CPF: CPF continua no banco')
    console.log('(c) dono remove CPF de P1: ok')

    await expectOk('(c) dono unifica P2 em P1', asOwner, () =>
      merges.mergeBusinessPatients({ sourcePatientId: p2.id, targetPatientId: p1.id }))
    const p2Left = await cell<number>(db, 'SELECT count(*)::int AS v FROM public.business_patients WHERE id = $1', p2.id)
    if (p2Left !== 0) fail('(c) dono unifica: P2 continua no banco')
    console.log('(c) dono unifica P2 em P1: ok')

    const unexpected = translator.errors.filter((line) => !RLS_DENIED.test(line))
    if (unexpected.length > 0) fail(`tradutor: ${unexpected.join(' | ')}`)
    console.log('smoke-patient-actions-foreign-id ok')
  } catch (error) {
    actionError = error
  } finally {
    translator?.restore()
    await finishRehearsal(db, userIds, bizIds, actionError)
  }
}

runSmoke(main)
