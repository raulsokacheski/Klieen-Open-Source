import { NextRequest, NextResponse } from 'next/server'
import { runPurgeVerificationDocumentsCron } from '@/lib/business/verification-document-cleanup'

/**
 * GET /api/internal/cron/purge-verification-documents
 *
 * Elimina documentos de verificação de titularidade após o prazo de retenção:
 * - active: 7 dias após aprovação
 * - pending_verification: 30 dias após envio
 * - suspended: 90 dias após suspensão
 *
 * Protected by CRON_SECRET:
 *   Authorization: Bearer <CRON_SECRET>
 */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET
  const authHeader = req.headers.get('authorization')

  if (!secret || authHeader !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const result = await runPurgeVerificationDocumentsCron()
    return NextResponse.json(result)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erro interno'
    console.error('[cron/purge-verification-documents]', message)
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
