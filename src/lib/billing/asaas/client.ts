import 'server-only'

import { formatTodaySaoPaulo, inferCycleStartFromEnd } from '@/lib/billing/asaas/proration'
import { paymentRequiresManualPayAction } from '@/lib/billing/asaas/payment-visibility'
import {
  ASAAS_CHECKOUT_PAYMENT_DEADLINE_HOURS,
  ASAAS_CUSTOMER_GROUP_NAME,
  type AsaasRecurringBillingType,
} from '@/lib/billing/asaas/constants'
import { getAsaasCallbackBaseUrl } from '@/lib/billing/asaas/app-url'
import {
  formatAsaasBillingErrorForUser,
  toAsaasUserFacingError,
  type AsaasUserFacingError,
} from '@/lib/billing/asaas/error-messages'
import { formatAsaasMobilePhone } from '@/lib/phone/format-asaas-mobile-phone'

const DEFAULT_ASAAS_URL = 'https://api.asaas.com/v3'

/** PNG 1×1 mínimo exigido pelo checkout Asaas em `items[].imageBase64`. */
const KLIEEN_CHECKOUT_ITEM_IMAGE_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z5+RAAADhAJ/d4+OIwAAAABJRU5ErkJggg=='

export function getAsaasConfig(): { apiKey: string; baseUrl: string } | null {
  const apiKey = process.env.ASAAS_API_KEY?.trim()
  if (!apiKey) {
    if (process.env.NODE_ENV === 'development' && process.env.ASAAS_API_URL?.trim()) {
      // URL set but key empty: common when ASAAS_API_KEY starts with $ and .env lacks \$ escape
      console.warn(
        '[asaas] ASAAS_API_KEY vazia. Chaves Asaas começam com $ — use ASAAS_API_KEY=\\$aact_... no .env (barra antes do $).',
      )
    }
    return null
  }
  const baseUrl = (process.env.ASAAS_API_URL?.trim() || DEFAULT_ASAAS_URL).replace(/\/$/, '')
  return { apiKey, baseUrl }
}

export function isAsaasSandbox(): boolean {
  const cfg = getAsaasConfig()
  if (!cfg) return false
  return cfg.baseUrl.includes('sandbox')
}

export type AsaasCustomer = {
  id: string
  name: string
  email: string
}

export type AsaasPaymentLink = {
  id: string
  url: string
}

export type { AsaasUserFacingError } from '@/lib/billing/asaas/error-messages'

function formatAsaasErrorMessage(
  status: number,
  message: string,
  userFallback: string,
): string {
  return formatAsaasBillingErrorForUser(status, message, userFallback).message
}

function extractAsaasFetchErrorMessage(body: unknown, status: number): string {
  if (typeof body === 'object' && body && 'errors' in body) {
    const errors = (body as { errors: unknown }).errors
    if (Array.isArray(errors) && errors.length > 0) {
      return JSON.stringify(errors)
    }
  }
  if (Array.isArray(body) && body.length > 0) {
    return JSON.stringify(body)
  }
  if (typeof body === 'object' && body && ('code' in body || 'description' in body)) {
    return JSON.stringify([body])
  }
  if (typeof body === 'string' && body.trim()) {
    return body.trim()
  }
  return `Erro Asaas (${status})`
}

async function asaasFetch<T>(
  path: string,
  init?: RequestInit,
): Promise<{ ok: true; data: T } | { ok: false; status: number; message: string }> {
  const cfg = getAsaasConfig()
  if (!cfg) return { ok: false, status: 503, message: 'Pagamentos não configurados.' }

  const res = await fetch(`${cfg.baseUrl}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      'User-Agent': 'KLIEEN/1.0',
      access_token: cfg.apiKey,
      ...(init?.headers ?? {}),
    },
    cache: 'no-store',
  })

  const text = await res.text()
  let body: unknown = null
  try {
    body = text ? JSON.parse(text) : null
  } catch {
    body = text
  }

  if (!res.ok) {
    const msg = extractAsaasFetchErrorMessage(body, res.status)
    return { ok: false, status: res.status, message: msg }
  }

  return { ok: true, data: body as T }
}

export type AsaasCustomerAddressPayload = {
  postalCode: string
  address: string
  addressNumber: string
  complement?: string
  province: string
  state: string
}

export type AsaasCustomerPayload = {
  name: string
  email: string
  cpfCnpj: string
  mobilePhone: string
  address: AsaasCustomerAddressPayload
  externalReference: string
  notificationDisabled?: boolean
  groupName?: string
  groupNames?: string[]
  observations?: string
}

function resolvePayloadGroupNames(input: Pick<AsaasCustomerPayload, 'groupName' | 'groupNames'>): string[] {
  const fromList = (input.groupNames ?? []).map((group) => group.trim()).filter(Boolean)
  if (fromList.length > 0) return [...new Set(fromList)]
  const single = input.groupName?.trim()
  if (single) return [single]
  return [ASAAS_CUSTOMER_GROUP_NAME]
}

export { formatAsaasMobilePhone } from '@/lib/phone/format-asaas-mobile-phone'

function buildAsaasCustomerRequestBody(input: AsaasCustomerPayload): Record<string, unknown> {
  const mobilePhone = formatAsaasMobilePhone(input.mobilePhone)
  const body: Record<string, unknown> = {
    name: input.name.trim(),
    email: input.email.trim(),
    cpfCnpj: input.cpfCnpj,
    externalReference: input.externalReference,
    notificationDisabled: input.notificationDisabled ?? true,
    mobilePhone,
    postalCode: input.address.postalCode,
    address: input.address.address,
    addressNumber: input.address.addressNumber,
    province: input.address.province,
    state: input.address.state,
  }
  const complement = input.address.complement?.trim()
  if (complement) body.complement = complement
  const groupNames = resolvePayloadGroupNames(input)
  body.groupName = groupNames[0] ?? ASAAS_CUSTOMER_GROUP_NAME
  const observations = input.observations?.trim()
  if (observations) body.observations = observations
  return body
}

export async function createAsaasCustomer(
  input: AsaasCustomerPayload,
): Promise<{ id: string } | AsaasUserFacingError> {
  const res = await asaasFetch<{ id: string }>('/customers', {
    method: 'POST',
    body: JSON.stringify(buildAsaasCustomerRequestBody(input)),
  })

  if (!res.ok) {
    return toAsaasUserFacingError(
      res.status,
      res.message,
      'Não foi possível cadastrar seus dados de cobrança. Revise celular, CPF, e-mail e endereço.',
    )
  }
  return { id: res.data.id }
}

export type AsaasCustomerDetails = {
  id: string
  deleted: boolean
  name: string
  email: string
}

export async function getAsaasCustomer(customerId: string): Promise<AsaasCustomerDetails | null> {
  const res = await asaasFetch<{ id: string; deleted?: boolean; name?: string; email?: string }>(
    `/customers/${customerId}`,
  )
  if (!res.ok) return null
  return {
    id: res.data.id,
    deleted: Boolean(res.data.deleted),
    name: res.data.name?.trim() ?? '',
    email: res.data.email?.trim() ?? '',
  }
}

export async function updateAsaasCustomer(
  customerId: string,
  input: Omit<AsaasCustomerPayload, 'externalReference'>,
): Promise<{ ok: true } | AsaasUserFacingError> {
  const body = buildAsaasCustomerRequestBody({
    ...input,
    externalReference: '',
  })
  delete body.externalReference

  const res = await asaasFetch<{ id: string }>(`/customers/${customerId}`, {
    method: 'PUT',
    body: JSON.stringify(body),
  })

  if (!res.ok) {
    return toAsaasUserFacingError(
      res.status,
      res.message,
      'Não foi possível atualizar seus dados de cobrança. Revise celular, CPF, e-mail e endereço.',
    )
  }

  return { ok: true }
}

/**
 * Sincroniza grupos do cliente no Asaas.
 * A API expõe `groupName` singular; no painel é possível múltiplos grupos — aplicamos em ordem
 * (base `Klieen` → plano) para maximizar aderência ao cadastro manual.
 */
export async function applyAsaasCustomerGroupMemberships(
  customerId: string,
  groupNames: string[],
): Promise<void> {
  const trimmedId = customerId.trim()
  if (!trimmedId) return

  const unique = [...new Set(groupNames.map((group) => group.trim()).filter(Boolean))]
  if (unique.length <= 1) return

  for (const groupName of unique) {
    const res = await asaasFetch<{ id: string }>(`/customers/${encodeURIComponent(trimmedId)}`, {
      method: 'PUT',
      body: JSON.stringify({ groupName }),
    })
    if (!res.ok && process.env.NODE_ENV === 'development') {
      console.warn(`[asaas] customer group sync "${groupName}": ${res.message}`)
    }
  }
}

export function isAsaasRemovedCustomerError(message: string): boolean {
  const normalized = message.toLowerCase()
  return normalized.includes('cliente removido') || normalized.includes('removed customer')
}

export async function createAsaasSubscription(input: {
  customerId: string
  value: number
  description: string
  externalReference: string
  discountPercent?: number
  nextDueDate?: string
  billingType?: AsaasRecurringBillingType
}): Promise<{ id: string; invoiceUrl?: string } | { error: string }> {
  const defaultDueStr = formatTodaySaoPaulo()
  const dueStr = input.nextDueDate?.trim() || defaultDueStr

  const body: Record<string, unknown> = {
    customer: input.customerId,
    billingType: input.billingType ?? 'UNDEFINED',
    value: input.value,
    nextDueDate: dueStr,
    cycle: 'MONTHLY',
    description: input.description,
    externalReference: input.externalReference,
  }

  if (input.discountPercent && input.discountPercent > 0) {
    body.discount = {
      value: input.discountPercent,
      dueDateLimitDays: 0,
      type: 'PERCENTAGE',
    }
  }

  const res = await asaasFetch<{ id: string; invoiceUrl?: string }>('/subscriptions', {
    method: 'POST',
    body: JSON.stringify(body),
  })

  if (!res.ok) {
    return { error: formatAsaasErrorMessage(res.status, res.message, 'Não foi possível iniciar assinatura.') }
  }
  return { id: res.data.id, invoiceUrl: res.data.invoiceUrl }
}

export type AsaasCreditCardPayload = {
  holderName: string
  number: string
  expiryMonth: string
  expiryYear: string
  ccv: string
}

export type AsaasCreditCardHolderPayload = {
  name: string
  email: string
  cpfCnpj: string
  postalCode: string
  addressNumber: string
  mobilePhone: string
  phone?: string
  addressComplement?: string
}

function buildSubscriptionBodyBase(input: {
  customerId: string
  value: number
  description: string
  externalReference: string
  discountPercent?: number
  nextDueDate?: string
  billingType?: AsaasRecurringBillingType
}): Record<string, unknown> {
  const defaultDueStr = formatTodaySaoPaulo()
  const dueStr = input.nextDueDate?.trim() || defaultDueStr

  const body: Record<string, unknown> = {
    customer: input.customerId,
    billingType: input.billingType ?? 'CREDIT_CARD',
    value: input.value,
    nextDueDate: dueStr,
    cycle: 'MONTHLY',
    description: input.description,
    externalReference: input.externalReference,
  }

  if (input.discountPercent && input.discountPercent > 0) {
    body.discount = {
      value: input.discountPercent,
      dueDateLimitDays: 0,
      type: 'PERCENTAGE',
    }
  }

  return body
}

export async function createAsaasSubscriptionWithCreditCard(input: {
  customerId: string
  value: number
  description: string
  externalReference: string
  discountPercent?: number
  nextDueDate?: string
  remoteIp: string
  creditCard: AsaasCreditCardPayload
  creditCardHolderInfo: AsaasCreditCardHolderPayload
}): Promise<{ id: string; status?: string } | { error: string }> {
  const body = {
    ...buildSubscriptionBodyBase({
      customerId: input.customerId,
      value: input.value,
      description: input.description,
      externalReference: input.externalReference,
      discountPercent: input.discountPercent,
      nextDueDate: input.nextDueDate,
      billingType: 'CREDIT_CARD',
    }),
    creditCard: input.creditCard,
    creditCardHolderInfo: input.creditCardHolderInfo,
    remoteIp: input.remoteIp,
  }

  const res = await asaasFetch<{ id: string; status?: string }>('/subscriptions/', {
    method: 'POST',
    body: JSON.stringify(body),
  })

  if (!res.ok) {
    return {
      error: formatAsaasErrorMessage(
        res.status,
        res.message,
        'Não foi possível processar o cartão. Verifique os dados e tente novamente.',
      ),
    }
  }

  return { id: res.data.id, status: res.data.status }
}

export async function createAsaasPaymentWithCreditCard(input: {
  customerId: string
  value: number
  dueDate: string
  description: string
  externalReference: string
  remoteIp: string
  creditCard: AsaasCreditCardPayload
  creditCardHolderInfo: AsaasCreditCardHolderPayload
}): Promise<{ id: string; status?: string } | { error: string }> {
  const res = await asaasFetch<{ id: string; status?: string }>('/payments', {
    method: 'POST',
    body: JSON.stringify({
      customer: input.customerId,
      billingType: 'CREDIT_CARD',
      value: input.value,
      dueDate: input.dueDate,
      description: input.description,
      externalReference: input.externalReference,
      creditCard: input.creditCard,
      creditCardHolderInfo: input.creditCardHolderInfo,
      remoteIp: input.remoteIp,
    }),
  })

  if (!res.ok) {
    return {
      error: formatAsaasErrorMessage(
        res.status,
        res.message,
        'Não foi possível processar o pagamento proporcional. Verifique o cartão e tente novamente.',
      ),
    }
  }

  return { id: res.data.id, status: res.data.status }
}

export async function updateAsaasSubscriptionBillingType(
  subscriptionId: string,
  billingType: AsaasRecurringBillingType,
  options?: { updatePendingPayments?: boolean },
): Promise<{ ok: true } | { error: string }> {
  const res = await asaasFetch<{ id: string }>(`/subscriptions/${subscriptionId}`, {
    method: 'PUT',
    body: JSON.stringify({
      billingType,
      updatePendingPayments: options?.updatePendingPayments ?? true,
    }),
  })

  if (!res.ok) {
    return {
      error: formatAsaasErrorMessage(
        res.status,
        res.message,
        'Não foi possível atualizar a forma de pagamento da assinatura.',
      ),
    }
  }

  return { ok: true }
}

export async function updateAsaasSubscriptionValue(
  subscriptionId: string,
  value: number,
  options?: { updatePendingPayments?: boolean },
): Promise<{ ok: true } | { error: string }> {
  const res = await asaasFetch<{ id: string }>(`/subscriptions/${subscriptionId}`, {
    method: 'PUT',
    body: JSON.stringify({
      value,
      updatePendingPayments: options?.updatePendingPayments ?? true,
    }),
  })

  if (!res.ok) {
    return {
      error: formatAsaasErrorMessage(
        res.status,
        res.message,
        'Não foi possível atualizar o valor da assinatura.',
      ),
    }
  }

  return { ok: true }
}

function buildAsaasCheckoutCallbackUrls(): {
  successUrl: string
  cancelUrl: string
  expiredUrl: string
} {
  const base = getAsaasCallbackBaseUrl()
  const planPath = `${base}/settings/plano`
  return {
    successUrl: `${planPath}?checkout=success`,
    cancelUrl: `${planPath}?checkout=cancel`,
    expiredUrl: `${planPath}?checkout=expired`,
  }
}

function truncateCheckoutText(value: string, maxLength: number): string {
  const trimmed = value.trim()
  if (trimmed.length <= maxLength) return trimmed
  return trimmed.slice(0, maxLength)
}

export async function createAsaasRecurringCheckoutSession(input: {
  value: number
  itemName: string
  itemDescription: string
  externalReference: string
  nextDueDate: string
  customerData: {
    name: string
    email: string
    cpfCnpj: string
    phone?: string
    address?: string
    addressNumber?: string
    complement?: string
    province?: string
    postalCode?: string
  }
}): Promise<{ id: string; link: string } | { error: string }> {
  const minutesToExpire = Math.min(
    1440,
    Math.max(10, ASAAS_CHECKOUT_PAYMENT_DEADLINE_HOURS * 60),
  )

  const customerData: Record<string, string> = {
    name: input.customerData.name,
    email: input.customerData.email,
    cpfCnpj: input.customerData.cpfCnpj,
  }
  if (input.customerData.phone?.trim()) customerData.phone = input.customerData.phone.trim()
  if (input.customerData.address?.trim()) customerData.address = input.customerData.address.trim()
  if (input.customerData.addressNumber?.trim()) {
    customerData.addressNumber = input.customerData.addressNumber.trim()
  }
  if (input.customerData.complement?.trim()) customerData.complement = input.customerData.complement.trim()
  if (input.customerData.province?.trim()) customerData.province = input.customerData.province.trim()
  if (input.customerData.postalCode?.trim()) customerData.postalCode = input.customerData.postalCode.trim()

  const res = await asaasFetch<{ id: string; link: string }>('/checkouts', {
    method: 'POST',
    body: JSON.stringify({
      // Asaas: checkout RECURRENT aceita apenas cartão de crédito.
      billingTypes: ['CREDIT_CARD'],
      chargeTypes: ['RECURRENT'],
      minutesToExpire,
      externalReference: input.externalReference,
      callback: buildAsaasCheckoutCallbackUrls(),
      items: [
        {
          name: truncateCheckoutText(input.itemName, 30),
          description: truncateCheckoutText(input.itemDescription, 150),
          quantity: 1,
          value: input.value,
          imageBase64: KLIEEN_CHECKOUT_ITEM_IMAGE_BASE64,
        },
      ],
      customerData,
      subscription: {
        cycle: 'MONTHLY',
        nextDueDate: input.nextDueDate,
      },
    }),
  })

  if (!res.ok) {
    return {
      error: formatAsaasErrorMessage(
        res.status,
        res.message,
        'Não foi possível iniciar checkout de assinatura.',
      ),
    }
  }

  if (!res.data.link?.trim()) {
    return { error: 'Checkout criado, mas link indisponível. Tente novamente.' }
  }

  return { id: res.data.id, link: res.data.link }
}

export async function createAsaasDetachedCheckoutSession(input: {
  value: number
  itemName: string
  itemDescription: string
  externalReference: string
  billingType: AsaasRecurringBillingType
  customerData: {
    name: string
    email: string
    cpfCnpj: string
  }
}): Promise<{ id: string; link: string } | { error: string }> {
  const minutesToExpire = Math.min(
    1440,
    Math.max(10, ASAAS_CHECKOUT_PAYMENT_DEADLINE_HOURS * 60),
  )

  const res = await asaasFetch<{ id: string; link: string }>('/checkouts', {
    method: 'POST',
    body: JSON.stringify({
      // Asaas: PIX exige chargeType DETACHED (um método por sessão).
      billingTypes: [input.billingType],
      chargeTypes: ['DETACHED'],
      minutesToExpire,
      externalReference: input.externalReference,
      callback: buildAsaasCheckoutCallbackUrls(),
      items: [
        {
          name: truncateCheckoutText(input.itemName, 30),
          description: truncateCheckoutText(input.itemDescription, 150),
          quantity: 1,
          value: input.value,
          imageBase64: KLIEEN_CHECKOUT_ITEM_IMAGE_BASE64,
        },
      ],
      customerData: {
        name: input.customerData.name,
        email: input.customerData.email,
        cpfCnpj: input.customerData.cpfCnpj,
      },
    }),
  })

  if (!res.ok) {
    return {
      error: formatAsaasErrorMessage(
        res.status,
        res.message,
        'Não foi possível iniciar checkout de pagamento.',
      ),
    }
  }

  if (!res.data.link?.trim()) {
    return { error: 'Checkout criado, mas link indisponível. Tente novamente.' }
  }

  return { id: res.data.id, link: res.data.link }
}

export type AsaasSubscriptionDetails = {
  id: string
  externalReference: string | null
  status: string | null
  deleted: boolean
  nextDueDate: string | null
  billingType: string | null
}

export type AsaasSubscriptionRecord = {
  id: string
  externalReference: string | null
  status: string | null
  deleted: boolean
  billingType: string | null
}

export async function listAsaasCustomerSubscriptions(
  customerId: string,
  limit = 20,
): Promise<AsaasSubscriptionRecord[]> {
  const res = await asaasFetch<{
    data: Array<{
      id: string
      externalReference?: string
      status?: string
      deleted?: boolean
      billingType?: string
    }>
  }>(`/subscriptions?customer=${encodeURIComponent(customerId)}&limit=${limit}&offset=0`)

  if (!res.ok) return []

  return (res.data.data ?? [])
    .filter((row) => row.id)
    .map((row) => ({
      id: row.id,
      externalReference: row.externalReference ?? null,
      status: row.status ?? null,
      deleted: Boolean(row.deleted),
      billingType: row.billingType ?? null,
    }))
}

export async function getAsaasSubscription(
  subscriptionId: string,
): Promise<AsaasSubscriptionDetails | null> {
  const res = await asaasFetch<{
    id: string
    externalReference?: string
    status?: string
    deleted?: boolean
    nextDueDate?: string
    billingType?: string
  }>(`/subscriptions/${subscriptionId}`)
  if (!res.ok) return null
  return {
    id: res.data.id,
    externalReference: res.data.externalReference ?? null,
    status: res.data.status ?? null,
    deleted: Boolean(res.data.deleted),
    nextDueDate: res.data.nextDueDate ?? null,
    billingType: res.data.billingType ?? null,
  }
}

export async function deleteAsaasSubscription(
  subscriptionId: string,
): Promise<{ ok: true } | { error: string }> {
  const res = await asaasFetch<{ deleted: boolean; id: string }>(
    `/subscriptions/${subscriptionId}`,
    { method: 'DELETE' },
  )
  if (!res.ok) {
    return {
      error: formatAsaasErrorMessage(res.status, res.message, 'Não foi possível cancelar a assinatura.'),
    }
  }
  return { ok: true }
}

export async function deleteAsaasPayment(
  paymentId: string,
): Promise<{ ok: true } | { error: string }> {
  const res = await asaasFetch<{ deleted: boolean; id: string }>(`/payments/${paymentId}`, {
    method: 'DELETE',
  })
  if (!res.ok) {
    return {
      error: formatAsaasErrorMessage(res.status, res.message, 'Não foi possível cancelar a cobrança.'),
    }
  }
  return { ok: true }
}

export async function listAsaasSubscriptionPaymentsByStatus(
  subscriptionId: string,
  status: 'PENDING' | 'OVERDUE',
  limit = 5,
): Promise<Array<{ billingType: string | null }>> {
  const res = await asaasFetch<{
    data: Array<{ billingType?: string }>
  }>(`/subscriptions/${subscriptionId}/payments?limit=${limit}&status=${status}`)
  if (!res.ok) return []
  return (res.data.data ?? []).map((row) => ({ billingType: row.billingType ?? null }))
}

export async function subscriptionHasConfirmedPayment(subscriptionId: string): Promise<boolean> {
  for (const status of ['CONFIRMED', 'RECEIVED'] as const) {
    const res = await asaasFetch<{ data: Array<{ id: string }> }>(
      `/subscriptions/${subscriptionId}/payments?limit=1&status=${status}`,
    )
    if (res.ok && (res.data.data?.length ?? 0) > 0) return true
  }
  return false
}

export async function listAsaasSubscriptionPendingPayments(
  subscriptionId: string,
): Promise<Array<{ id: string; status: string; dueDate: string | null }>> {
  const res = await asaasFetch<{
    data: Array<{ id: string; status?: string; dueDate?: string }>
  }>(`/subscriptions/${subscriptionId}/payments?limit=20&status=PENDING`)
  if (!res.ok) return []
  return (res.data.data ?? [])
    .filter((row) => row.id)
    .map((row) => ({
      id: row.id,
      status: row.status ?? 'PENDING',
      dueDate: row.dueDate ?? null,
    }))
}

/** Apenas sandbox — simula liquidação da cobrança (POST /v3/sandbox/payment/{id}/confirm). */
export async function confirmAsaasSandboxPayment(
  paymentId: string,
): Promise<{ ok: true } | { error: string }> {
  if (!isAsaasSandbox()) {
    return { error: 'Confirmação manual disponível apenas no sandbox Asaas.' }
  }

  const trimmed = paymentId.trim()
  if (!trimmed) return { error: 'Cobrança inválida.' }

  const res = await asaasFetch<{ id: string; status?: string }>(
    `/sandbox/payment/${encodeURIComponent(trimmed)}/confirm`,
    { method: 'POST', body: JSON.stringify({}) },
  )

  if (!res.ok) {
    return {
      error: formatAsaasErrorMessage(
        res.status,
        res.message,
        'Não foi possível confirmar a cobrança no sandbox.',
      ),
    }
  }

  return { ok: true }
}

export async function createAsaasPayment(input: {
  customerId: string
  value: number
  dueDate: string
  description: string
  externalReference: string
  billingType?: AsaasRecurringBillingType
}): Promise<{ id: string; invoiceUrl?: string; bankSlipUrl?: string } | { error: string }> {
  const res = await asaasFetch<{
    id: string
    invoiceUrl?: string
    bankSlipUrl?: string
  }>('/payments', {
    method: 'POST',
    body: JSON.stringify({
      customer: input.customerId,
      billingType: input.billingType ?? 'UNDEFINED',
      value: input.value,
      dueDate: input.dueDate,
      description: input.description,
      externalReference: input.externalReference,
      daysAfterDueDateToRegistrationCancellation: 0,
    }),
  })

  if (!res.ok) {
    return {
      error: formatAsaasErrorMessage(res.status, res.message, 'Não foi possível gerar cobrança.'),
    }
  }

  return {
    id: res.data.id,
    invoiceUrl: res.data.invoiceUrl,
    bankSlipUrl: res.data.bankSlipUrl,
  }
}

export type AsaasPixQrCodeData = {
  encodedImage: string
  payload: string
  expirationDate: string | null
}

export async function getAsaasPaymentPixQrCode(
  paymentId: string,
): Promise<AsaasPixQrCodeData | null> {
  const res = await asaasFetch<{
    encodedImage?: string
    payload?: string
    expirationDate?: string
  }>(`/payments/${paymentId}/pixQrCode`)

  if (!res.ok) return null

  const payload = res.data.payload?.trim()
  if (!payload) return null

  return {
    encodedImage: res.data.encodedImage?.trim() ?? '',
    payload,
    expirationDate: res.data.expirationDate ?? null,
  }
}

export async function findPendingPixPaymentId(
  subscriptionId: string,
): Promise<string | null> {
  const res = await asaasFetch<{
    data: Array<{ id: string; billingType?: string; status?: string }>
  }>(`/subscriptions/${subscriptionId}/payments?limit=10&status=PENDING`)

  if (!res.ok) return null

  const payment = (res.data.data ?? []).find(
    (row) => row.id && (row.billingType ?? '').toUpperCase() === 'PIX',
  )
  return payment?.id ?? null
}

export async function waitForAsaasPaymentPixQrCode(
  paymentId: string,
  options?: { maxAttempts?: number },
): Promise<AsaasPixQrCodeData | null> {
  const maxAttempts = options?.maxAttempts ?? 10

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const qr = await getAsaasPaymentPixQrCode(paymentId)
    if (qr) return qr
    if (attempt < maxAttempts - 1) {
      await sleep(350 * (attempt + 1))
    }
  }

  return null
}

export async function waitForSubscriptionPixPaymentId(
  subscriptionId: string,
  options?: { maxAttempts?: number },
): Promise<string | null> {
  const maxAttempts = options?.maxAttempts ?? 10

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const paymentId = await findPendingPixPaymentId(subscriptionId)
    if (paymentId) return paymentId
    if (attempt < maxAttempts - 1) {
      await sleep(350 * (attempt + 1))
    }
  }

  return null
}

export async function resolveSubscriptionPixQrCode(
  subscriptionId: string,
): Promise<AsaasPixQrCodeData | null> {
  const paymentId = await waitForSubscriptionPixPaymentId(subscriptionId)
  if (!paymentId) return null
  return waitForAsaasPaymentPixQrCode(paymentId)
}

export type SubscriptionBillingPeriod = {
  cycleEnd: string
  cycleStart: string
  lastPaidDueDate: string | null
}

export async function getSubscriptionBillingPeriod(
  subscriptionId: string,
): Promise<SubscriptionBillingPeriod | null> {
  const sub = await getAsaasSubscription(subscriptionId)
  if (!sub?.nextDueDate) return null

  const cycleEnd = sub.nextDueDate
  let lastPaidDueDate: string | null = null

  for (const status of ['CONFIRMED', 'RECEIVED'] as const) {
    const res = await asaasFetch<{
      data: Array<{ dueDate?: string; paymentDate?: string; status?: string }>
    }>(`/subscriptions/${subscriptionId}/payments?limit=20&status=${status}`)
    if (!res.ok) continue
    for (const payment of res.data.data ?? []) {
      const due = payment.dueDate ?? payment.paymentDate
      if (due && (!lastPaidDueDate || due > lastPaidDueDate)) {
        lastPaidDueDate = due
      }
    }
  }

  const cycleStart = inferCycleStartFromEnd(cycleEnd, lastPaidDueDate)

  return { cycleEnd, cycleStart, lastPaidDueDate }
}

function pickPaymentCheckoutUrl(
  payment: AsaasPaymentSummary,
  options: { isCheckoutFlow: boolean },
): string | null {
  if (!paymentRequiresManualPayAction({
    status: payment.status ?? 'UNKNOWN',
    dueDate: payment.dueDate,
    billingType: payment.billingType,
    isCheckoutFlow: options.isCheckoutFlow,
  })) {
    return null
  }
  return payment.invoiceUrl ?? payment.bankSlipUrl ?? null
}

export async function getAsaasSubscriptionCheckoutUrl(
  subscriptionId: string,
  options?: { isCheckoutFlow?: boolean },
): Promise<string | null> {
  const isCheckoutFlow = options?.isCheckoutFlow ?? false

  for (const path of [
    `/subscriptions/${subscriptionId}/payments?limit=10&status=PENDING`,
    `/subscriptions/${subscriptionId}/payments?limit=10&status=OVERDUE`,
    ...(isCheckoutFlow ? [`/subscriptions/${subscriptionId}/payments?limit=10`] : []),
  ]) {
    const res = await asaasFetch<{
      data: Array<{
        invoiceUrl?: string
        bankSlipUrl?: string
        status?: string
        dueDate?: string
        billingType?: string
      }>
    }>(path)
    if (!res.ok) continue
    for (const payment of res.data.data ?? []) {
      const url = pickPaymentCheckoutUrl(
        {
          status: payment.status ?? 'UNKNOWN',
          dueDate: payment.dueDate ?? null,
          billingType: payment.billingType ?? null,
          invoiceUrl: payment.invoiceUrl ?? null,
          bankSlipUrl: payment.bankSlipUrl ?? null,
        },
        { isCheckoutFlow },
      )
      if (url) return url
    }
  }
  return null
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/** Aguarda o Asaas gerar a 1ª cobrança pendente e retornar invoiceUrl. */
export async function waitForAsaasSubscriptionCheckoutUrl(
  subscriptionId: string,
  options?: { isCheckoutFlow?: boolean; maxAttempts?: number },
): Promise<string | null> {
  const maxAttempts = options?.maxAttempts ?? 8

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const url = await getAsaasSubscriptionCheckoutUrl(subscriptionId, options)
    if (url) return url
    if (attempt < maxAttempts - 1) {
      await sleep(350 * (attempt + 1))
    }
  }

  return null
}

export type AsaasPaymentRecord = {
  id: string
  value: number
  status: string
  dueDate: string | null
  paymentDate: string | null
  description: string | null
  invoiceUrl: string | null
  bankSlipUrl: string | null
  externalReference: string | null
  subscriptionId: string | null
  billingType: string | null
  customerId: string | null
}

export type AsaasPaymentSummary = Pick<
  AsaasPaymentRecord,
  'status' | 'dueDate' | 'billingType' | 'invoiceUrl' | 'bankSlipUrl'
>

export async function listAsaasCustomerPayments(
  customerId: string,
  limit = 24,
): Promise<AsaasPaymentRecord[]> {
  const res = await asaasFetch<{
    data: Array<{
      id: string
      value?: number
      status?: string
      dueDate?: string
      paymentDate?: string
      description?: string
      invoiceUrl?: string
      bankSlipUrl?: string
      externalReference?: string
      subscription?: string
      billingType?: string
    }>
  }>(`/payments?customer=${encodeURIComponent(customerId)}&limit=${limit}&offset=0`)

  if (!res.ok) return []

  return (res.data.data ?? []).map((row) => mapAsaasPaymentRow(row))
}

function mapAsaasPaymentRow(row: {
  id: string
  customer?: string
  value?: number
  status?: string
  dueDate?: string
  paymentDate?: string
  description?: string
  invoiceUrl?: string
  bankSlipUrl?: string
  externalReference?: string
  subscription?: string
  billingType?: string
}): AsaasPaymentRecord {
  return {
    id: row.id,
    value: row.value ?? 0,
    status: row.status ?? 'UNKNOWN',
    dueDate: row.dueDate ?? null,
    paymentDate: row.paymentDate ?? null,
    description: row.description ?? null,
    invoiceUrl: row.invoiceUrl ?? null,
    bankSlipUrl: row.bankSlipUrl ?? null,
    externalReference: row.externalReference ?? null,
    subscriptionId: row.subscription ?? null,
    billingType: row.billingType ?? null,
    customerId: row.customer ?? null,
  }
}

export async function getAsaasPayment(paymentId: string): Promise<AsaasPaymentRecord | null> {
  const trimmed = paymentId.trim()
  if (!trimmed) return null

  const res = await asaasFetch<{
    id: string
    customer?: string
    value?: number
    status?: string
    dueDate?: string
    paymentDate?: string
    description?: string
    invoiceUrl?: string
    bankSlipUrl?: string
    externalReference?: string
    subscription?: string
    billingType?: string
  }>(`/payments/${encodeURIComponent(trimmed)}`)

  if (!res.ok) return null
  return mapAsaasPaymentRow(res.data)
}
