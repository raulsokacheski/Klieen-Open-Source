import type { MessagingProvider } from '@/lib/messaging/provider'
import { sendTextViaEvolution } from '@/lib/messaging/providers/evolution/send-text'
import type {
  MessagingInstanceCredentials,
  SendTextOptions,
  SendTextResult,
} from '@/lib/messaging/types'

export const evolutionMessagingProvider: MessagingProvider = {
  id: 'evolution',

  sendText(
    credentials: MessagingInstanceCredentials,
    to: string,
    text: string,
    options?: SendTextOptions,
  ): Promise<SendTextResult> {
    return sendTextViaEvolution(
      credentials.serverUrl,
      credentials.instanceName,
      credentials.apiKey,
      to,
      text,
      options,
    )
  },
}
