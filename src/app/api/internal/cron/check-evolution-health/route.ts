import { NextRequest, NextResponse } from 'next/server'

import { runEvolutionHealthCron } from '@/lib/monitoring/evolution-health-cron'

/**
 * GET /api/internal/cron/check-evolution-health
 *
 * Monitora o servidor Evolution (WhatsApp). Envia alertas imediatos ao detectar
 * queda (Discord + Telegram) e lembretes a cada 3 horas enquanto offline.
 *
 * Protected by CRON_SECRET:
 *   Authorization: Bearer <CRON_SECRET>
 *
 * Recommended schedule: every 5 minutes (vercel.json).
 */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET
  const authHeader = req.headers.get('authorization')

  if (!secret || authHeader !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const result = await runEvolutionHealthCron()
    return NextResponse.json(result)
  } catch (error) {
    console.error('[cron/check-evolution-health]', error)
    return NextResponse.json({ error: 'Internal error' }, { status: 500 })
  }
}
