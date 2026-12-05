export const SECURITY_ANALYSIS_PRESETS = [
  'overview',
  'suspicious_ips',
  'attack_surface',
  'api_abuse',
  'timeline',
] as const

export type SecurityAnalysisPreset = (typeof SECURITY_ANALYSIS_PRESETS)[number]

export const MONITORING_ANALYSIS_PRESETS = [
  'overview',
  'performance',
  'error_investigation',
  'client_vs_server',
  'correlation',
] as const

export type MonitoringAnalysisPreset = (typeof MONITORING_ANALYSIS_PRESETS)[number]

export const SECURITY_PRESET_LABELS: Record<SecurityAnalysisPreset, string> = {
  overview: 'Visão geral',
  suspicious_ips: 'IPs suspeitos',
  attack_surface: 'Superfície de ataque',
  api_abuse: 'Abuso de API',
  timeline: 'Linha do tempo',
}

export const SECURITY_PRESET_DESCRIPTIONS: Record<SecurityAnalysisPreset, string> = {
  overview: 'Postura, volume e resumo executivo do período.',
  suspicious_ips: 'IPs com pico, rate spike e sugestões de bloqueio.',
  attack_surface: 'Paths atacados, varreduras WP e probes.',
  api_abuse: 'Falhas de auth, rate limit e padrões por IP/UA.',
  timeline: 'Sequência temporal dos alertas mais relevantes.',
}

export const MONITORING_PRESET_LABELS: Record<MonitoringAnalysisPreset, string> = {
  overview: 'Visão geral',
  performance: 'Performance e lentidão',
  error_investigation: 'Investigação de erros',
  client_vs_server: 'Cliente vs servidor',
  correlation: 'Correlação de eventos',
}

export const MONITORING_PRESET_DESCRIPTIONS: Record<MonitoringAnalysisPreset, string> = {
  overview: 'Erros, lentidão e prioridades de ação.',
  performance: 'Rotas lentas, p95 e gargalos.',
  error_investigation: 'Mensagens frequentes e stacks amostrados.',
  client_vs_server: '4xx vs 5xx e hipóteses de causa.',
  correlation: 'Agrupamento por correlation_id ou session_id.',
}

export function isSecurityPreset(value: string): value is SecurityAnalysisPreset {
  return (SECURITY_ANALYSIS_PRESETS as readonly string[]).includes(value)
}

export function isMonitoringPreset(value: string): value is MonitoringAnalysisPreset {
  return (MONITORING_ANALYSIS_PRESETS as readonly string[]).includes(value)
}
