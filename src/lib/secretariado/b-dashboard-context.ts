import 'server-only'

import { cache } from 'react'

import { createAdminClient } from '@/lib/db-client/admin'
import { getAccountBusinessContext } from '@/lib/actions/account-context'
import { getCachedUserBusiness } from '@/lib/business/cached-user-business'
import type { PublicPageTemplate } from '@/lib/actions/business'
import type { LinkedProfessionalContext } from '@/lib/actions/professionals'
import {
  hasAnyBModule,
  hasSecretariadoModule,
  type SecretariadoIntegrationModuleKey,
  type SecretariadoPermissions,
} from '@/lib/secretariado/permissions'

export type BDashboardLayoutMode = 'owner' | 'secretariado'

export type BDashboardLayoutContext = {
  mode: BDashboardLayoutMode
  businessId: string
  businessName: string
  businessSlug: string
  linkedProf: LinkedProfessionalContext | null
  permissions: SecretariadoPermissions | null
  /** Row parcial para verificação de conta (só owner ou admin fetch). */
  accountStatus: string | null
  cnpj: string | null
  legalPersonType: 'pf' | 'pj' | null
  verificationNote: string | null
  accountSuspensionReason: string | null
  verificationSubmittedAt: string | null
  publicPageTemplate: PublicPageTemplate
}

const loadBDashboardLayoutContext = cache(async (): Promise<BDashboardLayoutContext | null> => {
  const accountCtx = await getAccountBusinessContext()

  if (accountCtx.actingAsLinked && accountCtx.linkedProf?.is_temp) {
    const linked = accountCtx.linkedProf
    if (!hasAnyBModule(linked.permissions)) {
      return null
    }

    const admin = createAdminClient()
    const { data: bizRow } = await admin
      .from('businesses')
      .select(
        'id, name, slug, account_status, cnpj, legal_person_type, verification_note, account_suspension_reason, verification_submitted_at',
      )
      .eq('id', linked.businessId)
      .maybeSingle()

    return {
      mode: 'secretariado',
      businessId: linked.businessId,
      businessName: bizRow?.name ?? linked.businessName,
      businessSlug: bizRow?.slug ?? linked.businessSlug,
      linkedProf: linked,
      permissions: linked.permissions,
      accountStatus: (bizRow?.account_status as string | null) ?? null,
      cnpj: (bizRow?.cnpj as string | null) ?? null,
      legalPersonType:
        bizRow?.legal_person_type === 'pf' || bizRow?.legal_person_type === 'pj'
          ? bizRow.legal_person_type
          : null,
      verificationNote: (bizRow?.verification_note as string | null) ?? null,
      accountSuspensionReason: (bizRow?.account_suspension_reason as string | null) ?? null,
      verificationSubmittedAt: (bizRow?.verification_submitted_at as string | null) ?? null,
      publicPageTemplate: 'agenda',
    }
  }

  const business = await getCachedUserBusiness()
  if (business && !accountCtx.actingAsLinked) {
    const b = business as {
      account_status?: string | null
      cnpj?: string | null
      legal_person_type?: 'pf' | 'pj' | null
      verification_note?: string | null
      account_suspension_reason?: string | null
      verification_submitted_at?: string | null
      public_page_template?: PublicPageTemplate | null
    }
    return {
      mode: 'owner',
      businessId: business.id,
      businessName: business.name,
      businessSlug: business.slug,
      linkedProf: accountCtx.linkedProf,
      permissions: null,
      accountStatus: b.account_status ?? null,
      cnpj: b.cnpj ?? null,
      legalPersonType: b.legal_person_type ?? null,
      verificationNote: b.verification_note ?? null,
      accountSuspensionReason: b.account_suspension_reason ?? null,
      verificationSubmittedAt: b.verification_submitted_at ?? null,
      publicPageTemplate: b.public_page_template ?? 'agenda',
    }
  }

  const linked = accountCtx.linkedProf
  if (!linked?.is_temp || !hasAnyBModule(linked.permissions)) {
    return null
  }

  const admin = createAdminClient()
  const { data: bizRow } = await admin
    .from('businesses')
    .select(
      'id, name, slug, account_status, cnpj, legal_person_type, verification_note, account_suspension_reason, verification_submitted_at',
    )
    .eq('id', linked.businessId)
    .maybeSingle()

  return {
    mode: 'secretariado',
    businessId: linked.businessId,
    businessName: bizRow?.name ?? linked.businessName,
    businessSlug: bizRow?.slug ?? linked.businessSlug,
    linkedProf: linked,
    permissions: linked.permissions,
    accountStatus: (bizRow?.account_status as string | null) ?? null,
    cnpj: (bizRow?.cnpj as string | null) ?? null,
    legalPersonType:
      bizRow?.legal_person_type === 'pf' || bizRow?.legal_person_type === 'pj'
        ? bizRow.legal_person_type
        : null,
    verificationNote: (bizRow?.verification_note as string | null) ?? null,
    accountSuspensionReason: (bizRow?.account_suspension_reason as string | null) ?? null,
    verificationSubmittedAt: (bizRow?.verification_submitted_at as string | null) ?? null,
    publicPageTemplate: 'agenda',
  }
})

export async function resolveBDashboardLayoutContext(): Promise<BDashboardLayoutContext | null> {
  return loadBDashboardLayoutContext()
}

export async function resolveNavBusinessId(): Promise<string | null> {
  const ctx = await resolveBDashboardLayoutContext()
  return ctx?.businessId ?? null
}

/** Contexto para páginas de Integrações (dono ou secretário com o módulo exigido). */
export async function resolveBIntegrationPageContext(
  module: SecretariadoIntegrationModuleKey,
): Promise<BDashboardLayoutContext | null> {
  const ctx = await resolveBDashboardLayoutContext()
  if (!ctx) return null
  if (ctx.mode === 'secretariado') {
    if (!ctx.permissions || !hasSecretariadoModule(module, ctx.permissions)) {
      return null
    }
  }
  return ctx
}
