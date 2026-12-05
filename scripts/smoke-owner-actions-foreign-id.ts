/**
 * Lado do dono: actions que alteram/excluem por id vindo do cliente.
 * Um intruso (dono de outro negócio, com cookie apontando para o negócio alheio) tenta cada
 * action com ids da vítima e deve receber erro seguro sem alterar dados; o dono segue com sucesso.
 * Não envia e-mail/WhatsApp nem geocodifica (coordenadas manuais). Apaga os usuários de ensaio no fim.
 * Ações de unidade (principal / ativa / excluir): scripts/smoke-location-actions-foreign-id.ts.
 *
 * node --experimental-transform-types --import ./scripts/register-local-ts.mjs scripts/smoke-owner-actions-foreign-id.ts
 */
import pg from 'pg'
import {
  captureTranslatorErrors,
  cell,
  connectLocalDb,
  createBusinessWithMainLocation,
  createOwner,
  errorOf,
  fail,
  finishRehearsal,
  form,
  insertId,
  makeGuardCase,
  openSession,
  runSmoke,
} from './smoke-owner-helpers.ts'

async function createProfessional(db: pg.Client, businessId: string, name: string, type: 'regular' | 'temp') {
  return insertId(
    db,
    type === 'temp'
      ? `INSERT INTO public.business_professionals (business_id, name, profession, practice_areas, is_active, professional_type)
         VALUES ($1, $2, 'Secretaria', $3, true, 'temp') RETURNING id`
      : `INSERT INTO public.business_professionals (business_id, name, profession, practice_areas, is_active)
         VALUES ($1, $2, 'Optometrista', $3, true) RETURNING id`,
    [businessId, name, ['optometria']],
    'profissional',
  )
}

async function createRecall(db: pg.Client, businessId: string, professionalId: string, patient: string, time: string) {
  const bookingId = await insertId(
    db,
    `INSERT INTO public.booking_requests (
       business_id, patient_name, patient_phone, preferred_date, preferred_time,
       professional_id, professional_name, status
     ) VALUES ($1, $2, '5541999990077', (now() AT TIME ZONE 'America/Sao_Paulo')::date, $3, $4, 'Dra Retorno', 'scheduled')
     RETURNING id`,
    [businessId, patient, time, professionalId],
    'agendamento',
  )
  return insertId(
    db,
    `INSERT INTO public.consultation_recalls (
       business_id, professional_id, source_booking_request_id, patient_name, patient_phone,
       interval_months, consultation_at, due_date, status
     ) VALUES ($1, $2, $3, $4, '5541999990077', 6, now(), current_date + 180, 'scheduled')
     RETURNING id`,
    [businessId, professionalId, bookingId, patient],
    'retorno',
  )
}

function locationForm(id: string, name: string) {
  return form({
    id, name, is_main: 'true', street: 'Rua B', number: '20', city: 'Curitiba', state: 'PR',
    coords_manual: 'true', manual_lat: '-25.43', manual_lng: '-49.27',
  })
}

async function main() {
  const db = await connectLocalDb()
  const stamp = Date.now().toString(36)
  const userIds: string[] = []
  const bizIds: string[] = []
  let actionError: unknown = null
  let translator: ReturnType<typeof captureTranslatorErrors> | null = null

  try {
    const ownerId = await createOwner(db, `dono-idalheio-${stamp}@klieen.local`, 'Dono Id Alheio')
    userIds.push(ownerId)
    const intruderId = await createOwner(db, `intruso-idalheio-${stamp}@klieen.local`, 'Intruso Id Alheio')
    userIds.push(intruderId)

    const victim = await createBusinessWithMainLocation(db, ownerId, `Vitima ${stamp}`, `vitima-${stamp}`)
    bizIds.push(victim.businessId)
    const intruder = await createBusinessWithMainLocation(db, intruderId, `Intrusa ${stamp}`, `intrusa-${stamp}`)
    bizIds.push(intruder.businessId)

    const serviceId = await insertId(
      db,
      `INSERT INTO public.business_services (business_id, name, duration_min, price_cents, is_active)
       VALUES ($1, $2, 30, 15000, true) RETURNING id`,
      [victim.businessId, `Consulta ${stamp}`],
      'serviço',
    )
    const professionalId = await createProfessional(db, victim.businessId, `Dra ${stamp}`, 'regular')
    const secretaryId = await createProfessional(db, victim.businessId, `Secretaria ${stamp}`, 'temp')
    const blockId = await insertId(
      db,
      `INSERT INTO public.business_schedule_blocks (
         business_id, professional_id, location_id, blocked_date, start_time, end_time, block_kind
       ) VALUES ($1, $2, $3, current_date + 1, '09:00:00', '10:00:00', 'block') RETURNING id`,
      [victim.businessId, professionalId, victim.locationId],
      'bloqueio',
    )
    const recallDoneId = await createRecall(db, victim.businessId, professionalId, `Retorno A ${stamp}`, '09:00')
    const recallCancelId = await createRecall(db, victim.businessId, professionalId, `Retorno B ${stamp}`, '10:00')

    translator = captureTranslatorErrors()

    const services = await import('../src/lib/actions/services.ts')
    const locations = await import('../src/lib/actions/locations.ts')
    const blocks = await import('../src/lib/actions/schedule-blocks.ts')
    const recalls = await import('../src/lib/actions/consultation-recalls.ts')
    const professionals = await import('../src/lib/actions/professionals.ts')
    const asOwner = () => openSession(db, ownerId, victim.businessId)
    const guardCase = makeGuardCase(() => openSession(db, intruderId, victim.businessId), asOwner)

    const serviceName = () => cell<string>(db, 'SELECT name AS v FROM public.business_services WHERE id = $1', serviceId)
    await guardCase('saveService', 'Serviço não encontrado.', {
      intruder: () => services.saveService(undefined, form({ id: serviceId, name: 'Hack', duration_min: '30', all_locations: '1' })),
      untouched: async () => (await serviceName()) === `Consulta ${stamp}`,
      owner: () => services.saveService(undefined, form({ id: serviceId, name: `Editado ${stamp}`, duration_min: '45', all_locations: '1' })),
      applied: async () => (await serviceName()) === `Editado ${stamp}`,
    })

    const locationName = () => cell<string>(db, 'SELECT name AS v FROM public.business_locations WHERE id = $1', victim.locationId)
    const intruderMain = () => cell<boolean>(db, 'SELECT is_main AS v FROM public.business_locations WHERE id = $1', intruder.locationId)
    await guardCase('updateLocation', 'Unidade não encontrada.', {
      intruder: () => locations.updateLocation(undefined, locationForm(victim.locationId, 'Hack')),
      untouched: async () => (await locationName()) === `Unidade Vitima ${stamp}` && (await intruderMain()) === true,
      owner: () => locations.updateLocation(undefined, locationForm(victim.locationId, `Sede ${stamp}`)),
      applied: async () => (await locationName()) === `Sede ${stamp}`,
    })

    const blockExists = async () =>
      (await cell<number>(db, 'SELECT count(*)::int AS v FROM public.business_schedule_blocks WHERE id = $1', blockId)) === 1
    await guardCase('deleteScheduleBlock', 'Bloqueio não encontrado.', {
      intruder: () => blocks.deleteScheduleBlock(form({ id: blockId })),
      untouched: blockExists,
      owner: () => blocks.deleteScheduleBlock(form({ id: blockId })),
      applied: async () => !(await blockExists()),
    })

    const expiry = () =>
      cell<Date>(db, 'SELECT temp_access_expires_at AS v FROM public.business_professionals WHERE id = $1', secretaryId)
    await guardCase('updateTempProfessionalExpiry', 'Profissional não encontrado.', {
      intruder: () => professionals.updateTempProfessionalExpiry(secretaryId, '2031-01-01'),
      untouched: async () => (await expiry()) === null,
      owner: () => professionals.updateTempProfessionalExpiry(secretaryId, '2030-06-01'),
      applied: async () => (await expiry()) !== null,
    })

    const recallStatus = (id: string) => cell<string>(db, 'SELECT status AS v FROM public.consultation_recalls WHERE id = $1', id)
    const recallClosed = 'Retorno não encontrado ou já encerrado.'
    await guardCase('markConsultationRecallCompleted', recallClosed, {
      intruder: () => recalls.markConsultationRecallCompleted(recallDoneId),
      untouched: async () => (await recallStatus(recallDoneId)) === 'scheduled',
      owner: () => recalls.markConsultationRecallCompleted(recallDoneId),
      applied: async () => (await recallStatus(recallDoneId)) === 'completed',
    })
    await guardCase('cancelConsultationRecall', recallClosed, {
      intruder: () => recalls.cancelConsultationRecall(recallCancelId),
      untouched: async () => (await recallStatus(recallCancelId)) === 'scheduled',
      owner: () => recalls.cancelConsultationRecall(recallCancelId),
      applied: async () => (await recallStatus(recallCancelId)) === 'cancelled',
    })

    await asOwner()
    if (errorOf(await recalls.cancelConsultationRecall(recallDoneId)) !== recallClosed) {
      fail('cancelar retorno já concluído deveria falhar')
    }
    if ((await recallStatus(recallDoneId)) !== 'completed') fail('retorno concluído mudou de status')

    if (translator.errors.length > 0) fail(`tradutor: ${translator.errors.join(' | ')}`)
    console.log('retorno_encerrado=não reabre')
    console.log('smoke-owner-actions-foreign-id ok')
  } catch (error) {
    actionError = error
  } finally {
    translator?.restore()
    await finishRehearsal(db, userIds, bizIds, actionError)
  }
}

runSmoke(main)
