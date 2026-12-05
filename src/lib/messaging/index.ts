/**
 * Mensagens WhatsApp — ponto único de entrada do app.
 * Provedor atual: Evolution (`MESSAGING_PROVIDER`, ver `features.ts`).
 */

export { messagingFeatures } from '@/lib/messaging/features'

export { buildDeliveryNote } from '@/lib/messaging/delivery-note'
export { sendWhatsAppText } from '@/lib/messaging/send-text'
export {
  businessUsesClientWhatsApp,
  resolveBookingWhatsAppCredentials,
} from '@/lib/messaging/credentials'

/** Pareamento, instâncias e env da Evolution. */
export * as evolution from '@/lib/messaging/providers/evolution'
