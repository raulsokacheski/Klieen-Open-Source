import { NextRequest, NextResponse } from 'next/server'
import { mobileAuthErrorResponse } from '@/lib/api/mobile-auth-response'
import { createMobileUserClient, getMobileUser } from '@/lib/db-client/mobile'
import { withApiRouteMonitoring } from '@/lib/monitoring/with-api-route'

/**
 * GET /api/v1/me/bookings
 *
 * Returns all booking requests linked to the authenticated user's account.
 * Query params:
 *   status   filter by status (pending|contacted|scheduled|cancelled)
 *   limit    max results (default 20, max 100)
 *   offset   pagination offset (default 0)
 */
async function getMeBookings(req: NextRequest) {
  const { user, token, error: authErr, errorCode } = await getMobileUser(req)
  if (authErr || !user || !token) {
    return mobileAuthErrorResponse(authErr ?? 'Unauthorized', errorCode)
  }

  const { searchParams } = req.nextUrl
  const status = searchParams.get('status')
  const limit  = Math.min(parseInt(searchParams.get('limit') ?? '20') || 20, 100)
  const offset = parseInt(searchParams.get('offset') ?? '0') || 0

  const validStatuses = ['pending', 'contacted', 'scheduled', 'cancelled']
  if (status && !validStatuses.includes(status)) {
    return NextResponse.json({ error: 'invalid status filter' }, { status: 400 })
  }

  const supabase = createMobileUserClient(token)

  const qb = supabase
    .from('booking_requests')
    .select(`
      id, patient_name, patient_phone,
      preferred_date, preferred_time,
      service_name, service_duration_min,
      professional_name, location_name,
      notes, status, created_at,
      businesses ( name, slug )
    `)
    .eq('user_id', user.id)
    .order('preferred_date', { ascending: false })
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1)

  if (status) qb.eq('status', status)

  const { data, error } = await qb

  if (error) {
    return NextResponse.json({ error: 'Failed to fetch bookings' }, { status: 500 })
  }

  return NextResponse.json(data ?? [])
}

export const GET = withApiRouteMonitoring('v1/me/bookings', getMeBookings)
