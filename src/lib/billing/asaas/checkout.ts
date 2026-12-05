'use server'

import { redirect } from 'next/navigation'
import { createAdminClient } from '@/lib/db-client/admin'
import { createClient } from '@/lib/db-client/server'
import { getUserBusiness, ensureOwnedBusinessActive } from '@/lib/actions/business'
import { PLAN_CATALOG, isPlanSlug, isPlanDowngrade, isPlanUpgrade } from '@/lib/plans/catalog'
import type { PlanSlug } from '@/lib/plans/types'
import {
  buildAsaasExternalReference,
  isAsaasBillablePlan,
  isPlanAvailableForCheckout,
  parseAsaasCheckoutPaymentMethod,
  parseAsaasExternalReference,
  type AsaasRecurringBillingType,
} from '@/lib/billing/asaas/constants'
import {
  createAsaasPayment,
  createAsaasRecurringCheckoutSession,
  createAsaasSubscription,
  getAsaasSubscription,
  isAsaasRemovedCustomerError,
  waitForAsaasSubscriptionCheckoutUrl,
} from '@/lib/billing/asaas/client'
import { ensureAsaasCustomerForBusiness, resolveKlieenAccountPhone } from '@/lib/billing/asaas/customer'
import { canUseAsaasCheckoutSessionCallbacks } from '@/lib/billing/asaas/app-url'
import {
  buildUpgradeProrationPaymentDescription,
  buildUpgradeRenewalSubscriptionDescription,
  formatTodaySaoPaulo,
  resolvePlanMonthlyPriceBrl,
  type UpgradeProrationResult,
} from '@/lib/billing/asaas/proration'
import { resolveUpgradeProrationForSubscription } from '@/lib/billing/asaas/upgrade-proration-context'
import { resolveCurrentPlanSlugForBillingChange } from '@/lib/billing/asaas/upgrade-proration-logic'
import {
  expireAsaasPendingCheckoutIfNeeded,
  markAsaasCheckoutStarted,
} from '@/lib/billing/asaas/payment-expiry'
import {
  acquireCheckoutLock,
  cleanupOrphanCheckoutSubscriptions,
  recordCheckoutIntent,
  releaseCheckoutLock,
  resolvePendingCheckoutIntent,
} from '@/lib/billing/asaas/checkout-guard'
import { removePreviousAsaasSubscription } from '@/lib/billing/asaas/checkout-reuse'
import { withKlieenBillingMerchant } from '@/lib/billing/klieen-billing-disclosure'
import { digitsOnly, isValidCNPJDigits, isValidCPFDigits } from '@/lib/validation/br-tax-id'

export type CheckoutPlanResult = { error: string } | { checkoutUrl: string }

function validateBusinessTaxId(raw: string | null | undefined): { ok: true; digits: string } | { error: string } {
  const digits = digitsOnly(raw ?? '')
  if (!digits) {
    return {
      error:
        'Cadastre CPF ou CNPJ do negócio antes de assinar. Acesse Configurações → Cadastro do negócio.',
    }
  }
  if (digits.length === 11 && isValidCPFDigits(digits)) return { ok: true, digits }
  if (digits.length === 14 && isValidCNPJDigits(digits)) return { ok: true, digits }
  return {
    error: 'CPF ou CNPJ inválido no cadastro do negócio. Corrija em Configurações → Cadastro.',
  }
}

function parseStoredPlanSlug(rawPlan: unknown): PlanSlug | null {
  const planRow = Array.isArray(rawPlan) ? rawPlan[0] : rawPlan
  if (!planRow || typeof planRow !== 'object') return null
  const slug = (planRow as { slug?: string }).slug
  return slug && isPlanSlug(slug) ? slug : null
}

function pickPaymentUrl(payment: { invoiceUrl?: string; bankSlipUrl?: string }): string | null {
  return payment.invoiceUrl ?? payment.bankSlipUrl ?? null
}

function defaultSubscriptionNextDueDate(): string {
  return formatTodaySaoPaulo()
}

function buildCheckoutCustomerData(input: {
  businessName: string
  userEmail: string | null | undefined
  cpfCnpj: string
}) {
  return {
    name: input.businessName,
    email: input.userEmail ?? '',
    cpfCnpj: input.cpfCnpj,
  }
}

async function finishSubscriptionInvoiceCheckout(input: {
  businessId: string
  planSlug: PlanSlug
  paymentMethod: AsaasRecurringBillingType
  subscription: { id: string; invoiceUrl?: string }
  previousSubscriptionId: string | null
  admin: ReturnType<typeof createAdminClient>
}): Promise<CheckoutPlanResult> {
  await input.admin
    .from('business_subscriptions')
    .update({ asaas_subscription_id: input.subscription.id })
    .eq('business_id', input.businessId)

  if (input.previousSubscriptionId && input.previousSubscriptionId !== input.subscription.id) {
    const removeError = await removePreviousAsaasSubscription(input.previousSubscriptionId)
    if (removeError) return removeError
  }

  const url =
    input.subscription.invoiceUrl ??
    (await waitForAsaasSubscriptionCheckoutUrl(input.subscription.id, { isCheckoutFlow: true }))
  if (!url) {
    return {
      error:
        'Assinatura criada, mas link de pagamento indisponível. Aguarde alguns segundos e tente novamente.',
    }
  }

  await markAsaasCheckoutStarted(input.businessId)
  await recordCheckoutIntent(
    input.businessId,
    input.planSlug,
    input.paymentMethod,
    input.subscription.id,
  )
  return { checkoutUrl: url }
}

export async function startPlanCheckout(
  businessId: string,
  planSlug: PlanSlug,
  paymentMethod: AsaasRecurringBillingType = 'CREDIT_CARD',
): Promise<CheckoutPlanResult> {
  if (!isAsaasBillablePlan(planSlug)) {
    return { error: 'Este plano não está disponível para assinatura online.' }
  }
  if (!isPlanAvailableForCheckout(planSlug)) {
    return { error: 'Este plano não está mais disponível para novas assinaturas. Escolha o plano Pro.' }
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'Sessão expirada.' }

  const userRecord = user

  const admin = createAdminClient()
  const { data: business } = await admin
    .from('businesses')
    .select(
      'id, name, user_id, cnpj, phone, whatsapp, zip_code, street, number, neighborhood, city, state, complement',
    )
    .eq('id', businessId)
    .maybeSingle()

  if (!business || business.user_id !== userRecord.id) {
    return { error: 'Sem permissão para este negócio.' }
  }

  const businessRow = business

  const taxId = validateBusinessTaxId(businessRow.cnpj)
  if ('error' in taxId) return { error: taxId.error }
  const taxIdDigits = taxId.digits

  await expireAsaasPendingCheckoutIfNeeded(businessId)

  const lock = await acquireCheckoutLock(businessId)
  if ('error' in lock) return { error: lock.error }

  try {
  const monthlyValue = resolvePlanMonthlyPriceBrl(planSlug)
  const planName = PLAN_CATALOG[planSlug].name
  const externalReference = buildAsaasExternalReference(businessId, planSlug)

  const { data: sub } = await admin
    .from('business_subscriptions')
    .select(
      `
      asaas_customer_id,
      asaas_subscription_id,
      billing_cycle_start,
      billing_cycle_end,
      plan:subscription_plans ( slug )
    `,
    )
    .eq('business_id', businessId)
    .maybeSingle()

  const storedPlanSlug = parseStoredPlanSlug(sub?.plan)

  if (storedPlanSlug && isPlanDowngrade(storedPlanSlug, planSlug)) {
    return {
      error: `Para reduzir para o plano ${PLAN_CATALOG[planSlug].name}, confirme em /assinar/${planSlug}. Não há cobrança imediata — a mudança vale no fim do ciclo atual.`,
    }
  }

  const accountEmail = userRecord.email?.trim() ?? ''
  if (!accountEmail.includes('@')) {
    return { error: 'E-mail da conta indisponível. Atualize seu cadastro ou entre em contato com o suporte.' }
  }

  const { data: profileRow } = await admin
    .from('user_profiles')
    .select('phone')
    .eq('user_id', userRecord.id)
    .maybeSingle()

  const accountMobilePhone = resolveKlieenAccountPhone({
    businessPhone: businessRow.phone,
    businessWhatsapp: businessRow.whatsapp,
    profilePhone: profileRow?.phone,
  })
  if (!accountMobilePhone) {
    return { error: 'Cadastre um telefone no perfil do negócio antes de assinar.' }
  }

  const postalCode = digitsOnly(String(businessRow.zip_code ?? ''))
  if (postalCode.length !== 8) {
    return { error: 'Cadastre o endereço do negócio antes de assinar.' }
  }

  const legacyBillingCustomer = {
    name: businessRow.name,
    email: accountEmail,
    cpfCnpj: taxIdDigits,
    mobilePhone: accountMobilePhone,
    address: {
      postalCode,
      address: String(businessRow.street ?? '').trim(),
      addressNumber: String(businessRow.number ?? '').trim(),
      complement: String(businessRow.complement ?? '').trim() || undefined,
      province: String(businessRow.neighborhood ?? '').trim(),
      state: String(businessRow.state ?? '').trim().toUpperCase().slice(0, 2),
    },
  }

  const ensuredCustomer = await ensureAsaasCustomerForBusiness({
    businessId,
    customer: legacyBillingCustomer,
    storedCustomerId: sub?.asaas_customer_id ?? null,
    planSlug,
    admin,
  })
  if ('error' in ensuredCustomer) return { error: ensuredCustomer.error }

  let billingCustomerId = ensuredCustomer.customerId

  const checkoutIntent = await resolvePendingCheckoutIntent({
    businessId,
    planSlug,
    requestedMethod: paymentMethod,
    customerId: billingCustomerId,
  })

  if (checkoutIntent.action === 'blocked') {
    return { error: checkoutIntent.message }
  }

  if (checkoutIntent.action === 'replace_required') {
    const currentLabel = checkoutIntent.currentMethod === 'PIX' ? 'Pix' : 'cartão'
    const requestedLabel = checkoutIntent.requestedMethod === 'PIX' ? 'Pix' : 'cartão'
    return {
      error: `Você já tem um pagamento pendente via ${currentLabel}. Confirme a troca para ${requestedLabel} em /assinar/${planSlug}.`,
    }
  }

  if (checkoutIntent.action === 'reuse') {
    await markAsaasCheckoutStarted(businessId)
    await recordCheckoutIntent(
      businessId,
      planSlug,
      checkoutIntent.paymentMethod,
      checkoutIntent.subscriptionId,
    )
    const checkoutUrl =
      checkoutIntent.paymentUrl ??
      (await waitForAsaasSubscriptionCheckoutUrl(checkoutIntent.subscriptionId, {
        isCheckoutFlow: true,
      }))
    if (!checkoutUrl) {
      return {
        error:
          'Há uma cobrança pendente, mas o link ainda não está disponível. Aguarde alguns segundos e tente novamente.',
      }
    }
    return { checkoutUrl }
  }

  let activeSubscriptionId = ensuredCustomer.replacedRemovedCustomer
    ? null
    : (sub?.asaas_subscription_id ?? null)

  let previousSubscriptionId: string | null = null
  let upgradeProration: UpgradeProrationResult | null = null
  let renewalNextDueDate: string | undefined
  let parsedPlanSlugForChange: PlanSlug | null = null

  if (activeSubscriptionId) {
    const existing = await getAsaasSubscription(activeSubscriptionId)
    const parsed = parseAsaasExternalReference(existing?.externalReference)
    const subscriptionUsable =
      existing && !existing.deleted && existing.status !== 'INACTIVE' && existing.status !== 'EXPIRED'
    const currentPlanSlug =
      parsed?.businessId === businessId ? parsed.planSlug : storedPlanSlug

    if (subscriptionUsable && parsed?.businessId === businessId && parsed.planSlug === planSlug) {
      const checkoutUrl = await waitForAsaasSubscriptionCheckoutUrl(activeSubscriptionId, {
        isCheckoutFlow: true,
      })
      if (checkoutUrl) {
        await markAsaasCheckoutStarted(businessId)
        await recordCheckoutIntent(businessId, planSlug, paymentMethod, activeSubscriptionId)
        return { checkoutUrl }
      }
      return {
        error:
          'Há uma assinatura pendente deste plano, mas o link ainda não está disponível. Aguarde alguns segundos e tente novamente.',
      }
    }

    if (subscriptionUsable && currentPlanSlug && currentPlanSlug !== planSlug) {
      previousSubscriptionId = activeSubscriptionId

      parsedPlanSlugForChange =
        parsed?.businessId === businessId ? parsed.planSlug : null
      const upgradeContext = await resolveUpgradeProrationForSubscription({
        businessId,
        storedPlanSlug,
        parsedPlanSlug: parsedPlanSlugForChange,
        targetPlanSlug: planSlug,
        subscriptionId: activeSubscriptionId,
        asaasCustomerId: sub?.asaas_customer_id ?? null,
        billingCycleStart: sub?.billing_cycle_start ?? null,
        billingCycleEnd: sub?.billing_cycle_end ?? null,
      })
      if (upgradeContext) {
        upgradeProration = upgradeContext.proration
        renewalNextDueDate = upgradeContext.renewalNextDueDate
      }
    } else if (subscriptionUsable && !parsed) {
      previousSubscriptionId = activeSubscriptionId
    }
  }

  const currentPlanForUpgrade = resolveCurrentPlanSlugForBillingChange({
    storedPlanSlug,
    parsedPlanSlug: parsedPlanSlugForChange,
  })
  if (
    previousSubscriptionId &&
    currentPlanForUpgrade &&
    isPlanUpgrade(currentPlanForUpgrade, planSlug) &&
    !upgradeProration
  ) {
    return {
      error:
        'Não foi possível calcular o valor proporcional do upgrade. Conclua o pagamento pendente do plano atual em Configurações → Plano ou aguarde a confirmação do último pagamento.',
    }
  }

  async function createSubscriptionWithCustomerRecovery(
    input: Parameters<typeof createAsaasSubscription>[0],
  ): Promise<Awaited<ReturnType<typeof createAsaasSubscription>>> {
    let result = await createAsaasSubscription({ ...input, customerId: billingCustomerId })
    if ('error' in result && isAsaasRemovedCustomerError(result.error)) {
      const recovered = await ensureAsaasCustomerForBusiness({
        businessId,
        customer: legacyBillingCustomer,
        storedCustomerId: billingCustomerId,
        planSlug,
        admin,
      })
      if ('error' in recovered) return recovered
      billingCustomerId = recovered.customerId
      activeSubscriptionId = null
      previousSubscriptionId = null
      result = await createAsaasSubscription({
        ...input,
        customerId: billingCustomerId,
      })
    }
    return result
  }

  if (!previousSubscriptionId) {
    await cleanupOrphanCheckoutSubscriptions({
      businessId,
      planSlug,
      customerId: billingCustomerId,
      keepSubscriptionId: null,
    })
  }

  if (upgradeProration && renewalNextDueDate) {
    const subscription = await createSubscriptionWithCustomerRecovery({
      customerId: billingCustomerId,
      value: monthlyValue,
      description: buildUpgradeRenewalSubscriptionDescription(upgradeProration, businessRow.name),
      externalReference,
      nextDueDate: renewalNextDueDate,
      billingType: paymentMethod,
    })

    if ('error' in subscription) return { error: subscription.error }

    await admin
      .from('business_subscriptions')
      .update({ asaas_subscription_id: subscription.id })
      .eq('business_id', businessId)

    const prorationPayment = await createAsaasPayment({
      customerId: billingCustomerId,
      value: upgradeProration.amountBrl,
      dueDate: formatTodaySaoPaulo(),
      description: buildUpgradeProrationPaymentDescription(upgradeProration, businessRow.name),
      externalReference,
      billingType: paymentMethod,
    })

    if ('error' in prorationPayment) {
      return { error: prorationPayment.error }
    }

    if (previousSubscriptionId && previousSubscriptionId !== subscription.id) {
      const removeError = await removePreviousAsaasSubscription(previousSubscriptionId)
      if (removeError) return removeError
    }

    const checkoutUrl = pickPaymentUrl(prorationPayment)
    if (!checkoutUrl) {
      return {
        error:
          'Upgrade calculado, mas link de pagamento indisponível. Aguarde alguns segundos e tente novamente.',
      }
    }

    await markAsaasCheckoutStarted(businessId)
    await recordCheckoutIntent(businessId, planSlug, paymentMethod, subscription.id)
    return { checkoutUrl }
  }

  // Cartão: Checkout Asaas (RECURRENT + CREDIT_CARD) — só crédito, sem débito na tela.
  // Requer URL HTTPS pública (produção ou ASAAS_CHECKOUT_CALLBACK_BASE_URL com ngrok).
  if (paymentMethod === 'CREDIT_CARD' && canUseAsaasCheckoutSessionCallbacks()) {
    const checkoutSession = await createAsaasRecurringCheckoutSession({
      value: monthlyValue,
      itemName: `KLIEEN ${planName}`,
      itemDescription: withKlieenBillingMerchant(`Assinatura mensal KLIEEN ${planName} — ${businessRow.name}`),
      externalReference,
      nextDueDate: defaultSubscriptionNextDueDate(),
      customerData: {
        ...buildCheckoutCustomerData({
          businessName: businessRow.name,
          userEmail: accountEmail,
          cpfCnpj: taxIdDigits,
        }),
        phone: accountMobilePhone,
        address: legacyBillingCustomer.address.address,
        addressNumber: legacyBillingCustomer.address.addressNumber,
        complement: legacyBillingCustomer.address.complement,
        province: legacyBillingCustomer.address.province,
        postalCode: legacyBillingCustomer.address.postalCode,
      },
    })

    if ('error' in checkoutSession) return { error: checkoutSession.error }

    if (previousSubscriptionId) {
      const removeError = await removePreviousAsaasSubscription(previousSubscriptionId)
      if (removeError) return removeError
    }

    await markAsaasCheckoutStarted(businessId)
    return { checkoutUrl: checkoutSession.link }
  }

  if (paymentMethod === 'CREDIT_CARD' && !canUseAsaasCheckoutSessionCallbacks()) {
    return {
      error:
        'Cartão de crédito usa o checkout Asaas (somente crédito), que exige URL HTTPS pública. Configure NEXT_PUBLIC_APP_URL ou ASAAS_CHECKOUT_CALLBACK_BASE_URL (ex.: ngrok em dev), ou escolha PIX.',
    }
  }

  const subscription = await createSubscriptionWithCustomerRecovery({
    customerId: billingCustomerId,
    value: monthlyValue,
    description: withKlieenBillingMerchant(`KLIEEN ${planName} — ${businessRow.name}`),
    externalReference,
    billingType: paymentMethod,
  })

  if ('error' in subscription) return { error: subscription.error }

  return finishSubscriptionInvoiceCheckout({
    businessId,
    planSlug,
    paymentMethod,
    subscription,
    previousSubscriptionId,
    admin,
  })
  } finally {
    await releaseCheckoutLock(businessId)
  }
}

/** @deprecated Use startPlanCheckout(businessId, 'pro') */
export async function startProCheckout(businessId: string): Promise<CheckoutPlanResult> {
  return startPlanCheckout(businessId, 'pro')
}

function planCheckoutErrorPath(businessId: string | null, message: string): string {
  const params = new URLSearchParams({ error: message })
  if (businessId) params.set('businessId', businessId)
  return `/planos?${params.toString()}`
}

export async function startPlanCheckoutAction(formData: FormData): Promise<void> {
  const businessId = String(formData.get('business_id') ?? '')
  const planSlugRaw = String(formData.get('plan_slug') ?? 'pro')
  const active = await getUserBusiness()
  const targetId = businessId || active?.id
  if (!targetId) {
    redirect(planCheckoutErrorPath(null, 'Selecione um negócio para assinar.'))
  }

  const ensured = await ensureOwnedBusinessActive(targetId)
  if ('error' in ensured) {
    redirect(planCheckoutErrorPath(targetId, ensured.error))
  }

  const planSlug = isPlanAvailableForCheckout(planSlugRaw) ? planSlugRaw : 'pro'
  const paymentMethod = parseAsaasCheckoutPaymentMethod(String(formData.get('payment_method') ?? ''))
  const result = await startPlanCheckout(targetId, planSlug, paymentMethod)
  if ('error' in result) {
    redirect(planCheckoutErrorPath(targetId, result.error))
  }
  redirect(result.checkoutUrl)
}

/** @deprecated Use startPlanCheckoutAction */
export async function startProCheckoutAction(formData: FormData): Promise<void> {
  return startPlanCheckoutAction(formData)
}
