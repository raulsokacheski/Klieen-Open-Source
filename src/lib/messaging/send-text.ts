import 'server-only'

import { messagingFeatures } from '@/lib/messaging/features'
import { whatsAppTextHasMapsLink } from '@/lib/messaging/maps-link-preview'
import { getMessagingProvider } from '@/lib/messaging/provider'
import type {
  MessagingInstanceCredentials,
  SendTextOptions,
  SendTextResult,
} from '@/lib/messaging/types'

/**
 * Envio de texto WhatsApp via provedor ativo (hoje: Evolution).
 * Respeita `messagingFeatures` (desligar globalmente ou só fallback do 9).
 */
export async function sendWhatsAppText(
  credentials: MessagingInstanceCredentials,
  to: string,
  text: string,
  options?: SendTextOptions,
): Promise<SendTextResult> {
  if (!messagingFeatures.enabled) {
    return { error: 'Envio de WhatsApp desativado no ambiente.', attempts: [] }
  }
  if (!messagingFeatures.sendText) {
    return { error: 'Função de envio de texto desativada.', attempts: [] }
  }

  const provider = await getMessagingProvider()
  const merged: SendTextOptions = {
    brMobileNineFallback:
      options?.brMobileNineFallback ?? messagingFeatures.brMobileNineFallback,
    linkPreview: options?.linkPreview ?? (whatsAppTextHasMapsLink(text) ? false : undefined),
  }

  return provider.sendText(credentials, to, text, merged)
}
