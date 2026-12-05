import type { PlanFeatureKey, PlanFeatures } from './types'

/** WhatsApp: Pro+ can configure transactional + advance reminders + templates/Evolution/agenda preview. */
export function hasAnyWhatsAppNotificationFeature(features: PlanFeatures): boolean {
  return (
    features.advance_reminders ||
    features.whatsapp_transactional_submitted ||
    features.whatsapp_transactional_accepted ||
    features.whatsapp_transactional_cancelled ||
    features.whatsapp_transactional_rescheduled
  )
}

const TRANSACTIONAL_EVENT_FEATURES: Record<string, PlanFeatureKey> = {
  booking_submitted: 'whatsapp_transactional_submitted',
  booking_accepted: 'whatsapp_transactional_accepted',
  booking_cancelled: 'whatsapp_transactional_cancelled',
  booking_rescheduled: 'whatsapp_transactional_rescheduled',
}

export function transactionalEventPlanFeature(event: string): PlanFeatureKey | null {
  return TRANSACTIONAL_EVENT_FEATURES[event] ?? null
}

export function snapshotHasFeature(features: PlanFeatures, feature: PlanFeatureKey): boolean {
  return features[feature] === true
}
