import type { MessagingProvider } from '@/lib/messaging/provider'
import type {
  MessagingInstanceCredentials,
  SendTextOptions,
  SendTextResult,
} from '@/lib/messaging/types'

export const disabledMessagingProvider: MessagingProvider = {
  id: 'none',

  async sendText(
    _credentials: MessagingInstanceCredentials,
    _to: string,
    _text: string,
    _options?: SendTextOptions,
  ): Promise<SendTextResult> {
    return {
      error: 'Provedor de mensagens não configurado ou desativado.',
      attempts: [],
    }
  },
}
