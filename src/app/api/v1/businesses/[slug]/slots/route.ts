import { NextRequest, NextResponse } from 'next/server'
import { createMobileClient } from '@/lib/db-client/mobile'
import {
  filterScheduleRowsForCalendarDate,
  generateSlotsInRanges,
  minSlotStartMinsForDate,
  pickProfessionalScheduleRowsForScope,
  professionalDayRowsToWorkingRanges,
  workingRangesFromBusinessWorkingDay,
} from '@/lib/booking/slot-generation'
import { resolveProfessionalWorkingRangesForDate, mapDbRowsToScheduleOverrideRows } from '@/lib/scheduling/schedule-overrides'
import { fetchScheduleBlockIntervals } from '@/lib/booking/schedule-blocks-query'
import { fetchApplicableClosedDateRow } from '@/lib/booking/closed-date-scope'
import { loadActiveBusinessBySlug } from '@/lib/api/load-active-business-by-slug'
import { onlyPublicBookableServices } from '@/lib/booking/public-bookable-service'
import { withApiRouteMonitoring } from '@/lib/monitoring/with-api-route'

function timeToMins(t: string): number {
  const [h, m] = String(t ?? '').split(':').map(Number)
  return (h || 0) * 60 + (m || 0)
}

function isValidUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
}

/**
 * GET /api/v1/businesses/[slug]/slots
 *
 * Query params:
 *   date            YYYY-MM-DD  (required)
 *   service_id      UUID        (required — used for slot duration)
 *   professional_id UUID        (optional)
 *   location_id     UUID        (optional)
 */
async function getBusinessSlots(
  req: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params
  const { searchParams } = req.nextUrl

  const date           = searchParams.get('date') ?? ''
  const serviceId      = searchParams.get('service_id') ?? ''
  const professionalId = searchParams.get('professional_id') ?? ''
  const locationId     = searchParams.get('location_id') ?? ''

  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return NextResponse.json({ error: 'date (YYYY-MM-DD) is required' }, { status: 400 })
  }
  if (!serviceId || !isValidUuid(serviceId)) {
    return NextResponse.json({ error: 'valid service_id is required' }, { status: 400 })
  }
  if (professionalId && !isValidUuid(professionalId)) {
    return NextResponse.json({ error: 'invalid professional_id' }, { status: 400 })
  }
  if (locationId && !isValidUuid(locationId)) {
    return NextResponse.json({ error: 'invalid location_id' }, { status: 400 })
  }

  const supabase = createMobileClient()

  const loadedBiz = await loadActiveBusinessBySlug<{ id: string }>(
    supabase,
    slug,
    'id, account_status',
  )
  if (!loadedBiz.ok) return loadedBiz.response

  const businessId = loadedBiz.business.id

  const svcResult = await onlyPublicBookableServices(
    supabase
      .from('business_services')
      .select('duration_min')
      .eq('id', serviceId)
      .eq('business_id', businessId),
  ).maybeSingle()

  if (svcResult.error || !svcResult.data) {
    return NextResponse.json({ error: 'Service not found' }, { status: 404 })
  }

  const durationMin = svcResult.data.duration_min as number
  const dayOfWeek   = new Date(date + 'T00:00:00').getDay()

  if (professionalId) {
    const { data: publicProf } = await supabase
      .from('business_professionals')
      .select('id')
      .eq('id', professionalId)
      .eq('business_id', businessId)
      .eq('is_active', true)
      .eq('show_on_public_page', true)
      .is('deleted_at', null)
      .maybeSingle()
    if (!publicProf) {
      return NextResponse.json({ slots: [] })
    }
  }

  // Resolve working day, closed dates, day breaks, bookings and prof schedules in parallel
  const closedHitPromise = fetchApplicableClosedDateRow(supabase, {
    businessId,
    date,
    locationId: locationId || null,
    professionalIdForMatch:
      professionalId && isValidUuid(professionalId) ? professionalId : undefined,
  })

  const wdQb = supabase
    .from('business_working_days')
    .select('is_open, open_time, close_time')
    .eq('business_id', businessId)
    .eq('day_of_week', dayOfWeek)

  const breaksQb = supabase
    .from('business_day_breaks')
    .select('start_time, end_time')
    .eq('business_id', businessId)
    .eq('day_of_week', dayOfWeek)

  const bookingsQb = supabase
    .from('booking_slots_public')
    .select('preferred_time, service_duration_min')
    .eq('business_id', businessId)
    .eq('preferred_date', date)

  if (locationId) {
    wdQb.or(`location_id.eq.${locationId},location_id.is.null`)
    breaksQb.or(`location_id.eq.${locationId},location_id.is.null`)
    bookingsQb.or(`location_id.eq.${locationId},location_id.is.null`)
  } else {
    wdQb.is('location_id', null)
    breaksQb.is('location_id', null)
    bookingsQb.is('location_id', null)
  }

  if (professionalId) {
    bookingsQb.or(`professional_id.eq.${professionalId},professional_id.is.null`)
  }

  const blocksPromise = fetchScheduleBlockIntervals(supabase, {
    businessId,
    date,
    locationId: locationId || null,
    professionalId: professionalId || null,
  })

  const profSchPromise = professionalId
    ? supabase
        .from('professional_schedules')
        .select(
          'day_of_week, start_time, end_time, segment_index, break_start, break_end, location_id, fortnight_phase, schedule_cycle_weeks',
        )
        .eq('professional_id', professionalId)
        .order('day_of_week')
        .order('segment_index')
    : Promise.resolve({ data: null, error: null })

  const profAnchorPromise = professionalId
    ? supabase
        .from('business_professionals')
        .select('fortnight_anchor_date')
        .eq('id', professionalId)
        .maybeSingle()
    : Promise.resolve({ data: null, error: null })

  const todayForOverride = new Date()
  todayForOverride.setHours(0, 0, 0, 0)
  const todayYmdForOverride = `${todayForOverride.getFullYear()}-${String(todayForOverride.getMonth() + 1).padStart(2, '0')}-${String(todayForOverride.getDate()).padStart(2, '0')}`

  const profOverridePromise = professionalId
    ? supabase
        .from('professional_schedule_overrides')
        .select('location_id, start_time, end_time, segment_index, break_start, break_end, blocked_windows, is_day_block, only_this_schedule')
        .eq('professional_id', professionalId)
        .eq('override_date', date)
        .order('segment_index')
    : Promise.resolve({ data: null, error: null })

  const profOverrideAtLocPromise =
    professionalId && locationId
      ? supabase
          .from('professional_schedule_overrides')
          .select('id')
          .eq('professional_id', professionalId)
          .eq('location_id', locationId)
          .eq('is_day_block', false)
          .gte('override_date', todayYmdForOverride)
          .limit(1)
      : Promise.resolve({ data: null, error: null })

  const [closedHit, wdRes, breaksRes, bookingsRes, profSchRes, profAnchorRes, scheduleBlockIntervals, profOverridesRes, profOverrideAtLocRes] =
    await Promise.all([
      closedHitPromise,
      wdQb.maybeSingle(),
      breaksQb,
      bookingsQb,
      profSchPromise,
      profAnchorPromise,
      blocksPromise,
      profOverridePromise,
      profOverrideAtLocPromise,
    ])

  if (closedHit) return NextResponse.json([])

  const profRowsScoped =
    professionalId && profSchRes.data && profSchRes.data.length > 0
      ? pickProfessionalScheduleRowsForScope(profSchRes.data, locationId || null)
      : []

  const anchorYmd =
    professionalId && profAnchorRes.data?.fortnight_anchor_date != null
      ? String(profAnchorRes.data.fortnight_anchor_date).slice(0, 10)
      : null

  const dayRows = filterScheduleRowsForCalendarDate(
    profRowsScoped,
    dayOfWeek,
    date,
    professionalId ? anchorYmd : null,
  )

  const overrideRows = mapDbRowsToScheduleOverrideRows(profOverridesRes.data)

  const hasRecurringAtLocation = Boolean(
    locationId &&
      (profSchRes.data ?? []).some(
        (r: { location_id?: string | null }) => r.location_id === locationId,
      ),
  )
  const hasOverridesAtLocation = Boolean(
    locationId && profOverrideAtLocRes.data && profOverrideAtLocRes.data.length > 0,
  )

  const resolvedOverrideRanges = professionalId
    ? resolveProfessionalWorkingRangesForDate({
        calendarYmd: date,
        dayOfWeek,
        locationId: locationId || null,
        overrideRows,
        allRecurringRows: (profSchRes.data ?? []) as Parameters<
          typeof resolveProfessionalWorkingRangesForDate
        >[0]['allRecurringRows'],
        anchorYmd: professionalId ? anchorYmd : null,
        hasRecurringAtLocation,
        hasOverridesAtLocation,
      })
    : null

  let workingRanges: { start: number; end: number }[] = []

  const hasProfScheduleForScope = Boolean(professionalId && profRowsScoped.length > 0)

  if (resolvedOverrideRanges !== null) {
    workingRanges = resolvedOverrideRanges
  } else if (hasProfScheduleForScope && dayRows.length > 0) {
    workingRanges = professionalDayRowsToWorkingRanges(dayRows)
  } else if (hasProfScheduleForScope && dayRows.length === 0) {
    return NextResponse.json([])
  } else {
    workingRanges = workingRangesFromBusinessWorkingDay(wdRes.data)
    if (workingRanges.length === 0) return NextResponse.json([])
  }

  const breakIntervals = ((breaksRes.data ?? []) as { start_time: string; end_time: string }[]).map(
    (b) => ({
      start: timeToMins(String(b.start_time).slice(0, 5)),
      end: timeToMins(String(b.end_time).slice(0, 5)),
    })
  )

  const minMins = minSlotStartMinsForDate(date, durationMin)

  const bookedIntervals = (
    (bookingsRes.data ?? []) as { preferred_time: string | null; service_duration_min: number | null }[]
  ).map((r) => ({
    start: timeToMins(String(r.preferred_time).slice(0, 5)),
    end: timeToMins(String(r.preferred_time).slice(0, 5)) + (r.service_duration_min ?? 30),
  }))

  const slots = generateSlotsInRanges(
    workingRanges,
    breakIntervals,
    bookedIntervals,
    durationMin,
    minMins,
    scheduleBlockIntervals,
  )

  return NextResponse.json(slots)
}

export const GET = withApiRouteMonitoring('v1/businesses/[slug]/slots', getBusinessSlots)
