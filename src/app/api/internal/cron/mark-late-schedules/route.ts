import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/db-client/admin'

/**
 * GET /api/internal/cron/mark-late-schedules
 *
 * Marks booking_requests with status='scheduled' as 'late' when their
 * preferred_date + preferred_time + business late_tolerance_minutes has passed.
 * Businesses with late_tolerance_minutes = 0 ("Nunca") are skipped — manual only.
 *
 * Protected by CRON_SECRET — set the Authorization header:
 *   Authorization: Bearer <CRON_SECRET>
 */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET
  const authHeader = req.headers.get('authorization')

  if (!secret || authHeader !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const supabase = createAdminClient()
  const { data, error } = await supabase.rpc('mark_late_schedules')

  if (error) {
    console.error('[cron/mark-late-schedules]', error.message)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({ updated: Number(data ?? 0) })
}
