import { NextRequest, NextResponse } from 'next/server'
import { runExpireAsaasPendingCheckoutsCron } from '@/lib/billing/asaas/payment-expiry'

/**
 * GET /api/internal/cron/expire-asaas-pending-checkouts
 *
 * Cancela cobranças Asaas pendentes cujo checkout passou do prazo (24h).
 * Remove assinatura no Asaas se nunca houve pagamento confirmado.
 *
 * Protected by CRON_SECRET:
 *   Authorization: Bearer <CRON_SECRET>
 *
 * Recommended schedule: every hour.
 */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET
  const authHeader = req.headers.get('authorization')

  if (!secret || authHeader !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const result = await runExpireAsaasPendingCheckoutsCron()
    return NextResponse.json(result)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erro interno'
    console.error('[cron/expire-asaas-pending-checkouts]', message)
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
