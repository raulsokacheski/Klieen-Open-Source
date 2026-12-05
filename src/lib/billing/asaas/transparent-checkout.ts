'use server'

import { headers } from 'next/headers'
import { revalidatePath } from 'next/cache'
import { createAdminClient } from '@/lib/db-client/admin'
import { createClient } from '@/lib/db-client/server'
import { getUserBusiness } from '@/lib/actions/business'
import { PLAN_CATALOG, isPlanDowngrade, isPlanSlug, isPlanUpgrade } from '@/lib/plans/catalog'
import type { PlanSlug } from '@/lib/plans/types'
import {
  buildSubscriptionDescriptionWithBenefit,
  linkRedemptionToAsaasSubscription,
  loadAndValidatePromoCoupon,
  pickBestCheckoutBenefit,
  redeemPromoCoupon,
  activatePromoFreeMonthsPlan,
  resolveFreeMonthsCouponForCheckout,
  isFreeMonthsCouponWin,
} from '@/lib/billing/promo-coupons'
import {
  buildAsaasExternalReference,
  isAsaasBillablePlan,
  parseAsaasExternalReference,
  type AsaasRecurringBillingType,
} from '@/lib/billing/asaas/constants'
import { digitsOnly, isValidCNPJDigits, isValidCPFDigits } from '@/lib/validation/br-tax-id'
import {
  createAsaasPayment,
  createAsaasPaymentWithCreditCard,
  createAsaasSubscription,
  createAsaasSubscriptionWithCreditCard,
  getAsaasConfig,
  getAsaasSubscription,
  isAsaasRemovedCustomerError,
  subscriptionHasConfirmedPayment,
  type AsaasCreditCardHolderPayload,
  type AsaasCreditCardPayload,
  type AsaasPixQrCodeData,
} from '@/lib/billing/asaas/client'
import {
  ensureAsaasCustomerForBusiness,
  type AsaasBillingCustomerInput,
} from '@/lib/billing/asaas/customer'
import { validateCardExpiry } from '@/lib/billing/card-expiry'
import { resolveAsaasBillingMobilePhone } from '@/lib/phone/validate-asaas-billing-phone'
import {
  acquireCheckoutLock,
  cleanupOrphanCheckoutSubscriptions,
  recordCheckoutIntent,
  releaseCheckoutLock,
  resolvePendingCheckoutIntent,
} from '@/lib/billing/asaas/checkout-guard'
import { removePreviousAsaasSubscription, resolvePixCheckoutResult } from '@/lib/billing/asaas/checkout-reuse'
import { tryFinalizeSandboxCreditCardCheckout } from '@/lib/billing/asaas/sandbox-credit-card'
import {
  resolveAsaasRecurringBillingTypeForCustomer,
  syncAsaasSubscriptionBillingTypeFromPayment,
} from '@/lib/billing/asaas/subscription-billing-type'
import {
  buildUpgradeProrationPaymentDescription,
  buildUpgradeRenewalSubscriptionDescription,
  calculateUpgradeProration,
  formatTodaySaoPaulo,
  resolvePlanMonthlyPriceBrl,
  type UpgradeProrationResult,
} from '@/lib/billing/asaas/proration'
import { resolveBillingCycleFieldsFromPeriod } from '@/lib/billing/asaas/billing-cycle-anchor'
import { resolveUpgradeProrationForSubscription } from '@/lib/billing/asaas/upgrade-proration-context'
import {
  resolveCurrentPlanSlugForBillingChange,
  shouldPreserveSubscriptionIdForUpgradeReplace,
} from '@/lib/billing/asaas/upgrade-proration-logic'
import { withKlieenBillingMerchant } from '@/lib/billing/klieen-billing-disclosure'
import {
  expireAsaasPendingCheckoutIfNeeded,
  markAsaasCheckoutStarted,
} from '@/lib/billing/asaas/payment-expiry'
import { mapAsaasBillingError } from '@/lib/billing/asaas/error-messages'

export type TransparentCheckoutCustomerInput = {
  nome: string
  cpf: string
  telefone: string
  cep: string
  numero: string
  rua: string
  bairro: string
  cidade: string
  estado: string
  complemento?: string
}

export type TransparentCheckoutCardInput = {
  cardNumber: string
  cardName: string
  cardExpiry: string
  cardCvv: string
}

export type TransparentCheckoutResult =
  | { error: string; errorStep?: 1 | 2 | 3 }
  | { success: true; kind: 'credit_card' }
  | { success: true; kind: 'pix'; pix: AsaasPixQrCodeData; paymentUrl?: string | null }
  | { success: true; kind: 'free_period'; expiresAt: string }

function checkoutError(raw: string, fallback: string): Extract<TransparentCheckoutResult, { error: string }> {
  const mapped = mapAsaasBillingError(raw, fallback)
  return mapped.checkoutStep
    ? { error: mapped.message, errorStep: mapped.checkoutStep }
    : { error: mapped.message }
}

function validateTaxId(raw: string): { ok: true; digits: string } | { error: string } {
  const digits = digitsOnly(raw)
  if (!digits) return { error: 'Informe um CPF ou CNPJ válido.' }
  if (digits.length === 11 && isValidCPFDigits(digits)) return { ok: true, digits }
  if (digits.length === 14 && isValidCNPJDigits(digits)) return { ok: true, digits }
  return { error: 'CPF ou CNPJ inválido.' }
}

type CheckoutBusinessRow = NonNullable<Awaited<ReturnType<typeof getUserBusiness>>>

async function resolveCheckoutBusiness(
  businessId?: string | null,
): Promise<{ business: CheckoutBusinessRow } | { error: string }> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return { error: 'Faça login para concluir a assinatura.' }
  }

  const trimmed = businessId?.trim()
  if (trimmed) {
    const { data: business } = await supabase
      .from('businesses')
      .select('*')
      .eq('id', trimmed)
      .eq('user_id', user.id)
      .maybeSingle()
    if (!business) {
      return { error: 'Sem permissão para este negócio.' }
    }
    return { business }
  }

  const business = await getUserBusiness()
  if (!business) {
    return { error: 'Cadastre um negócio antes de assinar um plano.' }
  }
  return { business }
}

function parseStoredPlanSlug(rawPlan: unknown): PlanSlug | null {
  const planRow = Array.isArray(rawPlan) ? rawPlan[0] : rawPlan
  if (!planRow || typeof planRow !== 'object') return null
  const slug = (planRow as { slug?: string }).slug
  return slug && isPlanSlug(slug) ? slug : null
}

async function getClientRemoteIp(): Promise<string> {
  const h = await headers()
  const forwarded = h.get('x-forwarded-for')?.split(',')[0]?.trim()
  const realIp = h.get('x-real-ip')?.trim()
  return forwarded || realIp || '127.0.0.1'
}

function parseCardExpiry(raw: string): { month: string; year: string } | null {
  const parsed = validateCardExpiry(raw)
  if ('error' in parsed) return null
  return { month: parsed.month, year: parsed.year }
}

function buildCreditCardPayload(input: TransparentCheckoutCardInput): AsaasCreditCardPayload | null {
  const expiry = parseCardExpiry(input.cardExpiry)
  const number = digitsOnly(input.cardNumber)
  const ccv = input.cardCvv.replace(/\D/g, '')
  const holderName = input.cardName.trim()
  if (!expiry || number.length < 16 || ccv.length < 3 || !holderName) return null
  return {
    holderName,
    number,
    expiryMonth: expiry.month,
    expiryYear: expiry.year,
    ccv,
  }
}

function buildHolderInfo(input: {
  name: string
  email: string
  mobilePhone: string
  cpfCnpj: string
  postalCode: string
  addressNumber: string
  addressComplement?: string
}): AsaasCreditCardHolderPayload {
  return {
    name: input.name.trim(),
    email: input.email.trim(),
    cpfCnpj: input.cpfCnpj,
    postalCode: input.postalCode,
    addressNumber: input.addressNumber,
    mobilePhone: input.mobilePhone,
    ...(input.addressComplement?.trim()
      ? { addressComplement: input.addressComplement.trim() }
      : {}),
  }
}

function resolveCheckoutAddress(customer: TransparentCheckoutCustomerInput):
  | {
      ok: true
      postalCode: string
      addressNumber: string
      rua: string
      bairro: string
      cidade: string
      estado: string
      complemento: string
    }
  | { error: string } {
  const postalCode = digitsOnly(customer.cep)
  const addressNumber = customer.numero.trim()
  const rua = customer.rua.trim()
  const bairro = customer.bairro.trim()
  const cidade = customer.cidade.trim()
  const estado = customer.estado.trim().toUpperCase().slice(0, 2)
  const complemento = customer.complemento?.trim() ?? ''

  if (postalCode.length !== 8) {
    return { error: 'Informe um CEP válido (8 dígitos) para cobrança.' }
  }
  if (!addressNumber) return { error: 'Informe o número do endereço de cobrança.' }
  if (!rua) return { error: 'Informe o logradouro do endereço de cobrança.' }
  if (!bairro) return { error: 'Informe o bairro do endereço de cobrança.' }
  if (!cidade) return { error: 'Informe a cidade do endereço de cobrança.' }
  if (!/^[A-Z]{2}$/.test(estado)) return { error: 'Informe o estado (UF) do endereço de cobrança.' }

  return {
    ok: true,
    postalCode,
    addressNumber,
    rua,
    bairro,
    cidade,
    estado,
    complemento,
  }
}

function toAsaasBillingCustomerInput(input: {
  paymentName: string
  accountEmail: string
  accountMobilePhone: string
  cpfCnpj: string
  address: {
    postalCode: string
    addressNumber: string
    rua: string
    bairro: string
    cidade: string
    estado: string
    complemento: string
  }
}): AsaasBillingCustomerInput {
  return {
    name: input.paymentName,
    email: input.accountEmail,
    cpfCnpj: input.cpfCnpj,
    mobilePhone: input.accountMobilePhone,
    address: {
      postalCode: input.address.postalCode,
      address: input.address.rua,
      addressNumber: input.address.addressNumber,
      complement: input.address.complemento || undefined,
      province: input.address.bairro,
      state: input.address.estado,
    },
  }
}

function resolveCheckoutBillingPhone(raw: string): { ok: true; mobilePhone: string } | { error: string } {
  return resolveAsaasBillingMobilePhone(raw)
}

function pickPaymentUrl(payment: { invoiceUrl?: string; bankSlipUrl?: string }): string | null {
  return payment.invoiceUrl ?? payment.bankSlipUrl ?? null
}

function defaultSubscriptionNextDueDate(): string {
  return formatTodaySaoPaulo()
}

async function finishCreditCardSubscriptionCheckout(input: {
  businessId: string
  planSlug: PlanSlug
  billingCustomerId: string
  subscriptionId: string
  extraPaymentIds?: string[]
}): Promise<{ success: true; kind: 'credit_card' }> {
  await recordCheckoutIntent(input.businessId, input.planSlug, 'CREDIT_CARD', input.subscriptionId)
  await tryFinalizeSandboxCreditCardCheckout({
    businessId: input.businessId,
    planSlug: input.planSlug,
    asaasCustomerId: input.billingCustomerId,
    subscriptionId: input.subscriptionId,
    extraPaymentIds: input.extraPaymentIds,
  })
  revalidatePath('/settings/plano')
  revalidatePath('/planos')
  return { success: true, kind: 'credit_card' }
}

async function finishPixSubscriptionCheckout(input: {
  businessId: string
  planSlug: PlanSlug
  subscription: { id: string; invoiceUrl?: string }
  previousSubscriptionId: string | null
  admin: ReturnType<typeof createAdminClient>
  onSubscriptionLinked?: (subscriptionId: string) => Promise<void>
}): Promise<TransparentCheckoutResult> {
  await input.admin
    .from('business_subscriptions')
    .update({ asaas_subscription_id: input.subscription.id })
    .eq('business_id', input.businessId)

  if (input.onSubscriptionLinked) {
    await input.onSubscriptionLinked(input.subscription.id)
  }

  if (input.previousSubscriptionId && input.previousSubscriptionId !== input.subscription.id) {
    const removeError = await removePreviousAsaasSubscription(input.previousSubscriptionId)
    if (removeError) return removeError
  }

  const resolved = await resolvePixCheckoutResult({ subscriptionId: input.subscription.id })
  if ('error' in resolved) return resolved

  await markAsaasCheckoutStarted(input.businessId)
  await recordCheckoutIntent(input.businessId, input.planSlug, 'PIX', input.subscription.id)
  revalidatePath('/settings/plano')
  revalidatePath('/planos')
  return { success: true, kind: 'pix', pix: resolved.pix, paymentUrl: resolved.paymentUrl ?? null }
}

export async function continuePendingPlanCheckout(
  planSlug: string,
  businessId?: string | null,
): Promise<TransparentCheckoutResult> {
  if (!isAsaasBillablePlan(planSlug.trim())) {
    return { error: 'Plano inválido.' }
  }

  const resolvedBusiness = await resolveCheckoutBusiness(businessId)
  if ('error' in resolvedBusiness) return { error: resolvedBusiness.error }
  const business = resolvedBusiness.business

  const intent = await resolvePendingCheckoutIntent({
    businessId: business.id,
    planSlug: planSlug.trim() as PlanSlug,
    requestedMethod: 'PIX',
  })

  if (intent.action === 'reuse' && intent.paymentMethod === 'PIX') {
    let pix = intent.pix
    if (!pix) {
      const resolved = await resolvePixCheckoutResult({ subscriptionId: intent.subscriptionId })
      if ('error' in resolved) return { error: resolved.error }
      pix = resolved.pix
    }
    const isRenewal = await subscriptionHasConfirmedPayment(intent.subscriptionId)
    if (!isRenewal) {
      await markAsaasCheckoutStarted(business.id)
    }
    return {
      success: true,
      kind: 'pix',
      pix,
      paymentUrl: intent.paymentUrl ?? null,
    }
  }

  if (intent.action === 'blocked') return { error: intent.message }
  return { error: 'Nenhum pagamento pendente encontrado para este plano.' }
}

/** Ativa cupom de meses grátis sem cobrança Asaas — plano fica ativo até expires_at. */
export async function submitFreeMonthsCouponActivation(input: {
  planSlug: string
  couponCode: string
  businessId?: string | null
}): Promise<TransparentCheckoutResult> {
  const planSlugRaw = input.planSlug.trim()
  if (!isAsaasBillablePlan(planSlugRaw)) {
    return { error: 'Este plano não está disponível para ativação.' }
  }
  const planSlug = planSlugRaw as PlanSlug

  const couponCode = input.couponCode.trim()
  if (!couponCode) {
    return { error: 'Informe um cupom de meses grátis.' }
  }

  const resolvedBusiness = await resolveCheckoutBusiness(input.businessId)
  if ('error' in resolvedBusiness) return { error: resolvedBusiness.error }
  const business = resolvedBusiness.business

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return { error: 'Faça login para ativar o cupom.' }
  }

  const admin = createAdminClient()

  const resolved = await resolveFreeMonthsCouponForCheckout({
    admin,
    code: couponCode,
    planSlug,
    businessId: business.id,
  })

  if ('error' in resolved) return { error: resolved.error }

  const lock = await acquireCheckoutLock(business.id)
  if ('error' in lock) return { error: lock.error }

  try {
    const activated = await activatePromoFreeMonthsPlan({
      admin,
      businessId: business.id,
      userId: user.id,
      planSlug,
      coupon: resolved.coupon,
    })

    if ('error' in activated) return { error: activated.error }

    revalidatePath('/settings/plano')
    revalidatePath('/settings/plano/historico')
    revalidatePath('/planos')
    revalidatePath(`/assinar/${planSlug}`)

    return { success: true, kind: 'free_period', expiresAt: activated.expiresAt }
  } finally {
    await releaseCheckoutLock(business.id)
  }
}

export async function submitTransparentPlanCheckout(input: {
  planSlug: string
  paymentMethod: AsaasRecurringBillingType
  customer: TransparentCheckoutCustomerInput
  creditCard?: TransparentCheckoutCardInput
  replacePendingCheckout?: boolean
  couponCode?: string
  businessId?: string | null
}): Promise<TransparentCheckoutResult> {
  if (!getAsaasConfig()) {
    return { error: 'Pagamentos online indisponíveis no momento. Tente novamente mais tarde.' }
  }

  const planSlugRaw = input.planSlug.trim()
  if (!isAsaasBillablePlan(planSlugRaw)) {
    return { error: 'Este plano não está disponível para assinatura online.' }
  }
  const planSlug = planSlugRaw

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return { error: 'Faça login para concluir a assinatura.' }
  }
  const userRecord = user

  const resolvedBusiness = await resolveCheckoutBusiness(input.businessId)
  if ('error' in resolvedBusiness) return { error: resolvedBusiness.error }
  const business = resolvedBusiness.business

  const admin = createAdminClient()
  const businessRow = business

  const paymentName = input.customer.nome.trim()
  if (!paymentName) return { error: 'Informe seu nome completo.' }

  const accountEmail = userRecord.email?.trim() ?? ''
  if (!accountEmail.includes('@')) {
    return {
      error: 'E-mail da conta indisponível. Atualize seu cadastro ou entre em contato com o suporte.',
    }
  }

  const billingPhone = resolveCheckoutBillingPhone(input.customer.telefone)
  if ('error' in billingPhone) return { error: billingPhone.error, errorStep: 1 }

  const cpfDigits = digitsOnly(input.customer.cpf)
  const businessTaxDigits = digitsOnly(String(businessRow.cnpj ?? ''))
  const taxId = validateTaxId(businessTaxDigits || cpfDigits)
  if ('error' in taxId) return { error: taxId.error, errorStep: 1 }
  const taxIdDigits = taxId.digits

  const resolvedAddress = resolveCheckoutAddress(input.customer)
  if ('error' in resolvedAddress) return { error: resolvedAddress.error, errorStep: 2 }

  const billingCustomer = toAsaasBillingCustomerInput({
    paymentName,
    accountEmail,
    accountMobilePhone: billingPhone.mobilePhone,
    cpfCnpj: taxIdDigits,
    address: resolvedAddress,
  })

  const { postalCode, addressNumber } = resolvedAddress

  if (input.paymentMethod === 'CREDIT_CARD') {
    if (!input.creditCard) return { error: 'Informe os dados do cartão de crédito.', errorStep: 3 }
    if (!buildCreditCardPayload(input.creditCard)) {
      return { error: 'Dados do cartão inválidos. Verifique número, validade e CVV.', errorStep: 3 }
    }
  }

  await expireAsaasPendingCheckoutIfNeeded(business.id)

  const lock = await acquireCheckoutLock(business.id)
  if ('error' in lock) return { error: lock.error }

  try {
  const planName = PLAN_CATALOG[planSlug].name
  const externalReference = buildAsaasExternalReference(business.id, planSlug)
  const remoteIp = await getClientRemoteIp()
  const couponCodeRaw = input.couponCode?.trim()

  const { data: sub } = await admin
    .from('business_subscriptions')
    .select(
      `
      asaas_customer_id,
      asaas_subscription_id,
      asaas_checkout_payment_method,
      billing_cycle_start,
      billing_cycle_end,
      plan:subscription_plans ( slug )
    `,
    )
    .eq('business_id', business.id)
    .maybeSingle()

  const storedPlanSlug = parseStoredPlanSlug(sub?.plan)

  if (storedPlanSlug && isPlanDowngrade(storedPlanSlug, planSlug)) {
    return {
      error: `Para reduzir para o plano ${PLAN_CATALOG[planSlug].name}, confirme a alteração na página de checkout. Não há cobrança imediata — a mudança vale no fim do ciclo atual.`,
    }
  }

  const ensuredCustomer = await ensureAsaasCustomerForBusiness({
    businessId: business.id,
    customer: billingCustomer,
    storedCustomerId: sub?.asaas_customer_id ?? null,
    planSlug,
    admin,
  })
  if ('error' in ensuredCustomer) {
    return ensuredCustomer.errorStep
      ? { error: ensuredCustomer.error, errorStep: ensuredCustomer.errorStep }
      : { error: ensuredCustomer.error }
  }

  let billingCustomerId = ensuredCustomer.customerId

  const checkoutIntent = await resolvePendingCheckoutIntent({
    businessId: business.id,
    planSlug,
    requestedMethod: input.paymentMethod,
    replacePendingCheckout: input.replacePendingCheckout,
    customerId: billingCustomerId,
  })

  if (checkoutIntent.action === 'blocked') {
    return { error: checkoutIntent.message }
  }

  if (checkoutIntent.action === 'replace_required') {
    const currentLabel = checkoutIntent.currentMethod === 'PIX' ? 'Pix' : 'cartão'
    const requestedLabel = checkoutIntent.requestedMethod === 'PIX' ? 'Pix' : 'cartão'
    return {
      error: `Você já tem um pagamento pendente via ${currentLabel}. Confirme a troca para ${requestedLabel} para cancelar a cobrança anterior e continuar.`,
    }
  }

  if (checkoutIntent.action === 'reuse') {
    const isRenewal = await subscriptionHasConfirmedPayment(checkoutIntent.subscriptionId)
    if (!isRenewal) {
      await markAsaasCheckoutStarted(business.id)
    }
    await recordCheckoutIntent(
      business.id,
      planSlug,
      checkoutIntent.paymentMethod,
      checkoutIntent.subscriptionId,
    )
    if (checkoutIntent.paymentMethod === 'PIX') {
      let pix = checkoutIntent.pix
      if (!pix) {
        const resolved = await resolvePixCheckoutResult({
          subscriptionId: checkoutIntent.subscriptionId,
        })
        if ('error' in resolved) return { error: resolved.error }
        pix = resolved.pix
      }
      revalidatePath('/settings/plano')
      revalidatePath('/planos')
      return {
        success: true,
        kind: 'pix',
        pix,
        paymentUrl: checkoutIntent.paymentUrl ?? null,
      }
    }
    return {
      error: 'Há uma cobrança pendente deste plano. Acesse Configurações → Plano para concluir o pagamento.',
    }
  }

  let activeSubscriptionId = ensuredCustomer.replacedRemovedCustomer
    ? null
    : (sub?.asaas_subscription_id ?? null)

  if (input.replacePendingCheckout && checkoutIntent.action === 'create') {
    if (
      !shouldPreserveSubscriptionIdForUpgradeReplace({
        storedPlanSlug,
        targetPlanSlug: planSlug,
      })
    ) {
      activeSubscriptionId = null
    }
  }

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
      parsed && parsed.businessId === business.id ? parsed.planSlug : storedPlanSlug

    if (subscriptionUsable && parsed && parsed.businessId === business.id && parsed.planSlug === planSlug) {
      if (input.paymentMethod === 'CREDIT_CARD') {
        return { error: 'Este negócio já possui assinatura ativa deste plano.' }
      }
    }

    if (subscriptionUsable && currentPlanSlug && currentPlanSlug !== planSlug) {
      previousSubscriptionId = activeSubscriptionId

      parsedPlanSlugForChange =
        parsed && parsed.businessId === business.id ? parsed.planSlug : null
      const upgradeContext = await resolveUpgradeProrationForSubscription({
        businessId: business.id,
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

  if (
    !upgradeProration &&
    storedPlanSlug &&
    isPlanUpgrade(storedPlanSlug, planSlug) &&
    sub?.billing_cycle_start &&
    sub?.billing_cycle_end
  ) {
    const prorationFromDb = calculateUpgradeProration({
      fromPlanSlug: storedPlanSlug,
      toPlanSlug: planSlug,
      cycleStart: sub.billing_cycle_start,
      cycleEnd: sub.billing_cycle_end,
      sourcePlanPaidInCurrentCycle: true,
    })
    if (prorationFromDb) {
      upgradeProration = prorationFromDb
      renewalNextDueDate = sub.billing_cycle_end
      previousSubscriptionId = previousSubscriptionId ?? sub?.asaas_subscription_id ?? null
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

  const holderInfo = buildHolderInfo({
    name: paymentName,
    email: accountEmail,
    mobilePhone: billingPhone.mobilePhone,
    cpfCnpj: taxIdDigits,
    postalCode,
    addressNumber,
    addressComplement: resolvedAddress.complemento,
  })

  let monthlyValue: number
  let discount: number | undefined
  let subscriptionNextDueDate: string
  let subscriptionDescription: string
  let activeRedemptionId: string | null = null

  if (upgradeProration) {
    if (couponCodeRaw) {
      return { error: 'Cupons não se aplicam a upgrade proporcional de plano.' }
    }
    monthlyValue = resolvePlanMonthlyPriceBrl(planSlug)
    subscriptionNextDueDate = renewalNextDueDate ?? defaultSubscriptionNextDueDate()
    subscriptionDescription = withKlieenBillingMerchant(`KLIEEN ${planName} — ${businessRow.name}`)
  } else {
    let validatedCoupon = null
    if (couponCodeRaw) {
      const couponResult = await loadAndValidatePromoCoupon({
        admin,
        code: couponCodeRaw,
        planSlug,
        businessId: business.id,
      })
      if ('error' in couponResult) return { error: couponResult.message }
      validatedCoupon = couponResult.coupon
    }

    const benefit = pickBestCheckoutBenefit({
      planSlug,
      coupon: validatedCoupon,
    })

    if (isFreeMonthsCouponWin(benefit)) {
      return {
        error:
          'Este cupom concede meses grátis sem pagamento. Confirme a ativação na etapa final — não é necessário cartão ou Pix.',
      }
    }

    monthlyValue = benefit.effectiveMonthlyBrl
    discount = benefit.asaasDiscountPercent
    subscriptionNextDueDate = benefit.nextDueDate ?? defaultSubscriptionNextDueDate()
    subscriptionDescription = buildSubscriptionDescriptionWithBenefit({
      planName,
      businessName: businessRow.name,
      benefit,
    })

    if (benefit.source === 'coupon' && benefit.coupon) {
      const redeemed = await redeemPromoCoupon({
        admin,
        coupon: benefit.coupon,
        businessId: business.id,
        planSlug,
        userId: userRecord.id,
        fullMonthlyBrl: benefit.fullMonthlyBrl,
        effectiveMonthlyBrl: benefit.effectiveMonthlyBrl,
        benefitMonths: benefit.benefitMonths,
      })
      if ('error' in redeemed) return { error: redeemed.error }
      activeRedemptionId = redeemed.redemptionId
    }
  }

  async function attachRedemption(subscriptionId: string) {
    if (activeRedemptionId) {
      await linkRedemptionToAsaasSubscription(admin, activeRedemptionId, subscriptionId)
    }
  }

  async function createSubscriptionWithCustomerRecovery(
    createFn: (customerId: string) => Promise<
      | { id: string; invoiceUrl?: string; status?: string }
      | { error: string }
    >,
  ): Promise<{ id: string; invoiceUrl?: string; status?: string } | { error: string }> {
    let result = await createFn(billingCustomerId)
    if ('error' in result && isAsaasRemovedCustomerError(result.error)) {
      const recovered = await ensureAsaasCustomerForBusiness({
        businessId: business.id,
        customer: billingCustomer,
        storedCustomerId: billingCustomerId,
        planSlug,
        admin,
      })
      if ('error' in recovered) return recovered
      billingCustomerId = recovered.customerId
      activeSubscriptionId = null
      previousSubscriptionId = null
      result = await createFn(billingCustomerId)
    }
    return result
  }

  if (!previousSubscriptionId) {
    await cleanupOrphanCheckoutSubscriptions({
      businessId: business.id,
      planSlug,
      customerId: billingCustomerId,
      keepSubscriptionId: null,
    })
  }

  if (input.paymentMethod === 'CREDIT_CARD') {
    const creditCard = buildCreditCardPayload(input.creditCard!)

    if (upgradeProration && renewalNextDueDate) {
      const recurringBillingType = await resolveAsaasRecurringBillingTypeForCustomer({
        customerId: billingCustomerId,
        businessId: business.id,
        storedCheckoutPaymentMethod: sub?.asaas_checkout_payment_method,
      })

      const subscription = await createSubscriptionWithCustomerRecovery((customerId) =>
        createAsaasSubscription({
          customerId,
          value: monthlyValue,
          description: buildUpgradeRenewalSubscriptionDescription(upgradeProration!, businessRow.name),
          externalReference,
          nextDueDate: renewalNextDueDate,
          billingType: recurringBillingType,
        }),
      )

      if ('error' in subscription) return checkoutError(subscription.error, 'Não foi possível iniciar assinatura.')

      await syncAsaasSubscriptionBillingTypeFromPayment({
        subscriptionId: subscription.id,
        paymentBillingType: recurringBillingType,
      })

      await admin
        .from('business_subscriptions')
        .update({
          asaas_subscription_id: subscription.id,
          ...resolveBillingCycleFieldsFromPeriod({
            cycleStart: upgradeProration!.cycleStart,
            cycleEnd: upgradeProration!.cycleEnd,
          }),
        })
        .eq('business_id', business.id)

      const prorationPayment = await createAsaasPaymentWithCreditCard({
        customerId: billingCustomerId,
        value: upgradeProration.amountBrl,
        dueDate: formatTodaySaoPaulo(),
        description: buildUpgradeProrationPaymentDescription(upgradeProration, businessRow.name),
        externalReference,
        remoteIp,
        creditCard: creditCard!,
        creditCardHolderInfo: holderInfo,
      })

      if ('error' in prorationPayment) {
        return checkoutError(prorationPayment.error, 'Não foi possível gerar cobrança.')
      }

      if (previousSubscriptionId && previousSubscriptionId !== subscription.id) {
        const removeError = await removePreviousAsaasSubscription(previousSubscriptionId)
        if (removeError) return removeError
      }

      return finishCreditCardSubscriptionCheckout({
        businessId: business.id,
        planSlug,
        billingCustomerId,
        subscriptionId: subscription.id,
        extraPaymentIds: [prorationPayment.id],
      })
    }

    const subscription = await createSubscriptionWithCustomerRecovery((customerId) =>
      createAsaasSubscriptionWithCreditCard({
        customerId,
        value: monthlyValue,
        description: subscriptionDescription,
        externalReference,
        discountPercent: discount,
        nextDueDate: subscriptionNextDueDate,
        remoteIp,
        creditCard: creditCard!,
        creditCardHolderInfo: holderInfo,
      }),
    )

    if ('error' in subscription) return checkoutError(subscription.error, 'Não foi possível iniciar assinatura.')

    await admin
      .from('business_subscriptions')
      .update({ asaas_subscription_id: subscription.id })
      .eq('business_id', business.id)

    await attachRedemption(subscription.id)

    if (previousSubscriptionId && previousSubscriptionId !== subscription.id) {
      const removeError = await removePreviousAsaasSubscription(previousSubscriptionId)
      if (removeError) return removeError
    }

    return finishCreditCardSubscriptionCheckout({
      businessId: business.id,
      planSlug,
      billingCustomerId,
      subscriptionId: subscription.id,
    })
  }

  // PIX
  if (upgradeProration && renewalNextDueDate) {
    const subscription = await createSubscriptionWithCustomerRecovery((customerId) =>
      createAsaasSubscription({
        customerId,
        value: monthlyValue,
        description: buildUpgradeRenewalSubscriptionDescription(upgradeProration!, businessRow.name),
        externalReference,
        nextDueDate: renewalNextDueDate,
        billingType: 'PIX',
      }),
    )

    if ('error' in subscription) return checkoutError(subscription.error, 'Não foi possível iniciar assinatura.')

    await admin
      .from('business_subscriptions')
      .update({
        asaas_subscription_id: subscription.id,
        ...resolveBillingCycleFieldsFromPeriod({
          cycleStart: upgradeProration!.cycleStart,
          cycleEnd: upgradeProration!.cycleEnd,
        }),
      })
      .eq('business_id', business.id)

    const prorationPayment = await createAsaasPayment({
      customerId: billingCustomerId,
      value: upgradeProration.amountBrl,
      dueDate: formatTodaySaoPaulo(),
      description: buildUpgradeProrationPaymentDescription(upgradeProration, businessRow.name),
      externalReference,
      billingType: 'PIX',
    })

    if ('error' in prorationPayment) return { error: prorationPayment.error }

    if (previousSubscriptionId && previousSubscriptionId !== subscription.id) {
      const removeError = await removePreviousAsaasSubscription(previousSubscriptionId)
      if (removeError) return removeError
    }

    const resolved = await resolvePixCheckoutResult({
      paymentId: prorationPayment.id,
      subscriptionId: subscription.id,
    })
    if ('error' in resolved) {
      const checkoutUrl = pickPaymentUrl(prorationPayment)
      if (!checkoutUrl) return resolved
      await markAsaasCheckoutStarted(business.id)
      await recordCheckoutIntent(business.id, planSlug, 'PIX', subscription.id)
      revalidatePath('/settings/plano')
      revalidatePath('/planos')
      return {
        success: true,
        kind: 'pix',
        pix: { encodedImage: '', payload: '', expirationDate: null },
        paymentUrl: checkoutUrl,
      }
    }

    await markAsaasCheckoutStarted(business.id)
    await recordCheckoutIntent(business.id, planSlug, 'PIX', subscription.id)
    revalidatePath('/settings/plano')
    revalidatePath('/planos')
    return {
      success: true,
      kind: 'pix',
      pix: resolved.pix,
      paymentUrl: resolved.paymentUrl ?? pickPaymentUrl(prorationPayment),
    }
  }

  const subscription = await createSubscriptionWithCustomerRecovery((customerId) =>
    createAsaasSubscription({
      customerId,
      value: monthlyValue,
      description: subscriptionDescription,
      externalReference,
      discountPercent: discount,
      nextDueDate: subscriptionNextDueDate,
      billingType: 'PIX',
    }),
  )

  if ('error' in subscription) return checkoutError(subscription.error, 'Não foi possível iniciar assinatura.')

  return finishPixSubscriptionCheckout({
    businessId: business.id,
    planSlug,
    subscription,
    previousSubscriptionId,
    admin,
    onSubscriptionLinked: attachRedemption,
  })
  } finally {
    await releaseCheckoutLock(business.id)
  }
}
