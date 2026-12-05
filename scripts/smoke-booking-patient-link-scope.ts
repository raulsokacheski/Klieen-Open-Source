/**
 * Vínculo agendamento → paciente canônico com escopo da sessão. Atores: dono A (vítima), dono B
 * (intruso, cookie active_business_id no negócio de A) e convidado vinculado ao profissional A.
 * (a) intruso e (b) convidado com agendamento alheio: erro seguro e nada muda; (c) dono vincula;
 * (d) telefone compartilhado: vínculo existente de P1 não é reescrito ao vincular P2.
 * (e) helpers que saíram de 'use server' não são mais exportados como action e seguem funcionando
 * para o servidor. Não envia e-mail. Apaga o ensaio no fim.
 *
 * node --experimental-transform-types --import ./scripts/register-local-ts.mjs scripts/smoke-booking-patient-link-scope.ts
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import pg from 'pg'
import { normalizePatientDisplayName } from '../src/lib/patients/normalize-patient-name.ts'
import {
  UNSAFE_ERROR,
  captureTranslatorErrors,
  cell,
  connectLocalDb,
  createBusinessWithMainLocation,
  createOwner,
  createProfessional,
  fail,
  finishRehearsal,
  insertId,
  openSession,
  runSmoke,
  syntheticCpf,
} from './smoke-owner-helpers.ts'

const DENIED = 'Agendamento não encontrado.'
const RLS_DENIED = /row-level security/i
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')

type Booking = { id: string; name: string; phone: string }

function syntheticPhone(): string {
  return `5541${String(Date.now() + Math.floor(Math.random() * 100000)).slice(-8)}`
}

async function createBooking(db: pg.Client, businessId: string, professionalId: string, label: string, phone: string): Promise<Booking> {
  const name = normalizePatientDisplayName(`Paciente ${label}`)
  const id = await insertId(
    db,
    `INSERT INTO public.booking_requests (
       business_id, patient_name, patient_phone, preferred_date, preferred_time,
       professional_id, status, booking_source, service_duration_min
     ) VALUES ($1, $2, $3, current_date + 3, '10:00', $4, 'scheduled', 'dashboard_scheduled', 30) RETURNING id`,
    [businessId, name, phone, professionalId],
    `agendamento ${label}`,
  )
  return { id, name, phone }
}

const linkOf = (db: pg.Client, bookingId: string) =>
  cell<string>(db, 'SELECT business_patient_id::text AS v FROM public.booking_requests WHERE id = $1', bookingId)

/** Estado observável: vínculos dos agendamentos + pacientes/aliases do negócio. */
async function snapshot(db: pg.Client, businessId: string, bookingIds: string[]): Promise<string> {
  const links = await Promise.all(bookingIds.map((id) => linkOf(db, id)))
  const counts = await cell<string>(
    db,
    `SELECT concat_ws('|',
       (SELECT count(*) FROM public.business_patients WHERE business_id = $1),
       (SELECT count(*) FROM public.patient_identity_aliases WHERE business_id = $1)) AS v`,
    businessId,
  )
  return `${links.join(',')}#${counts}`
}

/** (e) O helper não é mais action: módulo 'use server' sem o export; módulo novo server-only. */
async function assertMovedOutOfActions() {
  const moved: Array<[string, string[], string]> = [
    ['../src/lib/actions/consultation-recalls.ts', ['completeActiveRecallsForPatient'], 'src/lib/booking/complete-active-recalls.ts'],
    ['../src/lib/actions/professionals.ts', ['clearUserProfessionalLinks'], 'src/lib/account/clear-user-professional-links.ts'],
    ['../src/lib/actions/prontuario-audit.ts', ['recordRevision', 'recordModuleDataChange'], 'src/lib/prontuario/revision-log.ts'],
    ['../src/lib/actions/local-patient.ts', ['ensureLocalBusinessPatient'], 'src/lib/patients/local-business-patient.ts'],
    ['../src/lib/actions/booking-request.ts', ['ensureBookingBusinessPatientLinkedForBusiness'], 'src/lib/patients/booking-patient-link.ts'],
  ]
  for (const [actionPath, names, serverOnlyPath] of moved) {
    const mod = (await import(actionPath)) as Record<string, unknown>
    const leaked = names.filter((name) => name in mod)
    if (leaked.length > 0) fail(`(e) ${actionPath} ainda exporta ${leaked.join(', ')}`)
    const source = fs.readFileSync(path.join(ROOT, serverOnlyPath), 'utf8')
    if (!source.startsWith("import 'server-only'") || /^['"]use server['"]/m.test(source)) {
      fail(`(e) ${serverOnlyPath} não é server-only`)
    }
  }
  if (fs.existsSync(path.join(ROOT, 'src/lib/actions/clinical-session-documents.ts'))) {
    fail('(e) clinical-session-documents ainda é action')
  }
  const session = fs.readFileSync(path.join(ROOT, 'src/lib/clinical-documents/session-clinical-records.ts'), 'utf8')
  if (!session.startsWith("import 'server-only'")) fail('(e) session-clinical-records não é server-only')
  console.log('(e) helpers fora de use server: ok')
}

async function main() {
  const db = await connectLocalDb()
  const stamp = Date.now().toString(36)
  const guestEmail = `convidado-vinculo-${stamp}@klieen.local`
  const userIds: string[] = []
  const bizIds: string[] = []
  let actionError: unknown = null
  let translator: ReturnType<typeof captureTranslatorErrors> | null = null

  try {
    const ownerId = await createOwner(db, `dono-vinculo-${stamp}@klieen.local`, 'Dono Vinculo')
    userIds.push(ownerId)
    const intruderId = await createOwner(db, `intruso-vinculo-${stamp}@klieen.local`, 'Intruso Vinculo')
    userIds.push(intruderId)
    const guestId = await createOwner(db, guestEmail, 'Convidado Vinculo', false)
    userIds.push(guestId)

    const { businessId } = await createBusinessWithMainLocation(db, ownerId, `Clinica V ${stamp}`, `clinica-v-${stamp}`)
    bizIds.push(businessId)
    const intruderBiz = await createBusinessWithMainLocation(db, intruderId, `Clinica W ${stamp}`, `clinica-w-${stamp}`)
    bizIds.push(intruderBiz.businessId)
    const profA = await createProfessional(db, businessId, `Dra A ${stamp}`)
    const profB = await createProfessional(db, businessId, `Dr B ${stamp}`)

    const bookingA = await createBooking(db, businessId, profA, `alfa ${stamp}`, syntheticPhone())
    const familyPhone = syntheticPhone()
    const bookingB = await createBooking(db, businessId, profB, `beta ${stamp}`, familyPhone)
    const bookingIds = [bookingA.id, bookingB.id]

    translator = captureTranslatorErrors()
    const professionals = await import('../src/lib/actions/professionals.ts')
    const bookings = await import('../src/lib/actions/booking-request.ts')
    const patients = await import('../src/lib/actions/business-patient.ts')
    const recalls = await import('../src/lib/booking/complete-active-recalls.ts')

    const asOwnerOf = (professionalId: string) => () =>
      openSession(db, ownerId, businessId, { extraCookies: { selected_professional_id: professionalId } })
    const asIntruder = () => openSession(db, intruderId, businessId)
    const asGuest = () => openSession(db, guestId, businessId, { businessAccount: false })

    await asOwnerOf(profA)()
    const invite = await professionals.sendProfessionalInvite(profA, guestEmail)
    if ('error' in invite) fail(`convite: ${invite.error}`)
    if (invite.emailSent !== false) fail('a action tratou o e-mail como enviado')
    await asGuest()
    const accepted = await professionals.respondToInvite(invite.inviteId, true)
    if ('error' in accepted) fail(`aceite: ${accepted.error}`)

    const expectDenied = async (label: string, asActor: () => Promise<void>, bookingId: string) => {
      const before = await snapshot(db, businessId, bookingIds)
      await asActor()
      const result = await bookings.ensureBookingBusinessPatientLinked(bookingId)
      const message = 'error' in result ? result.error : fail(`${label}: conseguiu vincular`)
      if (UNSAFE_ERROR.test(message)) fail(`${label}: erro inseguro "${message}"`)
      if (message !== DENIED) fail(`${label}: mensagem inesperada "${message}"`)
      if ((await snapshot(db, businessId, bookingIds)) !== before) fail(`${label}: banco mudou`)
      console.log(`${label}: negado "${message}"`)
    }
    const expectLinked = async (label: string, asActor: () => Promise<void>, booking: Booking) => {
      await asActor()
      const result = await bookings.ensureBookingBusinessPatientLinked(booking.id)
      if ('error' in result) fail(`${label}: falhou "${result.error}"`)
      const stored = await linkOf(db, booking.id)
      if (stored !== result.businessPatientId) fail(`${label}: vínculo não gravado`)
      const name = await cell<string>(db, 'SELECT canonical_name AS v FROM public.business_patients WHERE id = $1', stored)
      if (name !== booking.name) fail(`${label}: paciente com nome "${name}"`)
      const again = await bookings.ensureBookingBusinessPatientLinked(booking.id)
      if ('error' in again || again.businessPatientId !== stored) fail(`${label}: segunda chamada não é idempotente`)
      console.log(`${label}: vinculado`)
      return stored
    }

    await expectDenied('(a) intruso vincula agendamento de A', asIntruder, bookingA.id)
    await expectDenied('(a) intruso vincula agendamento de B', asIntruder, bookingB.id)
    await expectDenied('(b) convidado vincula agendamento do profissional B', asGuest, bookingB.id)
    await expectDenied('(b) dono com seletor em A vincula agendamento de B', asOwnerOf(profA), bookingB.id)

    await expectLinked('(c) convidado vincula agendamento próprio', asGuest, bookingA)
    const p1 = await expectLinked('(c) dono vincula agendamento de B', asOwnerOf(profB), bookingB)

    const sibling = await createBooking(db, businessId, profB, `gama ${stamp}`, familyPhone)
    await asOwnerOf(profB)()
    const synced = await patients.syncCpfToBusinessPatient(familyPhone, sibling.name, syntheticCpf(String(Date.now())))
    if (!('success' in synced)) fail(`(d) cadastro de P2 falhou: ${JSON.stringify(synced)}`)
    const p2 = await linkOf(db, sibling.id)
    if (!p2 || p2 === p1) fail('(d) agendamento de P2 não foi vinculado a P2')
    if ((await linkOf(db, bookingB.id)) !== p1) fail('(d) vínculo de P1 foi reescrito por P2')
    console.log('(d) telefone compartilhado: P1 mantido, P2 vinculado ao próprio agendamento')

    await assertMovedOutOfActions()
    await db.query(
      `INSERT INTO public.consultation_recalls (
         business_id, professional_id, source_booking_request_id, patient_name, patient_phone,
         interval_months, consultation_at, due_date, status
       ) VALUES ($1, $2, $3, $4, $5, 6, now(), current_date + 180, 'scheduled')`,
      [businessId, profA, bookingA.id, bookingA.name, bookingA.phone],
    )
    await recalls.completeActiveRecallsForPatient({ businessId, patientPhone: bookingA.phone, professionalId: profA })
    const recallStatus = await cell<string>(
      db,
      'SELECT status AS v FROM public.consultation_recalls WHERE source_booking_request_id = $1',
      bookingA.id,
    )
    if (recallStatus !== 'completed') fail(`(e) retorno não encerrado pelo servidor: ${recallStatus}`)
    console.log('(e) completeActiveRecallsForPatient pelo servidor: ok')

    const unexpected = translator.errors.filter((line) => !RLS_DENIED.test(line))
    if (unexpected.length > 0) fail(`tradutor: ${unexpected.join(' | ')}`)
    console.log('smoke-booking-patient-link-scope ok')
  } catch (error) {
    actionError = error
  } finally {
    translator?.restore()
    await finishRehearsal(db, userIds, bizIds, actionError)
  }
}

runSmoke(main)
