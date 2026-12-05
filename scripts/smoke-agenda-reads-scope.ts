/**
 * Leituras/listagens de agenda e pedidos com escopo da sessão (businessId não vem do
 * cliente). Atores: dono V (profissionais A e B), dono W (intruso com cookie no negócio
 * de V), convidado vinculado a A e secretariado da unidade principal (assiste A).
 * (a) intruso → listas vazias; (b) convidado pedindo agenda de B → vazio; (c) secretariado
 * → só assistidos; (d) dono e convidado legítimos → veem. Não envia e-mail. Apaga o ensaio.
 *
 * node --experimental-transform-types --import ./scripts/register-local-ts.mjs scripts/smoke-agenda-reads-scope.ts
 */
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

async function createBooking(
  db: pg.Client,
  businessId: string,
  locationId: string,
  professionalId: string,
  label: string,
  status: 'scheduled' | 'pending' = 'scheduled',
) {
  const phone = `5541${String(Date.now() + Math.floor(Math.random() * 100000)).slice(-8)}`
  return insertId(
    db,
    `INSERT INTO public.booking_requests (
       business_id, location_id, patient_name, patient_phone, preferred_date, preferred_time,
       professional_id, status, booking_source, service_duration_min
     ) VALUES ($1, $2, $3, $4, $5::date, '10:00', $6, $7, 'dashboard_scheduled', 30)
     RETURNING id`,
    [businessId, locationId, `Paciente ${label}`, phone, todaySaoPaulo(), professionalId, status],
    `agendamento ${label}`,
  )
}

function idsOf(rows: Array<{ id?: string; professional_id?: string | null }>): string[] {
  return rows.map((r) => r.id).filter((id): id is string => Boolean(id))
}

async function main() {
  const db = await connectLocalDb()
  const stamp = Date.now().toString(36)
  const guestEmail = `convidado-agenda-r-${stamp}@klieen.local`
  const userIds: string[] = []
  const bizIds: string[] = []
  let actionError: unknown = null
  let translator: ReturnType<typeof captureTranslatorErrors> | null = null

  try {
    const ownerId = await createOwner(db, `dono-agenda-r-${stamp}@klieen.local`, 'Dono Agenda R')
    const intruderId = await createOwner(db, `intruso-agenda-r-${stamp}@klieen.local`, 'Intruso Agenda R')
    const guestId = await createOwner(db, guestEmail, 'Convidado Agenda R', false)
    const secId = await createOwner(db, `sec-agenda-r-${stamp}@klieen.local`, 'Sec Agenda R', false)
    userIds.push(ownerId, intruderId, guestId, secId)

    const { businessId, locationId } = await createBusinessWithMainLocation(
      db,
      ownerId,
      `Clinica AR ${stamp}`,
      `clinica-ar-${stamp}`,
    )
    const foreign = await createBusinessWithMainLocation(
      db,
      intruderId,
      `Clinica Z ${stamp}`,
      `clinica-z-${stamp}`,
    )
    bizIds.push(businessId, foreign.businessId)

    const profA = await createProfessional(db, businessId, `Dra A ${stamp}`)
    const profB = await createProfessional(db, businessId, `Dr B ${stamp}`)
    await createSecretariado(db, businessId, secId, locationId, `Secretariado ${stamp}`)
    await db.query(
      `INSERT INTO public.professional_schedules (professional_id, location_id, day_of_week) VALUES ($1, $2, 1)`,
      [profA, locationId],
    )
    const secondLocation = await createLocation(db, businessId, `Unidade 2 ${stamp}`, false)

    const bookingA = await createBooking(db, businessId, locationId, profA, `A ${stamp}`)
    const bookingB = await createBooking(db, businessId, secondLocation, profB, `B ${stamp}`)
    const pendingA = await createBooking(db, businessId, locationId, profA, `Pend A ${stamp}`, 'pending')

    translator = captureTranslatorErrors()
    const professionals = await import('../src/lib/actions/professionals.ts')
    const booking = await import('../src/lib/actions/booking-request.ts')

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

    const dateFrom = todaySaoPaulo()
    const dateTo = todaySaoPaulo()

    const listRange = (extra?: { professionalId?: string; businessId?: string }) =>
      booking.getBookingRequestsInDateRange({
        businessId: extra?.businessId,
        professionalId: extra?.professionalId,
        dateFrom,
        dateTo,
        statuses: ['scheduled', 'pending', 'contacted', 'done', 'late'],
      })

    const checkEmpty = async (
      label: string,
      asActor: () => Promise<void>,
      run: () => Promise<unknown>,
    ) => {
      await asActor()
      const result = await run()
      if (typeof result === 'string' && UNSAFE_ERROR.test(result)) fail(`${label}: erro inseguro`)
      if (Array.isArray(result) && result.length > 0) fail(`${label}: vazou ${result.length} item(ns)`)
      if (result && typeof result === 'object' && !Array.isArray(result)) {
        const r = result as Record<string, unknown>
        if (typeof r.error === 'string' && UNSAFE_ERROR.test(r.error)) fail(`${label}: erro inseguro`)
        if (typeof r.total === 'number' && r.total > 0) fail(`${label}: contagem vazou (${r.total})`)
        if (r.patientPhone || r.patientName) fail(`${label}: identidade vazou`)
      }
      if (typeof result === 'number' && result > 0) fail(`${label}: contagem vazou (${result})`)
      console.log(`${label}: ok (vazio)`)
    }

    const checkHas = async (
      label: string,
      asActor: () => Promise<void>,
      run: () => Promise<Array<{ id?: string }>>,
      requiredIds: string[],
      forbiddenIds: string[] = [],
    ) => {
      await asActor()
      const rows = await run()
      const ids = idsOf(rows)
      const missing = requiredIds.filter((id) => !ids.includes(id))
      if (missing.length > 0) fail(`${label}: faltou ${missing.join(',')}`)
      const leaked = forbiddenIds.filter((id) => ids.includes(id))
      if (leaked.length > 0) fail(`${label}: vazou ${leaked.join(',')}`)
      console.log(`${label}: ok (${ids.length} visível(is))`)
    }

    // (a) dono de outro negócio com cookie no negócio da vítima.
    await checkEmpty('(a) intruso dateRange com businessId da vítima', asIntruder, () =>
      listRange({ businessId, professionalId: profA }),
    )
    await checkEmpty('(a) intruso upcoming counts', asIntruder, () =>
      booking.getUpcomingScheduledCounts({ businessId, professionalId: profA }),
    )
    await checkEmpty('(a) intruso pending count', asIntruder, () =>
      booking.getPendingBookingRequestsCount({ businessId, professionalId: profA }),
    )
    await checkEmpty('(a) intruso today', asIntruder, () =>
      booking.getTodayBookings({ businessId, professionalId: profA }),
    )
    await checkEmpty('(a) intruso check-in page', asIntruder, () =>
      booking.getCheckInPageBookings({ businessId, professionalId: profA }),
    )
    await checkEmpty('(a) intruso getBookingRequests', asIntruder, () =>
      booking.getBookingRequests({ businessId, professionalId: profA }),
    )
    await checkEmpty('(a) intruso allBookingsForPatient', asIntruder, () =>
      booking.getAllBookingsForPatient({ businessId, professionalId: profA, patientPhone: '5541999990000', patientName: 'X' }),
    )
    await checkEmpty('(a) intruso findBookingIdentity', asIntruder, () =>
      booking.findBookingIdentityByPhoneKey({ businessId, phoneDigits: '5541999990000' }),
    )

    // (b) vinculado A pedindo agenda do profissional B.
    await checkEmpty('(b) convidado dateRange pedindo B', asGuest, () =>
      listRange({ businessId, professionalId: profB }),
    )
    await checkEmpty('(b) convidado upcoming de B', asGuest, () =>
      booking.getUpcomingScheduledCounts({ businessId, professionalId: profB }),
    )
    await checkHas('(b) convidado dateRange sem filtro (só A)', asGuest, () => listRange(), [bookingA, pendingA], [bookingB])

    // (c) secretariado → só assistidos (A).
    await checkHas(
      '(c) secretariado dateRange',
      asSec,
      () => listRange(),
      [bookingA, pendingA],
      [bookingB],
    )
    await checkEmpty('(c) secretariado pedindo B', asSec, () => listRange({ professionalId: profB }))
    await asSec()
    const secCounts = await booking.getUpcomingScheduledCounts({ professionalId: profB })
    if (secCounts.total > 0) fail('(c) secretariado upcoming B vazou')
    console.log('(c) secretariado upcoming B: ok (vazio)')

    // (d) dono e vinculado legítimos.
    await checkHas(
      '(d) dono team dateRange (sem filtro de prof)',
      asOwnerTeam,
      () => listRange(),
      [bookingA, bookingB, pendingA],
    )
    await checkHas(
      '(d) dono seletor A',
      asOwnerOf(profA),
      () => listRange({ professionalId: profA }),
      [bookingA, pendingA],
      [bookingB],
    )
    await checkHas('(d) convidado vê A', asGuest, () => listRange({ professionalId: profA }), [bookingA, pendingA], [bookingB])
    await asGuest()
    const guestPending = await booking.getPendingBookingRequestsCount({ professionalId: profA })
    if (guestPending < 1) fail('(d) convidado pending count zerou')
    console.log(`(d) convidado pending count: ok (${guestPending})`)

    console.log('smoke-agenda-reads-scope ok')
  } catch (error) {
    actionError = error
  } finally {
    translator?.restore()
    await finishRehearsal(db, userIds, bizIds, actionError)
  }
}

runSmoke(main)
