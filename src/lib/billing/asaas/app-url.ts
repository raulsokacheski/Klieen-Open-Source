import 'server-only'

import { parsePublicHttpsOrigin, resolvePublicSiteOrigin } from '@/lib/site-url'

/** Base URL pública do app para callbacks do checkout Asaas (HTTPS, não localhost). */
export function getAsaasCallbackBaseUrl(): string {
  const fromAsaas = parsePublicHttpsOrigin(process.env.ASAAS_CHECKOUT_CALLBACK_BASE_URL)
  if (fromAsaas && isAsaasAcceptableCallbackOrigin(new URL(fromAsaas))) {
    return fromAsaas
  }

  const origin = resolvePublicSiteOrigin()
  if (isAsaasAcceptableCallbackOrigin(new URL(origin))) {
    return origin
  }

  if (process.env.NODE_ENV === 'production') {
    console.error(
      '[asaas] Callback URL inválida para checkout. Configure NEXT_PUBLIC_APP_URL=https://agenda.exemplo.com (ou ASAAS_CHECKOUT_CALLBACK_BASE_URL).',
    )
  }

  return origin
}

export function isAsaasAcceptableCallbackOrigin(url: URL): boolean {
  if (url.protocol !== 'https:') return false
  const host = url.hostname.toLowerCase()
  if (host === 'localhost' || host === '127.0.0.1') return false
  return true
}

export function canUseAsaasCheckoutSessionCallbacks(): boolean {
  return isAsaasAcceptableCallbackOrigin(new URL(getAsaasCallbackBaseUrl()))
}
