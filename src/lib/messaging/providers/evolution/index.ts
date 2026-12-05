/**
 * API Evolution exposta via `import { evolution } from '@/lib/messaging'`.
 * Envio de texto: use `sendWhatsAppText` na raiz de messaging.
 */

export {
  getManagedEvolutionConfig,
  isManagedEvolutionConfigured,
  type ManagedEvolutionConfig,
} from '@/lib/messaging/providers/evolution/config-managed'

export {
  getOfficialEvolutionConfig,
  isOfficialEvolutionConfigured,
  type OfficialEvolutionConfig,
} from '@/lib/messaging/providers/evolution/config-official'

export {
  buildManagedEvolutionInstanceName,
  evolutionConnectInstance,
  evolutionConnectionState,
  evolutionCreateInstance,
  evolutionDeleteInstance,
  evolutionFetchInstances,
  extractQrBase64FromConnectPayload,
  pingManagedEvolutionServer,
  instanceRowApiKey,
  instanceRowConnectedPhoneDigits,
  instanceRowName,
  instanceRowState,
  parseInstancesPayload,
} from '@/lib/messaging/providers/evolution/instances'

export {
  evolutionFindChats,
  type EvolutionChatSummary,
} from '@/lib/messaging/providers/evolution/chats'
