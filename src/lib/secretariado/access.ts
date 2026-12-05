'use server'

import { getUserBusiness } from '@/lib/actions/business'
import { getLinkedProfessionalContext } from '@/lib/actions/professionals'
import { createAdminClient } from '@/lib/db-client/admin'
import { createClient } from '@/lib/db-client/server'
import {
  hasSecretariadoModule,
  type SecretariadoIntegrationModuleKey,
  type SecretariadoModuleKey,
  type SecretariadoPermissions,
} from '@/lib/secretariado/permissions'

export type SecretariadoAccessCtx = {
  isOwner: boolean
  isSecretariado: boolean
  businessId: string
  permissions: SecretariadoPermissions | null
  linkedProfessionalId: string | null
}

/** Dono do negócio ou secretário com módulo B ativo. */
export async function resolveSecretariadoAccessCtx(): Promise<SecretariadoAccessCtx | null> {
  const { getAccountBusinessContext } = await import('@/lib/actions/account-context')
  const accountCtx = await getAccountBusinessContext()

  if (accountCtx.actingAsLinked && accountCtx.linkedProf?.is_temp) {
    const linked = accountCtx.linkedProf
    return {
      isOwner: false,
      isSecretariado: true,
      businessId: linked.businessId,
      permissions: linked.permissions,
      linkedProfessionalId: linked.professionalId,
    }
  }

  if (accountCtx.ownedBusiness && !accountCtx.actingAsLinked) {
    return {
      isOwner: true,
      isSecretariado: false,
      businessId: accountCtx.ownedBusiness.id,
      permissions: null,
      linkedProfessionalId: null,
    }
  }

  const linked = accountCtx.linkedProf ?? (await getLinkedProfessionalContext())
  if (!linked?.is_temp) return null

  return {
    isOwner: false,
    isSecretariado: true,
    businessId: linked.businessId,
    permissions: linked.permissions,
    linkedProfessionalId: linked.professionalId,
  }
}

export async function assertOwnerOrSecretariadoModule(
  module: SecretariadoModuleKey,
): Promise<{ error: string } | { ok: true; ctx: SecretariadoAccessCtx }> {
  const ctx = await resolveSecretariadoAccessCtx()
  if (!ctx) return { error: 'Acesso negado.' }
  if (ctx.isOwner) return { ok: true, ctx }
  if (!ctx.permissions || !hasSecretariadoModule(module, ctx.permissions)) {
    return { error: 'Você não tem permissão para esta ação.' }
  }
  return { ok: true, ctx }
}

export async function assertOwnerOnly(): Promise<{ error: string } | { ok: true; businessId: string }> {
  const business = await getUserBusiness()
  if (!business) return { error: 'Acesso negado.' }
  return { ok: true, businessId: business.id }
}

/**
 * Cliente das integrações depois da checagem de módulo.
 * O secretário (template admin inclui WhatsApp, notificações e textos) grava
 * com o cliente admin porque o RLS dessas tabelas só libera o dono.
 */
export async function integrationScopedDb() {
  const access = await resolveSecretariadoAccessCtx()
  if (access?.isSecretariado) return createAdminClient()
  return createClient()
}

/** Dono ou secretário com módulo de integrações indicado. */
export async function resolveIntegrationBusinessId(
  module: SecretariadoIntegrationModuleKey,
): Promise<{ error: string } | { businessId: string }> {
  const access = await assertOwnerOrSecretariadoModule(module)
  if ('error' in access) return { error: access.error }
  return { businessId: access.ctx.businessId }
}
