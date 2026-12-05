import 'server-only'

import type { SupabaseClient } from '@supabase/supabase-js'
import { createAdminClient } from '@/lib/db-client/admin'
import {
  applyAsaasCustomerGroupMemberships,
  createAsaasCustomer,
  getAsaasCustomer,
  updateAsaasCustomer,
  type AsaasCustomerAddressPayload,
} from '@/lib/billing/asaas/client'
import { resolveAsaasCustomerGroupNames } from '@/lib/billing/asaas/constants'
import { resolveAsaasBillingMobilePhone } from '@/lib/phone/validate-asaas-billing-phone'
import type { CheckoutErrorStep } from '@/lib/billing/asaas/error-messages'
import type { PlanSlug } from '@/lib/plans/types'

type AdminClient = SupabaseClient

export type AsaasBillingCustomerInput = {
  name: string
  email: string
  cpfCnpj: string
  mobilePhone: string
  address: AsaasCustomerAddressPayload
}

export type EnsureAsaasCustomerResult =
  | { customerId: string; replacedRemovedCustomer: boolean }
  | { error: string; errorStep?: CheckoutErrorStep }

const OBSERVATIONS_MAX_LENGTH = 500

export function resolveKlieenAccountPhone(sources: {
  businessPhone?: string | null
  businessWhatsapp?: string | null
  profilePhone?: string | null
}): string | null {
  const candidates = [sources.businessPhone, sources.businessWhatsapp, sources.profilePhone]
  for (const raw of candidates) {
    const resolved = resolveAsaasBillingMobilePhone(String(raw ?? ''))
    if ('mobilePhone' in resolved) return resolved.mobilePhone
  }
  return null
}

async function buildKlieenCustomerObservations(
  admin: AdminClient,
  businessId: string,
): Promise<string> {
  const { data: business } = await admin
    .from('businesses')
    .select('id, name, user_id')
    .eq('id', businessId)
    .maybeSingle()

  if (!business) return 'Negócios existentes'

  const { data: siblings } = await admin
    .from('businesses')
    .select('name')
    .eq('user_id', business.user_id)
    .order('created_at', { ascending: true })

  const names = (siblings ?? [])
    .map((row) => String(row.name ?? '').trim())
    .filter(Boolean)

  if (names.length === 0) {
    return ['Negócios existentes', String(business.name ?? '').trim()].filter(Boolean).join('\n')
  }

  const lines = ['Negócios existentes', ...names.map((name, index) => `${index + 1}. ${name}`)]
  const text = lines.join('\n')

  if (text.length <= OBSERVATIONS_MAX_LENGTH) return text
  return `${text.slice(0, OBSERVATIONS_MAX_LENGTH - 1)}…`
}

export async function syncAsaasCustomerGroupsForPlan(input: {
  customerId: string
  planSlug: PlanSlug
}): Promise<void> {
  const groupNames = resolveAsaasCustomerGroupNames(input.planSlug)
  await applyAsaasCustomerGroupMemberships(input.customerId, groupNames)
}

export async function ensureAsaasCustomerForBusiness(input: {
  businessId: string
  storedCustomerId: string | null
  customer: AsaasBillingCustomerInput
  planSlug?: PlanSlug | null
  admin?: AdminClient
}): Promise<EnsureAsaasCustomerResult> {
  const admin = input.admin ?? createAdminClient()
  const observations = await buildKlieenCustomerObservations(admin, input.businessId)
  const groupNames = resolveAsaasCustomerGroupNames(input.planSlug)

  const asaasPayload = {
    ...input.customer,
    externalReference: input.businessId,
    notificationDisabled: true as const,
    groupNames,
    observations,
  }

  if (input.storedCustomerId) {
    const existing = await getAsaasCustomer(input.storedCustomerId)
    if (existing && !existing.deleted) {
      const updated = await updateAsaasCustomer(input.storedCustomerId, asaasPayload)
      if ('error' in updated) {
        return updated.errorStep
          ? { error: updated.error, errorStep: updated.errorStep }
          : { error: updated.error }
      }
      await applyAsaasCustomerGroupMemberships(input.storedCustomerId, groupNames)
      return { customerId: input.storedCustomerId, replacedRemovedCustomer: false }
    }
  }

  const created = await createAsaasCustomer(asaasPayload)
  if ('error' in created) {
    return created.errorStep
      ? { error: created.error, errorStep: created.errorStep }
      : { error: created.error }
  }

  await applyAsaasCustomerGroupMemberships(created.id, groupNames)

  const updatePayload: Record<string, unknown> = {
    asaas_customer_id: created.id,
    updated_at: new Date().toISOString(),
  }

  if (input.storedCustomerId) {
    updatePayload.asaas_subscription_id = null
  }

  await admin.from('business_subscriptions').update(updatePayload).eq('business_id', input.businessId)

  return {
    customerId: created.id,
    replacedRemovedCustomer: Boolean(input.storedCustomerId),
  }
}
