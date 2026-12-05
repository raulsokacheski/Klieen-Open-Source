/**
 * Lado do dono: setMainLocation, toggleLocationActive e deleteLocation com id vindo do cliente.
 * Intruso (dono de outro negócio, cookie apontando para a vítima) recebe "Unidade não encontrada.",
 * nada muda e a principal dele continua marcada; o dono aplica com sucesso. Também confere a
 * promoção da mais antiga ao excluir a principal e o bloqueio de excluir a última unidade.
 *
 * node --experimental-transform-types --import ./scripts/register-local-ts.mjs scripts/smoke-location-actions-foreign-id.ts
 */
import {
  captureTranslatorErrors,
  cell,
  connectLocalDb,
  createBusinessWithMainLocation,
  createLocation,
  createOwner,
  errorOf,
  fail,
  finishRehearsal,
  form,
  makeGuardCase,
  openSession,
  runSmoke,
} from './smoke-owner-helpers.ts'

const NOT_FOUND = 'Unidade não encontrada.'
const LAST_LOCATION = 'Não é possível excluir a única unidade do negócio.'

async function main() {
  const db = await connectLocalDb()
  const stamp = Date.now().toString(36)
  const userIds: string[] = []
  const bizIds: string[] = []
  let actionError: unknown = null
  let translator: ReturnType<typeof captureTranslatorErrors> | null = null

  try {
    const ownerId = await createOwner(db, `dono-unidade-${stamp}@klieen.local`, 'Dono Unidade')
    userIds.push(ownerId)
    const intruderId = await createOwner(db, `intruso-unidade-${stamp}@klieen.local`, 'Intruso Unidade')
    userIds.push(intruderId)

    const victim = await createBusinessWithMainLocation(db, ownerId, `Vitima U ${stamp}`, `vitima-u-${stamp}`)
    bizIds.push(victim.businessId)
    const intruder = await createBusinessWithMainLocation(db, intruderId, `Intrusa U ${stamp}`, `intrusa-u-${stamp}`)
    bizIds.push(intruder.businessId)
    const secondId = await createLocation(db, victim.businessId, `Filial ${stamp}`, false)
    const thirdId = await createLocation(db, victim.businessId, `Sala ${stamp}`, false)

    translator = captureTranslatorErrors()
    const locations = await import('../src/lib/actions/locations.ts')
    const asOwner = () => openSession(db, ownerId, victim.businessId)
    const guardCase = makeGuardCase(() => openSession(db, intruderId, victim.businessId), asOwner)

    const flag = (column: 'is_main' | 'is_active', id: string) =>
      cell<boolean>(db, `SELECT ${column} AS v FROM public.business_locations WHERE id = $1`, id)
    const exists = async (id: string) =>
      (await cell<number>(db, 'SELECT count(*)::int AS v FROM public.business_locations WHERE id = $1', id)) === 1
    const mainOf = (businessId: string) =>
      cell<string>(db, 'SELECT id::text AS v FROM public.business_locations WHERE business_id = $1 AND is_main', businessId)
    const intruderMainKept = async () =>
      (await flag('is_main', intruder.locationId)) === true && (await mainOf(intruder.businessId)) === intruder.locationId

    await guardCase('setMainLocation', NOT_FOUND, {
      intruder: () => locations.setMainLocation(form({ id: secondId })),
      untouched: async () =>
        (await mainOf(victim.businessId)) === victim.locationId && (await intruderMainKept()),
      owner: () => locations.setMainLocation(form({ id: secondId })),
      applied: async () =>
        (await mainOf(victim.businessId)) === secondId && (await flag('is_main', victim.locationId)) === false,
    })

    await guardCase('toggleLocationActive', NOT_FOUND, {
      intruder: () => locations.toggleLocationActive(form({ id: thirdId, is_active: 'false' })),
      untouched: async () => (await flag('is_active', thirdId)) === true && (await intruderMainKept()),
      owner: () => locations.toggleLocationActive(form({ id: thirdId, is_active: 'false' })),
      applied: async () => (await flag('is_active', thirdId)) === false,
    })

    await guardCase('deleteLocation', NOT_FOUND, {
      intruder: () => locations.deleteLocation(form({ id: thirdId })),
      untouched: async () => (await exists(thirdId)) && (await intruderMainKept()),
      owner: () => locations.deleteLocation(form({ id: thirdId })),
      applied: async () => !(await exists(thirdId)),
    })

    await asOwner()
    const deleteMain = errorOf(await locations.deleteLocation(form({ id: secondId })))
    if (deleteMain) fail(`excluir principal falhou: ${deleteMain}`)
    if ((await mainOf(victim.businessId)) !== victim.locationId) fail('mais antiga não virou principal')
    console.log('deleteLocation(principal): mais antiga promovida')

    const deleteLast = errorOf(await locations.deleteLocation(form({ id: victim.locationId })))
    if (deleteLast !== LAST_LOCATION) fail(`excluir última unidade: mensagem inesperada "${deleteLast}"`)
    if (!(await exists(victim.locationId))) fail('última unidade foi excluída')
    console.log(`deleteLocation(última): bloqueado="${deleteLast}"`)

    if (!(await intruderMainKept())) fail('principal do intruso mudou')
    if (translator.errors.length > 0) fail(`tradutor: ${translator.errors.join(' | ')}`)
    console.log('smoke-location-actions-foreign-id ok')
  } catch (error) {
    actionError = error
  } finally {
    translator?.restore()
    await finishRehearsal(db, userIds, bizIds, actionError)
  }
}

runSmoke(main)
