import { NextRequest, NextResponse } from 'next/server'
import { runSendProfessionalAgendaPreviewCron } from '@/lib/notifications/agenda-preview-cron'

/**
 * GET /api/internal/cron/send-professional-agenda-preview
 *
 * Sends day-before agenda summary WhatsApp to professionals with scheduled appointments tomorrow.
 *
 * Protected by CRON_SECRET:
 *   Authorization: Bearer <CRON_SECRET>
 *
 * Recommended schedule: daily around 18:00 BRT (or every 15 min between 18:00–18:15).
 * Envia WhatsApp (se configurado) + push mobile (dono/pro/secretariado com escopo).
 */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET
  const authHeader = req.headers.get('authorization')

  if (!secret || authHeader !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const result = await runSendProfessionalAgendaPreviewCron()
    return NextResponse.json(result)
  } catch (e) {
    console.error('[cron/send-professional-agenda-preview]', e)
    return NextResponse.json({ error: 'Internal error' }, { status: 500 })
  }
}
