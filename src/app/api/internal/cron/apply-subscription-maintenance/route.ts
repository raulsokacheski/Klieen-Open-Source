import { NextRequest, NextResponse } from 'next/server'

import { runSubscriptionMaintenanceCron } from '@/lib/billing/asaas/subscription-maintenance'

/**
 * GET /api/internal/cron/apply-subscription-maintenance
 *
 * Aplica downgrades de assinatura vencidos (Asaas overdue/cancel, downgrade agendado,
 * plano admin expirado).
 *
 * Protected by CRON_SECRET:
 *   Authorization: Bearer <CRON_SECRET>
 *
 * Recommended schedule: every 2 hours.
 */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET
  const authHeader = req.headers.get('authorization')

  if (!secret || authHeader !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const result = await runSubscriptionMaintenanceCron()
    return NextResponse.json(result)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erro interno'
    console.error('[cron/apply-subscription-maintenance]', message)
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
