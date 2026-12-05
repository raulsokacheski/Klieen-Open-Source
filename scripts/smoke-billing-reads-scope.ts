/**
 * Leituras de billing com escopo da sessão (businessId não vem do cliente).
 * (a) dono de outro negócio → zeros; (b) vinculado só vê o dele / secretariado (recepção
 * sem p_financeiro) só assistidos se chamar a action; (c) dono legítimo → dados.
 * verifyPatientAccess saiu do 'use server' e fica em módulo server-only.
 * Não envia e-mail. Apaga o ensaio.
 *
 * node --experimental-transform-types --import ./scripts/register-local-ts.mjs scripts/smoke-billing-reads-scope.ts
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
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

function todaySaoPaulo(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date())
}

function currentMonthYm(): string {
  const d = todaySaoPaulo()
  return d.slice(0, 7)
}

async function createDoneBooking(
  db: pg.Client,
  businessId: string,
  locationId: string,
  professionalId: string,
  label: string,
  amountCents: number,
) {
  const phone = `5541${String(Date.now() + Math.floor(Math.random() * 100000)).slice(-8)}`
  const day = todaySaoPaulo()
  return insertId(
    db,
    `INSERT INTO public.booking_requests (
       business_id, location_id, patient_name, patient_phone, preferred_date, preferred_time,
       professional_id, status, booking_source, service_duration_min,
       session_ended_at, billing_was_charged, billing_amount_cents, billing_payment_method
     ) VALUES (
       $1, $2, $3, $4, $5::date, '10:00', $6, 'done', 'dashboard_scheduled', 30,
       now(), true, $7, 'pix'
     )
     RETURNING id`,
    [businessId, locationId, `Paciente ${label}`, phone, day, professionalId, amountCents],
    `done ${label}`,
  )
}

function assertZeroSummary(label: string, s: {
  doneCount: number
  totalChargedCents: number
  chargedCount: number
  billingPendingCount: number
}) {
  if (UNSAFE_ERROR.test(JSON.stringify(s))) fail(`${label}: erro inseguro`)
  if (s.doneCount !== 0 || s.totalChargedCents !== 0 || s.chargedCount !== 0) {
    fail(`${label}: vazou done=${s.doneCount} cents=${s.totalChargedCents}`)
  }
  console.log(`${label}: ok (zeros)`)
}

function assertEmptyBreakdowns(label: string, b: {
  byLocation: unknown[]
  byProfessional: unknown[]
}) {
  if (b.byLocation.length > 0 || b.byProfessional.length > 0) {
    fail(`${label}: breakdown vazou (${b.byLocation.length}/${b.byProfessional.length})`)
  }
  console.log(`${label}: ok (vazio)`)
}

async function main() {
  const db = await connectLocalDb()
  const stamp = Date.now().toString(36)
  const guestEmail = `convidado-bill-r-${stamp}@klieen.local`
  const userIds: string[] = []
  const bizIds: string[] = []
  let actionError: unknown = null
  let translator: ReturnType<typeof captureTranslatorErrors> | null = null

  try {
    const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
    const patientRecordsSrc = fs.readFileSync(
      path.join(root, 'src/lib/actions/patient-records.ts'),
      'utf8',
    )
    if (/export async function verifyPatientAccess/.test(patientRecordsSrc)) {
      fail('verifyPatientAccess ainda exportado de patient-records (use server)')
    }
    const verifySrc = fs.readFileSync(
      path.join(root, 'src/lib/patients/verify-patient-access.ts'),
      'utf8',
    )
    if (!verifySrc.startsWith("import 'server-only'")) {
      fail('verify-patient-access.ts deve começar com import server-only')
    }
    console.log('verifyPatientAccess: server-only ok (fora de use server)')

    const ownerId = await createOwner(db, `dono-bill-r-${stamp}@klieen.local`, 'Dono Bill R')
    const intruderId = await createOwner(db, `intruso-bill-r-${stamp}@klieen.local`, 'Intruso Bill R')
    const guestId = await createOwner(db, guestEmail, 'Convidado Bill R', false)
    const secId = await createOwner(db, `sec-bill-r-${stamp}@klieen.local`, 'Sec Bill R', false)
    userIds.push(ownerId, intruderId, guestId, secId)

    const { businessId, locationId } = await createBusinessWithMainLocation(
      db,
      ownerId,
      `Clinica BR ${stamp}`,
      `clinica-br-${stamp}`,
    )
    const foreign = await createBusinessWithMainLocation(
      db,
      intruderId,
      `Clinica ZB ${stamp}`,
      `clinica-zb-${stamp}`,
    )
    bizIds.push(businessId, foreign.businessId)

    const profA = await createProfessional(db, businessId, `Dra A Bill ${stamp}`)
    const profB = await createProfessional(db, businessId, `Dr B Bill ${stamp}`)
    await createSecretariado(db, businessId, secId, locationId, `Secretariado Bill ${stamp}`)
    await db.query(
      `INSERT INTO public.professional_schedules (professional_id, location_id, day_of_week) VALUES ($1, $2, 1)`,
      [profA, locationId],
    )
    const secondLocation = await createLocation(db, businessId, `Unidade 2 Bill ${stamp}`, false)

    const monthYm = currentMonthYm()
    const bookingA = await createDoneBooking(db, businessId, locationId, profA, `A ${stamp}`, 15000)
    const bookingB = await createDoneBooking(db, businessId, secondLocation, profB, `B ${stamp}`, 22000)
    void bookingA
    void bookingB

    const patientAPhone = (
      await db.query<{ patient_phone: string }>(
        `SELECT patient_phone FROM public.booking_requests WHERE professional_id = $1 AND status = 'done' ORDER BY created_at DESC LIMIT 1`,
        [profA],
      )
    ).rows[0]?.patient_phone
    const patientAName = (
      await db.query<{ patient_name: string }>(
        `SELECT patient_name FROM public.booking_requests WHERE professional_id = $1 AND status = 'done' ORDER BY created_at DESC LIMIT 1`,
        [profA],
      )
    ).rows[0]?.patient_name
    if (!patientAPhone || !patientAName) fail('paciente A ausente')

    translator = captureTranslatorErrors()
    const professionals = await import('../src/lib/actions/professionals.ts')
    const billing = await import('../src/lib/actions/billing-analytics.ts')
    const patientRecords = await import('../src/lib/actions/patient-records.ts')
    const verifyMod = await import('../src/lib/patients/verify-patient-access.ts')

    const asOwnerOf = (professionalId: string) => () =>
      openSession(db, ownerId, businessId, { extraCookies: { selected_professional_id: professionalId } })
    const asOwnerTeam = () => openSession(db, ownerId, businessId)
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

    // (a) intruso com cookie no negócio da vítima — businessId passado é ignorado.
    await asIntruder()
    const intruderSummary = await billing.getBillingMonthSummary({
      businessId,
      professionalId: profA,
      monthYm,
    })
    assertZeroSummary('(a) intruso summary com businessId da vítima', intruderSummary)
    const intruderBd = await billing.getBillingMonthBreakdowns({ businessId, monthYm })
    assertEmptyBreakdowns('(a) intruso breakdowns', intruderBd)
    const intruderKpis = await billing.getHomeBillingKpis({ businessId, professionalId: profA })
    if (intruderKpis.doneCount !== 0 || intruderKpis.billedRevenueCents !== 0) {
      fail('(a) intruso KPIs vazou')
    }
    console.log('(a) intruso KPIs: ok (zeros)')

    await asIntruder()
    const intruderRecords = await patientRecords.getPatientRecords(patientAPhone, patientAName)
    if (intruderRecords.notes.length > 0 || intruderRecords.files.length > 0) {
      fail('(a) intruso getPatientRecords vazou')
    }
    console.log('(a) getPatientRecords intruso: ok (vazio)')
    // verifyPatientAccess não deriva sessão — só consulta; por isso deixou de ser action pública.
    // Sob cliente local elevado a query pode achar a linha; o contrato seguro é não ser chamável pelo browser.

    // (b) vinculado: só A; pedindo B → zeros. Secretariado (recepção default): só assistidos (A).
    await asGuest()
    const guestOfB = await billing.getBillingMonthSummary({
      businessId,
      professionalId: profB,
      monthYm,
    })
    assertZeroSummary('(b) convidado pedindo billing de B', guestOfB)

    await asGuest()
    const guestOfA = await billing.getBillingMonthSummary({ professionalId: profA, monthYm })
    if (guestOfA.doneCount < 1 || guestOfA.totalChargedCents < 15000) {
      fail(`(b) convidado A: done=${guestOfA.doneCount} cents=${guestOfA.totalChargedCents}`)
    }
    console.log(`(b) convidado A: ok (done=${guestOfA.doneCount} cents=${guestOfA.totalChargedCents})`)

    await asGuest()
    const guestOkAccess = await verifyMod.verifyPatientAccess(
      businessId,
      profA,
      patientAPhone,
      patientAName,
    )
    if (!guestOkAccess) fail('(b) verifyPatientAccess do convidado A falhou')
    const guestBadAccess = await verifyMod.verifyPatientAccess(
      businessId,
      profB,
      patientAPhone,
      patientAName,
    )
    if (guestBadAccess) fail('(b) verifyPatientAccess com prof B vazou')
    console.log('(b) verifyPatientAccess convidado: ok')

    // Secretariado padrão (sem template admin) — action ainda escopa assistidos (A), não a equipe toda.
    // UI p_financeiro é negada no template recepção; aqui testamos o escopo da action.
    await asSec()
    const secSummary = await billing.getBillingMonthSummary({ monthYm })
    if (secSummary.doneCount < 1) fail('(b) secretariado sem dados de A')
    if (secSummary.totalChargedCents >= 15000 + 22000) {
      fail('(b) secretariado viu receita da equipe toda')
    }
    if (secSummary.totalChargedCents !== 15000) {
      fail(`(b) secretariado cents inesperado: ${secSummary.totalChargedCents}`)
    }
    console.log(
      `(b) secretariado action: ok (só assistido A, cents=${secSummary.totalChargedCents}; UI p_financeiro=recepção off)`,
    )

    await asSec()
    const secAskB = await billing.getBillingMonthSummary({ professionalId: profB, monthYm })
    assertZeroSummary('(b) secretariado pedindo B', secAskB)

    // (c) dono legítimo → vê A+B.
    await asOwnerTeam()
    const ownerSummary = await billing.getBillingMonthSummary({ monthYm })
    if (ownerSummary.doneCount < 2) fail(`(c) dono done=${ownerSummary.doneCount}`)
    if (ownerSummary.totalChargedCents < 37000) {
      fail(`(c) dono cents=${ownerSummary.totalChargedCents}`)
    }
    console.log(`(c) dono summary: ok (done=${ownerSummary.doneCount} cents=${ownerSummary.totalChargedCents})`)

    await asOwnerTeam()
    const ownerBd = await billing.getBillingMonthBreakdowns({ monthYm })
    if (ownerBd.byProfessional.length < 2) fail('(c) dono breakdown sem 2 profissionais')
    console.log(`(c) dono breakdowns: ok (profs=${ownerBd.byProfessional.length})`)

    await asOwnerOf(profA)()
    const ownerKpis = await billing.getHomeBillingKpis({ professionalId: profA })
    if (ownerKpis.doneCount < 1 || ownerKpis.billedRevenueCents < 15000) {
      fail(`(c) dono KPIs A: done=${ownerKpis.doneCount} cents=${ownerKpis.billedRevenueCents}`)
    }
    console.log(`(c) dono KPIs A: ok (done=${ownerKpis.doneCount})`)

    console.log('smoke-billing-reads-scope ok')
  } catch (error) {
    actionError = error
  } finally {
    translator?.restore()
    await finishRehearsal(db, userIds, bizIds, actionError)
  }
}

runSmoke(main)
