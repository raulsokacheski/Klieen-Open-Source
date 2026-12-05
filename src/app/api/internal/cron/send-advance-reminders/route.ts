import { NextRequest, NextResponse } from 'next/server'
import { runSendAdvanceRemindersCron } from '@/lib/notifications/advance-reminder-cron'

/**
 * GET /api/internal/cron/send-advance-reminders
 *
 * Sends automatic WhatsApp reminders (24h + near) for scheduled bookings.
 *
 * Protected by CRON_SECRET:
 *   Authorization: Bearer <CRON_SECRET>
 *
 * Recommended schedule: every 15 minutes (configured in vercel.json).
 */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET
  const authHeader = req.headers.get('authorization')

  if (!secret || authHeader !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const result = await runSendAdvanceRemindersCron()
    return NextResponse.json(result)
  } catch (e) {
    console.error('[cron/send-advance-reminders]', e)
    return NextResponse.json({ error: 'Internal error' }, { status: 500 })
  }
}
