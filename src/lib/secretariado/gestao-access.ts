'use server'

import { getLinkedProfessionalContext } from '@/lib/actions/professionals'
import { assertOwnerOrSecretariadoModule } from '@/lib/secretariado/access'
import { createClient } from '@/lib/db-client/server'
import { PROFESSIONAL_TYPE_SECRETARIADO } from '@/lib/professional-type'

async function verifyProfessionalInBusiness(
  professionalId: string,
  businessId: string,
): Promise<{ id: string; professional_type: string } | null> {
  const supabase = await createClient()
  const { data: row } = await supabase
    .from('business_professionals')
    .select('id, professional_type')
    .eq('id', professionalId)
    .eq('business_id', businessId)
    .maybeSingle()
  return row ?? null
}

/** Dono ou secretário com b_gestao no escopo operacional do profissional assistido. */
export async function assertGestaoProfessionalAccess(
  professionalId: string,
): Promise<{ error: string } | { ok: true; businessId: string }> {
  const { getAccountBusinessContext } = await import('@/lib/actions/account-context')
  const accountCtx = await getAccountBusinessContext()

  if (accountCtx.ownedBusiness && !accountCtx.actingAsLinked) {
    const row = await verifyProfessionalInBusiness(professionalId, accountCtx.ownedBusiness.id)
    if (!row) return { error: 'Acesso negado.' }
    return { ok: true, businessId: accountCtx.ownedBusiness.id }
  }

  const access = await assertOwnerOrSecretariadoModule('b_gestao')
  if ('error' in access) return { error: access.error }

  const { resolveOperationalCallerCtx } = await import('@/lib/dashboard/caller-scope')
  const { assertOperationalProfessionalAllowed } = await import(
    '@/lib/dashboard/operational-booking-scope'
  )
  const ctx = await resolveOperationalCallerCtx()
  if (!ctx?.isSecretariado) return { error: 'Acesso negado.' }

  const gate = assertOperationalProfessionalAllowed(ctx, professionalId)
  if (!gate.ok) return { error: gate.error }

  const row = await verifyProfessionalInBusiness(professionalId, ctx.businessId)
  if (!row || row.professional_type === PROFESSIONAL_TYPE_SECRETARIADO) {
    return { error: 'Acesso negado.' }
  }

  return { ok: true, businessId: ctx.businessId }
}

/** Leitura: dono, profissional vinculado (própria linha) ou secretário b_gestao no escopo assistido. */
export async function resolveGestaoProfessionalReadAccess(
  professionalId: string,
): Promise<{ businessId: string } | null> {
  const { getAccountBusinessContext } = await import('@/lib/actions/account-context')
  const accountCtx = await getAccountBusinessContext()

  if (accountCtx.ownedBusiness && !accountCtx.actingAsLinked) {
    const row = await verifyProfessionalInBusiness(professionalId, accountCtx.ownedBusiness.id)
    return row ? { businessId: accountCtx.ownedBusiness.id } : null
  }

  const linked = accountCtx.linkedProf ?? (await getLinkedProfessionalContext())
  if (!linked) return null

  if (!linked.is_temp) {
    if (linked.professionalId !== professionalId) return null
    return { businessId: linked.businessId }
  }

  const access = await assertOwnerOrSecretariadoModule('b_gestao')
  if ('error' in access) return null

  const { resolveOperationalCallerCtx } = await import('@/lib/dashboard/caller-scope')
  const { assertOperationalProfessionalAllowed } = await import(
    '@/lib/dashboard/operational-booking-scope'
  )
  const ctx = await resolveOperationalCallerCtx()
  if (!ctx?.isSecretariado) return null

  const gate = assertOperationalProfessionalAllowed(ctx, professionalId)
  if (!gate.ok) return null

  const row = await verifyProfessionalInBusiness(professionalId, linked.businessId)
  if (!row || row.professional_type === PROFESSIONAL_TYPE_SECRETARIADO) return null

  return { businessId: linked.businessId }
}
