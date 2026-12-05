import { formatBrazilPhoneForDisplay } from '@/lib/phone/brazil-mobile-alternate'
import type { DeliveryNoteMeta, SendTextResult } from '@/lib/messaging/types'

/** Converte resultado de envio em campos de log (`recipient_sent`, `delivery_note`, erro). */
export function buildDeliveryNote(result: SendTextResult): DeliveryNoteMeta {
  if ('success' in result && result.success) {
    const recipientSent = result.recipient || null
    if (result.usedFallback) {
      const sourceHadNine =
        result.sourceDigits.length === 13 && result.sourceDigits.startsWith('55')
      const usedHadNine = result.digits.length === 13 && result.digits.startsWith('55')
      const variantNote =
        sourceHadNine && !usedHadNine
          ? 'WhatsApp aceitou sem o 9º dígito (cadastro tinha com 9).'
          : !sourceHadNine && usedHadNine
            ? 'WhatsApp aceitou com o 9º dígito (cadastro estava sem 9).'
            : 'WhatsApp aceitou variante alternativa do número.'

      return {
        recipientSent,
        deliveryNote: `${variantNote} Cadastro: ${formatBrazilPhoneForDisplay(result.sourceDigits)} → enviado: ${formatBrazilPhoneForDisplay(result.digits)}.`,
        errorMessage: null,
      }
    }
    const failedAttempts = result.attempts.filter((a) => !a.ok).length
    return {
      recipientSent,
      deliveryNote:
        failedAttempts > 0
          ? `Enviado após ${failedAttempts + 1} tentativa(s) (reconexão WhatsApp).`
          : null,
      errorMessage: null,
    }
  }

  if (!('error' in result)) {
    return { recipientSent: null, deliveryNote: null, errorMessage: null }
  }

  const recipientSent = result.attempts.find((a) => a.recipient)?.recipient ?? null
  return {
    recipientSent,
    deliveryNote: null,
    errorMessage: result.error,
  }
}
