import { NextRequest, NextResponse } from 'next/server'
import { createMobileClient, createMobileUserClient, getMobileUser } from '@/lib/db-client/mobile'
import { resolveAutoAcceptRequests } from '@/lib/booking/auto-accept-default'
import { createAdminClient } from '@/lib/db-client/admin'
import { enforceRateLimit } from '@/lib/security/rate-limit'
import { normalizeBrazilPhoneDigits } from '@/lib/phone/normalize-brazil-phone'
import { notifyBookingRequestAfterInsert } from '@/lib/actions/booking-request'
import { isPreferredTimeBlockedByScheduleBlocks } from '@/lib/booking/schedule-blocks-query'
import { hasDuplicateActiveBooking } from '@/lib/booking/duplicate-active-booking'
import { loadActiveBusinessBySlug } from '@/lib/api/load-active-business-by-slug'
import { onlyPublicBookableServices } from '@/lib/booking/public-bookable-service'
import { normalizePatientDisplayName } from '@/lib/patients/normalize-patient-name'

function isValidUuid(value: string): boolean {  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
}

function timeToMins(t: string): number {
  const [h, m] = String(t ?? '').split(':').map(Number)
  return (h || 0) * 60 + (m || 0)
}

/**
 * POST /api/v1/businesses/[slug]/bookings
 *
 * Body (JSON):
 *   patient_name         string   (required)
 *   patient_phone        string   (required)
 *   preferred_date       string   YYYY-MM-DD
 *   preferred_time       string   HH:MM
 *   service_id           UUID
 *   service_name         string
 *   service_duration_min number   (defaults to 30)
 *   professional_id      UUID
 *   professional_name    string
 *   location_id          UUID
 *   location_name        string
 *   notes                string
 *   data_consent         boolean  (required — LGPD; conferido no pedido, sem coluna em booking_requests)
 *
 * Auth: optional Bearer token (links booking to user account when provided)
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const rateLimited = await enforceRateLimit(req, 'booking-create', 5, 60)
  if (rateLimited) return rateLimited

  const { slug } = await params
  const body = await req.json().catch(() => null)

  if (!body) {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }

  const patientName       = normalizePatientDisplayName(String(body.patient_name ?? ''))
  const patientPhone      = normalizeBrazilPhoneDigits(String(body.patient_phone ?? ''))
  const preferredDate     = String(body.preferred_date ?? '')
  const preferredTime     = String(body.preferred_time ?? '')
  const serviceId         = String(body.service_id ?? '')
  const serviceName       = String(body.service_name ?? '')
  const serviceDurationMin = parseInt(String(body.service_duration_min ?? '30')) || 30
  const professionalId    = String(body.professional_id ?? '')
  const professionalName  = String(body.professional_name ?? '')
  const locationId        = String(body.location_id ?? '')
  const locationName      = String(body.location_name ?? '')
  const notes             = String(body.notes ?? '').trim()
  const dataConsent       = Boolean(body.data_consent)
  const personProfileId   = String(body.person_profile_id ?? '').trim() || null
  if (!patientName) {
    return NextResponse.json({ error: 'patient_name is required' }, { status: 400 })
  }
  if (!patientPhone || patientPhone.length < 12) {
    return NextResponse.json({ error: 'valid patient_phone is required' }, { status: 400 })
  }
  if (!dataConsent) {
    return NextResponse.json({ error: 'data_consent must be true (LGPD)' }, { status: 400 })
  }
  if (notes.length > 200) {
    return NextResponse.json({ error: 'notes must be at most 200 characters' }, { status: 400 })
  }
  if (locationId && !isValidUuid(locationId)) {
    return NextResponse.json({ error: 'invalid location_id' }, { status: 400 })
  }
  if (serviceId && !isValidUuid(serviceId)) {
    return NextResponse.json({ error: 'invalid service_id' }, { status: 400 })
  }
  if (professionalId && !isValidUuid(professionalId)) {
    return NextResponse.json({ error: 'invalid professional_id' }, { status: 400 })
  }

  const supabase = createMobileClient()

  const loaded = await loadActiveBusinessBySlug<{
    id: string
    name: string
    block_multiple_active_bookings: boolean | null
  }>(supabase, slug, 'id, name, block_multiple_active_bookings, account_status')
  if (!loaded.ok) return loaded.response
  const biz = loaded.business

  const businessId = biz.id

  let autoAccept = false
  if (professionalId) {
    const { data: prof } = await supabase
      .from('business_professionals')
      .select('auto_accept_requests')
      .eq('id', professionalId)
      .eq('business_id', businessId)
      .eq('is_active', true)
      .eq('show_on_public_page', true)
      .is('deleted_at', null)
      .maybeSingle()
    if (!prof) {
      return NextResponse.json(
        { error: 'Professional is not available for booking.' },
        { status: 400 },
      )
    }
    autoAccept = resolveAutoAcceptRequests(prof.auto_accept_requests)
  }

  if (serviceId) {
    const { data: publicService } = await onlyPublicBookableServices(
      supabase
        .from('business_services')
        .select('id')
        .eq('id', serviceId)
        .eq('business_id', businessId),
    ).maybeSingle()
    if (!publicService) {
      return NextResponse.json(
        { error: 'Service is not available for booking.' },
        { status: 400 },
      )
    }
  }

  // Bearer válido grava como o paciente. Sem token, o insert segue no cliente anônimo.
  const { user, token } = await getMobileUser(req)
  const bookingWriter = user && token ? createMobileUserClient(token) : supabase

  const blockMultiple = biz.block_multiple_active_bookings ?? true
  if (blockMultiple) {
    const adminClient = createAdminClient()
    const isDuplicate = await hasDuplicateActiveBooking(adminClient, {
      businessId,
      professionalId: professionalId || null,
      isLoggedIn: !!user,
      patientName,
      patientPhone,
      personProfileId,
    })
    if (isDuplicate) {
      return NextResponse.json(
        { error: 'You already have an active booking with this professional.' },
        { status: 409 },
      )
    }
  }

  // Race-condition guard: re-check slot availability server-side
  if (preferredDate && preferredTime) {    const slotStart = timeToMins(preferredTime.slice(0, 5))
    const slotEnd   = slotStart + serviceDurationMin

    const conflictQb = supabase
      .from('booking_slots_public')
      .select('preferred_time, service_duration_min')
      .eq('business_id', businessId)
      .eq('preferred_date', preferredDate)

    if (locationId) {
      conflictQb.or(`location_id.eq.${locationId},location_id.is.null`)
    } else {
      conflictQb.is('location_id', null)
    }

    if (professionalId) {
      conflictQb.eq('professional_id', professionalId)
    }

    const { data: existing } = await conflictQb

    const hasConflict = (existing ?? []).some(
      (r: { preferred_time: string | null; service_duration_min: number | null }) => {
        const b  = timeToMins(String(r.preferred_time).slice(0, 5))
        const bd = r.service_duration_min ?? 30
        return slotStart < b + bd && b < slotEnd
      }
    )

    if (hasConflict) {
      return NextResponse.json(
        { error: 'This time slot is no longer available. Please choose another.' },
        { status: 409 }
      )
    }

    const blockedAdHoc = await isPreferredTimeBlockedByScheduleBlocks(supabase, {
      businessId,
      preferredDate,
      slotStart,
      slotEnd,
      locationId: locationId || null,
      professionalId: professionalId || null,
    })
    if (blockedAdHoc) {
      return NextResponse.json(
        { error: 'This time slot is no longer available. Please choose another.' },
        { status: 409 }
      )
    }
  }

  const { data: booking, error: insertErr } = await bookingWriter
    .from('booking_requests')
    .insert({
      business_id:          businessId,
      user_id:              user?.id ?? null,
      patient_name:         patientName,
      patient_phone:        patientPhone,
      preferred_date:       preferredDate || null,
      preferred_time:       preferredTime || null,
      service_id:           serviceId || null,
      service_name:         serviceName || null,
      service_duration_min: serviceDurationMin,
      professional_id:      professionalId || null,
      professional_name:    professionalName || null,
      location_id:          locationId || null,
      location_name:        locationName || null,
      notes:                notes || null,
      status:               autoAccept ? 'scheduled' : 'pending',
    })
    .select('id, status, created_at')
    .single()

  if (insertErr || !booking) {
    return NextResponse.json({ error: 'Failed to create booking' }, { status: 500 })
  }

  const businessName = String((biz as { name?: string | null }).name ?? '').trim() || null
  void notifyBookingRequestAfterInsert({
    businessId,
    businessName,
    bookingRequestId: booking.id,
    autoAccept,
    userId:             user?.id ?? null,
    patientName,
    patientPhone,
    patientEmail:      null,
    patientBirthDate:  null,
    patientConvenio:   null,
    notes:              notes || null,
    serviceId:          serviceId || null,
    serviceName:        serviceName || null,
    serviceDurationMin,
    professionalId:     professionalId || null,
    professionalName:   professionalName || null,
    locationId:         locationId || null,
    locationName:       locationName || null,
    preferredDate:      preferredDate || null,
    preferredTime:      preferredTime || null,
  }).catch(() => { /* fire-and-forget */ })

  return NextResponse.json(
    { id: booking.id, status: booking.status, auto_accepted: autoAccept, created_at: booking.created_at },
    { status: 201 }
  )
}
