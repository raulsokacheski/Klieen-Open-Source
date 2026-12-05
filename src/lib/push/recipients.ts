import 'server-only'

import { createAdminClient } from '@/lib/db-client/admin'
import { PROFESSIONAL_TYPE_SECRETARIADO } from '@/lib/professional-type'

export type BookingPushRecipientContext = {
  businessId: string
  professionalId: string | null
  locationId: string | null
}

/**
 * Destinatários de push (user_id) para pro/dono — espelha o sino, NÃO o WhatsApp (telefone).
 */
export async function resolveBookingPushRecipientUserIds(
  ctx: BookingPushRecipientContext,
): Promise<string[]> {
  const admin = createAdminClient()
  const ids = new Set<string>()

  const { data: business } = await admin
    .from('businesses')
    .select('user_id')
    .eq('id', ctx.businessId)
    .maybeSingle()

  if (business?.user_id) ids.add(business.user_id as string)

  if (ctx.professionalId) {
    const { data: prof } = await admin
      .from('business_professionals')
      .select('linked_user_id, booking_notifications_enabled')
      .eq('id', ctx.professionalId)
      .eq('business_id', ctx.businessId)
      .maybeSingle()

    if (prof?.linked_user_id && prof.booking_notifications_enabled !== false) {
      ids.add(prof.linked_user_id as string)
    }

    const { data: temps } = await admin
      .from('business_professionals')
      .select('id, linked_user_id')
      .eq('business_id', ctx.businessId)
      .eq('professional_type', PROFESSIONAL_TYPE_SECRETARIADO)
      .not('linked_user_id', 'is', null)
      .eq('is_active', true)

    for (const temp of temps ?? []) {
      const tempUserId = temp.linked_user_id as string | null
      const tempProfId = temp.id as string
      if (!tempUserId || !tempProfId) continue

      const locationIds = await fetchAgendaLocationIds(admin, tempProfId)
      if (locationIds.length === 0) continue
      if (ctx.locationId && !locationIds.includes(ctx.locationId)) continue

      const assists = await secretariadoAssistsProfessional(admin, {
        businessId: ctx.businessId,
        targetProfessionalId: ctx.professionalId,
        locationIds,
      })
      if (assists) ids.add(tempUserId)
    }
  }

  return [...ids]
}

async function fetchAgendaLocationIds(
  admin: ReturnType<typeof createAdminClient>,
  professionalId: string,
): Promise<string[]> {
  const { data } = await admin
    .from('professional_agenda_location_access')
    .select('location_id')
    .eq('professional_id', professionalId)

  return (data ?? []).map((r) => r.location_id as string).filter(Boolean)
}

async function secretariadoAssistsProfessional(
  admin: ReturnType<typeof createAdminClient>,
  input: {
    businessId: string
    targetProfessionalId: string
    locationIds: string[]
  },
): Promise<boolean> {
  const { businessId, targetProfessionalId, locationIds } = input
  if (locationIds.length === 0) return false

  const [{ data: scheduleAt }, { data: scheduleGlobal }, { data: bookings }] =
    await Promise.all([
      admin
        .from('professional_schedules')
        .select('professional_id')
        .eq('professional_id', targetProfessionalId)
        .in('location_id', locationIds)
        .limit(1),
      admin
        .from('professional_schedules')
        .select('professional_id')
        .eq('professional_id', targetProfessionalId)
        .is('location_id', null)
        .limit(1),
      admin
        .from('booking_requests')
        .select('id')
        .eq('business_id', businessId)
        .eq('professional_id', targetProfessionalId)
        .in('location_id', locationIds)
        .limit(1),
    ])

  return Boolean(
    (scheduleAt && scheduleAt.length > 0) ||
      (scheduleGlobal && scheduleGlobal.length > 0) ||
      (bookings && bookings.length > 0),
  )
}
