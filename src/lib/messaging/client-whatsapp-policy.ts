import type { MessagingInstanceCredentials } from '@/lib/messaging/types'

export type BusinessWhatsAppIntegration = MessagingInstanceCredentials & {
  waEnabled: boolean
}

/**
 * WhatsApp da clínica habilitado para envio nativo.
 * Critério único de envio e de escolha de template: `wa_enabled` + credenciais.
 * Não usa `connected_whatsapp_digits` — esse campo pode esvaziar em poll
 * transitório de desconexão sem impedir o envio pela instância Evolution.
 */
export function shouldUseClientWhatsApp(
  integration: BusinessWhatsAppIntegration | null,
): integration is BusinessWhatsAppIntegration {
  if (!integration) return false
  return (
    integration.waEnabled
    && Boolean(integration.serverUrl && integration.instanceName && integration.apiKey)
  )
}
