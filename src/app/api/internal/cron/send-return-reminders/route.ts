import { NextRequest, NextResponse } from 'next/server'
import { runSendReturnRemindersCron } from '@/lib/notifications/return-reminder-cron'

/**
 * GET /api/internal/cron/send-return-reminders
 *
 * Sends post-consultation return reminders for due recalls.
 *
 * Protected by CRON_SECRET:
 *   Authorization: Bearer <CRON_SECRET>
 *
 * Recommended schedule: once daily (morning BRT).
 */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET
  const authHeader = req.headers.get('authorization')

  if (!secret || authHeader !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const result = await runSendReturnRemindersCron()
    return NextResponse.json(result)
  } catch (e) {
    console.error('[cron/send-return-reminders]', e)
    return NextResponse.json({ error: 'Internal error' }, { status: 500 })
  }
}
