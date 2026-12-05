import type { MonitoringAnalysisPreset } from '@/lib/ai/log-analysis/presets'
import type { MonitoringAnalysisContext } from '@/lib/ai/log-analysis/build-monitoring-context'

const SYSTEM_BASE = `Você é um engenheiro de confiabilidade (SRE) da plataforma KLIEEN (SaaS Next.js + Supabase).
Responda sempre em português do Brasil, em markdown estruturado.
Seções obrigatórias: ## Resumo, ## Achados, ## Riscos, ## Ações recomendadas, ## Próximos passos.
Seja objetivo e priorize impacto ao usuário. Não invente dados ausentes no contexto.`

const PRESET_FOCUS: Record<MonitoringAnalysisPreset, string> = {
  overview:
    'Visão geral de saúde: erros, lentidão, rotas problemáticas e prioridades de correção.',
  performance:
    'Analise topSlowPaths (p95), digest.authBreakdown (claims vs getUser, authMs), slow_request, slow_query, web_vital e page_load. Identifique gargalos.',
  error_investigation:
    'Investigue topMessages, erros frequentes e stacks (quando presentes). Sugira causas prováveis.',
  client_vs_server:
    'Compare clientErrors vs serverErrors, status 4xx vs 5xx. Separe problemas de frontend e backend.',
  correlation:
    'Agrupe eventos por correlation_id e session_id. Reconstrua fluxo de uma requisição/sessão problemática.',
}

export function buildMonitoringAnalysisPrompt(
  preset: MonitoringAnalysisPreset,
  ctx: MonitoringAnalysisContext,
): { system: string; user: string } {
  const payload = {
    preset,
    period: { from: ctx.from, to: ctx.to },
    filters: ctx.filters,
    totalMatching: ctx.totalMatching,
    sampleSize: ctx.entries.length,
    truncated: ctx.truncated,
    digest: ctx.digest,
    sampleEntries: ctx.entries,
  }

  return {
    system: `${SYSTEM_BASE}\n\nFoco desta análise: ${PRESET_FOCUS[preset]}`,
    user: `Analise os logs de monitoramento abaixo (JSON). Período e filtros já aplicados.\n\n\`\`\`json\n${JSON.stringify(payload, null, 2)}\n\`\`\``,
  }
}
