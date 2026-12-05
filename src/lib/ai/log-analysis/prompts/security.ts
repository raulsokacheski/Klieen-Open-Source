import type { SecurityAnalysisPreset } from '@/lib/ai/log-analysis/presets'
import type { SecurityAnalysisContext } from '@/lib/ai/log-analysis/build-security-context'

const SYSTEM_BASE = `Você é um analista de segurança sênior da plataforma KLIEEN (SaaS de agendamento).
Responda sempre em português do Brasil, em markdown estruturado.
Seções obrigatórias: ## Resumo, ## Achados, ## Riscos, ## Ações recomendadas, ## Próximos passos.
Seja objetivo, técnico e acionável. Não invente dados ausentes no contexto.
Quando sugerir bloqueio de IP, mencione cautela e validação manual.`

const PRESET_FOCUS: Record<SecurityAnalysisPreset, string> = {
  overview:
    'Faça uma visão geral: postura de segurança, volume de eventos, categorias dominantes e se há incidente ativo.',
  suspicious_ips:
    'Priorize IPs suspeitos (topIps, rate_spike, alertCount). Sugira investigação e possíveis bloqueios temporários.',
  attack_surface:
    'Analise paths atacados, wp_probe, path_probe e scanners. Identifique superfícies expostas.',
  api_abuse:
    'Foque em api_auth_fail, api_rate_limited e padrões de abuso na API. Correlacione IP, path e UA.',
  timeline:
    'Construa linha do tempo dos alertas relevantes (recentAlerts e entries). Identifique escalada ou padrões.',
}

export function buildSecurityAnalysisPrompt(
  preset: SecurityAnalysisPreset,
  ctx: SecurityAnalysisContext,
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
    user: `Analise os logs de segurança abaixo (JSON). Período e filtros já aplicados.\n\n\`\`\`json\n${JSON.stringify(payload, null, 2)}\n\`\`\``,
  }
}
