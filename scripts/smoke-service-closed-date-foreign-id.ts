/**
 * Lado do dono: toggleService, deleteService e deleteClosedDate com id vindo do cliente.
 * Intruso (dono de outro negócio, cookie apontando para a vítima) recebe a mensagem exata,
 * nada muda (nem na vítima nem no negócio dele); o dono aplica com sucesso.
 *
 * node --experimental-transform-types --import ./scripts/register-local-ts.mjs scripts/smoke-service-closed-date-foreign-id.ts
 */
import pg from 'pg'
import {
  captureTranslatorErrors,
  cell,
  connectLocalDb,
  createBusinessWithMainLocation,
  createOwner,
  fail,
  finishRehearsal,
  form,
  insertId,
  makeGuardCase,
  openSession,
  runSmoke,
} from './smoke-owner-helpers.ts'

const SERVICE_NOT_FOUND = 'Serviço não encontrado.'
const CLOSED_DATE_NOT_FOUND = 'Data não encontrada.'

function createService(db: pg.Client, businessId: string, name: string) {
  return insertId(
    db,
    `INSERT INTO public.business_services (business_id, name, duration_min, price_cents, is_active)
     VALUES ($1, $2, 30, 15000, true) RETURNING id`,
    [businessId, name],
    'serviço',
  )
}

function createClosedDate(db: pg.Client, businessId: string, reason: string) {
  return insertId(
    db,
    `INSERT INTO public.business_closed_dates (business_id, date, reason)
     VALUES ($1, current_date + 3, $2) RETURNING id`,
    [businessId, reason],
    'data fechada',
  )
}

async function main() {
  const db = await connectLocalDb()
  const stamp = Date.now().toString(36)
  const userIds: string[] = []
  const bizIds: string[] = []
  let actionError: unknown = null
  let translator: ReturnType<typeof captureTranslatorErrors> | null = null

  try {
    const ownerId = await createOwner(db, `dono-servico-${stamp}@klieen.local`, 'Dono Servico')
    userIds.push(ownerId)
    const intruderId = await createOwner(db, `intruso-servico-${stamp}@klieen.local`, 'Intruso Servico')
    userIds.push(intruderId)

    const victim = await createBusinessWithMainLocation(db, ownerId, `Vitima S ${stamp}`, `vitima-s-${stamp}`)
    bizIds.push(victim.businessId)
    const intruder = await createBusinessWithMainLocation(db, intruderId, `Intrusa S ${stamp}`, `intrusa-s-${stamp}`)
    bizIds.push(intruder.businessId)

    const toggleId = await createService(db, victim.businessId, `Consulta ${stamp}`)
    const deleteId = await createService(db, victim.businessId, `Retorno ${stamp}`)
    const closedId = await createClosedDate(db, victim.businessId, `Feriado ${stamp}`)
    const intruderServiceId = await createService(db, intruder.businessId, `Propria ${stamp}`)
    const intruderClosedId = await createClosedDate(db, intruder.businessId, `Propria ${stamp}`)

    translator = captureTranslatorErrors()
    const services = await import('../src/lib/actions/services.ts')
    const schedule = await import('../src/lib/actions/schedule.ts')
    const asOwner = () => openSession(db, ownerId, victim.businessId)
    const guardCase = makeGuardCase(() => openSession(db, intruderId, victim.businessId), asOwner)

    const serviceActive = (id: string) =>
      cell<boolean>(db, 'SELECT is_active AS v FROM public.business_services WHERE id = $1', id)
    const serviceExists = async (id: string) =>
      (await cell<number>(db, 'SELECT count(*)::int AS v FROM public.business_services WHERE id = $1', id)) === 1
    const closedExists = async (id: string) =>
      (await cell<number>(db, 'SELECT count(*)::int AS v FROM public.business_closed_dates WHERE id = $1', id)) === 1
    const intruderKept = async () =>
      (await serviceActive(intruderServiceId)) === true && (await closedExists(intruderClosedId))

    await guardCase('toggleService', SERVICE_NOT_FOUND, {
      intruder: () => services.toggleService(form({ id: toggleId, is_active: 'true' })),
      untouched: async () => (await serviceActive(toggleId)) === true && (await intruderKept()),
      owner: () => services.toggleService(form({ id: toggleId, is_active: 'true' })),
      applied: async () => (await serviceActive(toggleId)) === false,
    })

    await guardCase('deleteService', SERVICE_NOT_FOUND, {
      intruder: () => services.deleteService(form({ id: deleteId })),
      untouched: async () => (await serviceExists(deleteId)) && (await intruderKept()),
      owner: () => services.deleteService(form({ id: deleteId })),
      applied: async () => !(await serviceExists(deleteId)),
    })

    await guardCase('deleteClosedDate', CLOSED_DATE_NOT_FOUND, {
      intruder: () => schedule.deleteClosedDate(form({ id: closedId })),
      untouched: async () => (await closedExists(closedId)) && (await intruderKept()),
      owner: () => schedule.deleteClosedDate(form({ id: closedId })),
      applied: async () => !(await closedExists(closedId)),
    })

    if (!(await intruderKept())) fail('dados do intruso mudaram')
    if (translator.errors.length > 0) fail(`tradutor: ${translator.errors.join(' | ')}`)
    console.log('smoke-service-closed-date-foreign-id ok')
  } catch (error) {
    actionError = error
  } finally {
    translator?.restore()
    await finishRehearsal(db, userIds, bizIds, actionError)
  }
}

runSmoke(main)
