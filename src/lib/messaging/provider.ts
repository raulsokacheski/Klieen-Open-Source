import { messagingFeatures } from '@/lib/messaging/features'
import { disabledMessagingProvider } from '@/lib/messaging/providers/disabled'
import { evolutionMessagingProvider } from '@/lib/messaging/providers/evolution/provider'
import { isManagedEvolutionConfigured } from '@/lib/messaging/providers/evolution/config-managed'
import type {
  MessagingInstanceCredentials,
  MessagingProviderId,
  SendTextOptions,
  SendTextResult,
} from '@/lib/messaging/types'

export interface MessagingProvider {
  readonly id: MessagingProviderId
  sendText(
    credentials: MessagingInstanceCredentials,
    to: string,
    text: string,
    options?: SendTextOptions,
  ): Promise<SendTextResult>
}

const providers: Record<MessagingProviderId, MessagingProvider> = {
  evolution: evolutionMessagingProvider,
  none: disabledMessagingProvider,
}

async function resolveProviderId(): Promise<MessagingProviderId> {
  const explicit = (process.env.MESSAGING_PROVIDER ?? '').trim().toLowerCase()
  if (explicit === 'none' || explicit === 'disabled' || explicit === 'off') return 'none'
  if (explicit === 'evolution') return 'evolution'
  return (await isManagedEvolutionConfigured()) ? 'evolution' : 'none'
}

export async function getMessagingProvider(): Promise<MessagingProvider> {
  if (!messagingFeatures.enabled) return disabledMessagingProvider
  const providerId = await resolveProviderId()
  return providers[providerId] ?? disabledMessagingProvider
}

export async function resolveMessagingProviderId(): Promise<MessagingProviderId> {
  if (!messagingFeatures.enabled) return 'none'
  return resolveProviderId()
}
