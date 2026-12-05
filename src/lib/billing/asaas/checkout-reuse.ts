import 'server-only'

import {
  deleteAsaasSubscription,
  resolveSubscriptionPixQrCode,
  waitForAsaasPaymentPixQrCode,
  waitForAsaasSubscriptionCheckoutUrl,
  type AsaasPixQrCodeData,
} from '@/lib/billing/asaas/client'

export async function removePreviousAsaasSubscription(
  previousSubscriptionId: string,
): Promise<{ error: string } | null> {
  const removed = await deleteAsaasSubscription(previousSubscriptionId)
  if ('error' in removed) {
    return {
      error:
        'Nova assinatura criada, mas não foi possível encerrar a recorrência anterior. Entre em contato com o suporte.',
    }
  }
  return null
}

export async function resolvePixCheckoutResult(input: {
  subscriptionId?: string
  paymentId?: string
}): Promise<{ pix: AsaasPixQrCodeData; paymentUrl?: string | null } | { error: string }> {
  if (input.paymentId) {
    const pix = await waitForAsaasPaymentPixQrCode(input.paymentId)
    if (pix) return { pix }
  }

  if (input.subscriptionId) {
    const pix = await resolveSubscriptionPixQrCode(input.subscriptionId)
    if (pix) return { pix }

    const paymentUrl = await waitForAsaasSubscriptionCheckoutUrl(input.subscriptionId, {
      isCheckoutFlow: true,
    })
    if (paymentUrl) {
      return {
        pix: { encodedImage: '', payload: '', expirationDate: null },
        paymentUrl,
      }
    }
  }

  return {
    error:
      'Assinatura criada, mas o QR Code Pix ainda não está disponível. Aguarde alguns segundos e tente novamente.',
  }
}
