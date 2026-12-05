/**
 * deleteClosedDate exige o mesmo escopo que addClosedDate usa para criar (profissional + unidade).
 * Atores no mesmo negócio: dono; convidado vinculado ao profissional A; secretariado da unidade
 * principal (assiste A, que tem grade lá; B não tem grade e fica fora).
 * Negado = "Data não encontrada." e nenhuma linha some. Não envia e-mail. Apaga o ensaio no fim.
 *
 * node --experimental-transform-types --import ./scripts/register-local-ts.mjs scripts/smoke-closed-date-linked-scope.ts
 */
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
  form,
  openSession,
  runSmoke,
  type ActionResult,
} from './smoke-owner-helpers.ts'

const NOT_FOUND = 'Data não encontrada.'
const SAVE_FAILED = 'Não foi possível salvar a data fechada. Tente de novo.'
const RLS_DENIED = /row-level security/i

async function main() {
  const db = await connectLocalDb()
  const stamp = Date.now().toString(36)
  const guestEmail = `convidado-fechado-${stamp}@klieen.local`
  const userIds: string[] = []
  const bizIds: string[] = []
  let actionError: unknown = null
  let translator: ReturnType<typeof captureTranslatorErrors> | null = null

  try {
    const ownerId = await createOwner(db, `dono-fechado-${stamp}@klieen.local`, 'Dono Fechado')
    userIds.push(ownerId)
    const guestId = await createOwner(db, guestEmail, 'Convidado Fechado', false)
    userIds.push(guestId)
    const secId = await createOwner(db, `secretariado-fechado-${stamp}@klieen.local`, 'Secretariado Fechado', false)
    userIds.push(secId)

    const { businessId, locationId } = await createBusinessWithMainLocation(db, ownerId, `Clinica F ${stamp}`, `clinica-f-${stamp}`)
    bizIds.push(businessId)
    const profA = await createProfessional(db, businessId, `Dra A ${stamp}`)
    const profB = await createProfessional(db, businessId, `Dr B ${stamp}`)
    await createSecretariado(db, businessId, secId, locationId, `Secretariado ${stamp}`)
    await db.query(
      `INSERT INTO public.professional_schedules (professional_id, location_id, day_of_week) VALUES ($1, $2, 1)`,
      [profA, locationId],
    )

    translator = captureTranslatorErrors()
    const professionals = await import('../src/lib/actions/professionals.ts')
    const schedule = await import('../src/lib/actions/schedule.ts')

    const asOwner = (selected?: string) =>
      openSession(db, ownerId, businessId, { extraCookies: selected ? { selected_professional_id: selected } : {} })
    const asGuest = () => openSession(db, guestId, businessId, { businessAccount: false })
    const asSec = () => openSession(db, secId, businessId, { businessAccount: false })

    await asOwner()
    const invite = await professionals.sendProfessionalInvite(profA, guestEmail)
    if ('error' in invite) fail(`convite: ${invite.error}`)
    if (invite.emailSent !== false) fail('a action tratou o e-mail como enviado')
    await asGuest()
    const accepted = await professionals.respondToInvite(invite.inviteId, true)
    if ('error' in accepted) fail(`aceite: ${accepted.error}`)

    const day = async (n: number) =>
      (await cell<string>(db, 'SELECT (current_date + $1::int)::text AS v', String(n))) ?? fail('data')
    const countClosed = async () =>
      (await cell<number>(db, 'SELECT count(*)::int AS v FROM public.business_closed_dates WHERE business_id = $1', businessId)) ?? -1
    const exists = async (id: string) =>
      (await cell<number>(db, 'SELECT count(*)::int AS v FROM public.business_closed_dates WHERE id = $1', id)) === 1
    const closedId = async (date: string, professionalId: string | null) => {
      const res = await db.query<{ id: string }>(
        `SELECT id FROM public.business_closed_dates
         WHERE business_id = $1 AND date = $2::date AND professional_id IS NOT DISTINCT FROM $3::uuid`,
        [businessId, date, professionalId],
      )
      return res.rows[0]?.id ?? fail(`fechamento ${date} ausente`)
    }
    const close = async (label: string, date: string, professionalId?: string): Promise<ActionResult> => {
      const fields: Record<string, string> = { date, reason: `${label} ${stamp}` }
      if (professionalId) fields.professional_id = professionalId
      return schedule.addClosedDate(undefined, form(fields))
    }
    const mustClose = async (label: string, date: string, professionalId?: string) => {
      const err = errorOf(await close(label, date, professionalId))
      if (err) fail(`${label}: addClosedDate falhou: ${err}`)
      return closedId(date, professionalId ?? null)
    }
    const expectDenied = async (label: string, asActor: () => Promise<void>, id: string) => {
      const before = await countClosed()
      await asActor()
      const message = errorOf(await schedule.deleteClosedDate(form({ id }))) ?? fail(`${label}: reabriu`)
      if (UNSAFE_ERROR.test(message)) fail(`${label}: erro inseguro "${message}"`)
      if (message !== NOT_FOUND) fail(`${label}: mensagem inesperada "${message}"`)
      if (!(await exists(id)) || (await countClosed()) !== before) fail(`${label}: banco mudou`)
      console.log(`${label}: negado "${message}"`)
    }
    const expectReopened = async (label: string, asActor: () => Promise<void>, id: string) => {
      await asActor()
      const err = errorOf(await schedule.deleteClosedDate(form({ id })))
      if (err) fail(`${label}: falhou "${err}"`)
      if (await exists(id)) fail(`${label}: linha continua no banco`)
      console.log(`${label}: reaberto`)
    }

    await asOwner()
    const wholeBusiness = await mustClose('dono fecha negócio inteiro', await day(10))
    await asOwner(profB)
    const ofB = await mustClose('dono fecha agenda de B', await day(11), profB)

    // Convidado passa no gate de addClosedDate, mas a RLS não tem policy de escrita para ele.
    await asGuest()
    const guestDate = await day(12)
    const guestErr = errorOf(await close('convidado fecha agenda própria', guestDate, profA))
    if (guestErr !== SAVE_FAILED) fail(`convidado addClosedDate: esperado erro seguro, veio "${guestErr ?? 'sucesso'}"`)
    console.log(`convidado fecha agenda própria: bloqueado pela RLS "${guestErr}"`)
    const beforeGuestWhole = await countClosed()
    const guestWholeErr = errorOf(await close('convidado fecha negócio inteiro', await day(15)))
    if (guestWholeErr !== 'Acesso negado.') fail(`convidado fecha negócio inteiro: veio "${guestWholeErr ?? 'sucesso'}"`)
    if ((await countClosed()) !== beforeGuestWhole) fail('convidado fecha negócio inteiro: banco mudou')
    console.log(`convidado fecha negócio inteiro: negado no app "${guestWholeErr}"`)
    await asOwner(profA)
    const ofA = await mustClose('dono fecha agenda de A', guestDate, profA)

    await asSec()
    const ofASec = await mustClose('secretariado fecha agenda de A', await day(13), profA)
    const secWholeErr = errorOf(await close('secretariado fecha negócio inteiro', await day(14)))
    if (!secWholeErr) fail('secretariado criou fechamento do negócio inteiro')
    console.log(`secretariado fecha negócio inteiro: negado "${secWholeErr}"`)

    await expectDenied('(a) convidado reabre negócio inteiro', asGuest, wholeBusiness)
    await expectDenied('(a) secretariado reabre negócio inteiro', asSec, wholeBusiness)
    await expectDenied('(b) convidado reabre agenda de B', asGuest, ofB)
    await expectDenied('(b) secretariado reabre agenda de B (não assistido)', asSec, ofB)
    await expectDenied('(c) convidado reabre agenda própria (RLS)', asGuest, ofA)
    await expectReopened('(c) secretariado reabre agenda de A (assistido)', asSec, ofASec)
    await expectDenied('(d) dono com seletor em A reabre agenda de B', () => asOwner(profA), ofB)
    await expectReopened('(d) dono reabre negócio inteiro', () => asOwner(), wholeBusiness)
    await expectReopened('(d) dono com seletor em B reabre agenda de B', () => asOwner(profB), ofB)
    await expectReopened('(d) dono com seletor em A reabre agenda de A', () => asOwner(profA), ofA)

    const unexpected = translator.errors.filter((line) => !RLS_DENIED.test(line))
    if (unexpected.length > 0) fail(`tradutor: ${unexpected.join(' | ')}`)
    console.log('smoke-closed-date-linked-scope ok')
  } catch (error) {
    actionError = error
  } finally {
    translator?.restore()
    await finishRehearsal(db, userIds, bizIds, actionError)
  }
}

runSmoke(main)
