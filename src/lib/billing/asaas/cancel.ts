'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createAdminClient } from '@/lib/db-client/admin'
import { createClient } from '@/lib/db-client/server'
import { isAsaasBillablePlan } from '@/lib/billing/asaas/constants'
import { accessUntilFromNextDueDate } from '@/lib/billing/asaas/billing-access-until'
import { pickBillingCycleEndForPaidAccess } from '@/lib/billing/asaas/billing-cycle-entitlement-logic'
import { deleteAsaasSubscription, getAsaasSubscription } from '@/lib/billing/asaas/client'
import { applyAsaasSubscriptionCancelled } from '@/lib/billing/asaas/lifecycle'
import { isPlanSlug } from '@/lib/plans/catalog'
import type { PlanSlug } from '@/lib/plans/types'

export type CancelSubscriptionResult =
  | { success: true; accessUntil: string; planName: string }
  | { error: string }

export async function cancelBusinessAsaasSubscription(
  businessId: string,
): Promise<CancelSubscriptionResult> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'Sessão expirada.' }

  const admin = createAdminClient()
  const { data: business } = await admin
    .from('businesses')
    .select('id, name, user_id')
    .eq('id', businessId)
    .maybeSingle()

  if (!business || business.user_id !== user.id) {
    return { error: 'Sem permissão para este negócio.' }
  }

  const { data: sub } = await admin
    .from('business_subscriptions')
    .select(
      `
      asaas_subscription_id,
      asaas_billing_cancelled_at,
      scheduled_plan_slug,
      expires_at,
      billing_cycle_end,
      plan:subscription_plans ( slug, name )
    `,
    )
    .eq('business_id', businessId)
    .maybeSingle()

  if (!sub) return { error: 'Assinatura não encontrada.' }

  const rawPlan = sub.plan as { slug: string; name: string } | { slug: string; name: string }[] | null
  const planRow = Array.isArray(rawPlan) ? rawPlan[0] : rawPlan
  if (!planRow?.slug || !isPlanSlug(planRow.slug) || planRow.slug === 'gratis') {
    return { error: 'Este negócio já está no plano Grátis.' }
  }

  if (sub.asaas_billing_cancelled_at) {
    return {
      error: `Cancelamento já solicitado. O plano ${planRow.name} permanece até ${
        sub.expires_at
          ? new Date(sub.expires_at).toLocaleDateString('pt-BR', {
              day: '2-digit',
              month: 'long',
              year: 'numeric',
            })
          : 'a data informada no painel'
      }.`,
    }
  }

  if (sub.scheduled_plan_slug) {
    return {
      error:
        'Há um downgrade agendado. Mantenha o plano atual ou aguarde a mudança antes de cancelar a assinatura.',
    }
  }

  const storedSlug = planRow.slug as PlanSlug
  if (!isAsaasBillablePlan(storedSlug)) {
    return {
      error:
        'Este plano foi definido pela equipe KLIEEN. Para alterar, fale conosco pela central de ajuda.',
    }
  }

  let asaasNextDueDate: string | null = null

  if (sub.asaas_subscription_id) {
    const existing = await getAsaasSubscription(sub.asaas_subscription_id)
    asaasNextDueDate = existing?.nextDueDate ?? null

    if (existing && !existing.deleted && existing.status !== 'INACTIVE') {
      const deleted = await deleteAsaasSubscription(sub.asaas_subscription_id)
      if ('error' in deleted) return { error: deleted.error }
    }
  }

  const paidPeriodEndDay = pickBillingCycleEndForPaidAccess({
    billingCycleEnd: sub.billing_cycle_end,
    expiresAt: sub.expires_at,
    nextDueDate: asaasNextDueDate,
  })
  const accessUntil = accessUntilFromNextDueDate(paidPeriodEndDay)

  await applyAsaasSubscriptionCancelled(businessId, { accessUntil })

  return { success: true, accessUntil, planName: planRow.name }
}

export async function cancelBusinessAsaasSubscriptionAction(formData: FormData): Promise<void> {
  const businessId = String(formData.get('business_id') ?? '')
  if (!businessId) {
    redirect('/settings/plano?error=' + encodeURIComponent('Negócio inválido.'))
  }

  const result = await cancelBusinessAsaasSubscription(businessId)
  revalidatePath('/settings/plano')
  revalidatePath('/planos')
  revalidatePath('/b/dashboard')
  revalidatePath('/p/dashboard')

  if ('error' in result) {
    redirect(`/settings/plano?error=${encodeURIComponent(result.error)}`)
  }

  redirect(
    `/settings/plano?cancelled=1&until=${encodeURIComponent(result.accessUntil)}&plan=${encodeURIComponent(result.planName)}`,
  )
}
