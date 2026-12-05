import { NextRequest, NextResponse } from 'next/server'

import { requireAdminLogExportAccess } from '@/lib/admin/log-export'
import { runMonitoringLogAnalysis } from '@/lib/ai/log-analysis/run-analysis'
import { assertOpenAiAnalysisRateLimit } from '@/lib/ai/rate-limit'

type AnalyzeBody = {
  preset?: string
  filters?: Record<string, string | undefined>
}

export async function POST(request: NextRequest) {
  const auth = await requireAdminLogExportAccess()
  if (auth instanceof Response) return auth

  const rateError = await assertOpenAiAnalysisRateLimit(auth.userId)
  if (rateError) {
    return NextResponse.json({ error: rateError }, { status: 429 })
  }

  let body: AnalyzeBody
  try {
    body = (await request.json()) as AnalyzeBody
  } catch {
    return NextResponse.json({ error: 'Payload inválido.' }, { status: 400 })
  }

  const preset = body.preset?.trim()
  if (!preset) {
    return NextResponse.json({ error: 'Selecione o tipo de análise.' }, { status: 400 })
  }

  const filters = body.filters ?? {}

  try {
    const result = await runMonitoringLogAnalysis(auth.userId, preset, filters)
    if ('error' in result) {
      return NextResponse.json(result, { status: 400 })
    }
    return NextResponse.json(result)
  } catch (e) {
    console.error('[admin/ai/analyze/monitoring]', e)
    return NextResponse.json({ error: 'Não foi possível gerar a análise.' }, { status: 500 })
  }
}
