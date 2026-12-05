import 'server-only'

import { buildMonitoringAnalysisContext } from '@/lib/ai/log-analysis/build-monitoring-context'
import { buildSecurityAnalysisContext } from '@/lib/ai/log-analysis/build-security-context'
import {
  isMonitoringPreset,
  isSecurityPreset,
  MONITORING_PRESET_LABELS,
  SECURITY_PRESET_LABELS,
  type MonitoringAnalysisPreset,
  type SecurityAnalysisPreset,
} from '@/lib/ai/log-analysis/presets'
import { buildMonitoringAnalysisPrompt } from '@/lib/ai/log-analysis/prompts/monitoring'
import { buildSecurityAnalysisPrompt } from '@/lib/ai/log-analysis/prompts/security'
import { getPlatformOpenAiConfig } from '@/lib/ai/config-store'
import { openAiChatCompletion } from '@/lib/ai/openai-client'
import { OPENAI_LOG_ANALYSIS_ACTION } from '@/lib/ai/rate-limit'
import { logAdminAction } from '@/lib/admin-auth'

export type AnalysisResult = {
  report: string
  preset: string
  presetLabel: string
  model: string
  generatedAt: string
  entrySampleSize: number
  totalMatching: number
  truncated: boolean
}

export type AnalysisError = { error: string; configUrl?: string }

async function ensureOpenAiReady(): Promise<
  | { ok: true; config: NonNullable<Awaited<ReturnType<typeof getPlatformOpenAiConfig>>> }
  | AnalysisError
> {
  const config = await getPlatformOpenAiConfig()
  if (!config) {
    return {
      error: 'API OpenAI não configurada. Configure em Integrações → Inteligência artificial.',
      configUrl: '/admin/integracao/ia',
    }
  }
  if (!config.enabled) {
    return {
      error: 'Integração OpenAI desativada. Ative em Integrações → Inteligência artificial.',
      configUrl: '/admin/integracao/ia',
    }
  }
  return { ok: true, config }
}

export async function runSecurityLogAnalysis(
  adminUserId: string,
  presetRaw: string,
  filters: Record<string, string | undefined>,
): Promise<AnalysisResult | AnalysisError> {
  if (!isSecurityPreset(presetRaw)) {
    return { error: 'Tipo de análise inválido.' }
  }
  const preset = presetRaw as SecurityAnalysisPreset

  const ready = await ensureOpenAiReady()
  if ('error' in ready) return ready

  const ctx = await buildSecurityAnalysisContext(filters)
  const { system, user } = buildSecurityAnalysisPrompt(preset, ctx)

  const result = await openAiChatCompletion({
    apiKey: ready.config.apiKey,
    model: ready.config.model,
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
    maxOutputTokens: ready.config.maxOutputTokens,
  })

  if (!result.ok) return { error: result.error }

  await logAdminAction({
    adminUserId,
    action: OPENAI_LOG_ANALYSIS_ACTION,
    resourceType: 'security_logs',
    details: { preset, period: filters.period ?? 'today' },
  })

  return {
    report: result.content,
    preset,
    presetLabel: SECURITY_PRESET_LABELS[preset],
    model: ready.config.model,
    generatedAt: new Date().toISOString(),
    entrySampleSize: ctx.entries.length,
    totalMatching: ctx.totalMatching,
    truncated: ctx.truncated,
  }
}

export async function runMonitoringLogAnalysis(
  adminUserId: string,
  presetRaw: string,
  filters: Record<string, string | undefined>,
): Promise<AnalysisResult | AnalysisError> {
  if (!isMonitoringPreset(presetRaw)) {
    return { error: 'Tipo de análise inválido.' }
  }
  const preset = presetRaw as MonitoringAnalysisPreset

  const ready = await ensureOpenAiReady()
  if ('error' in ready) return ready

  const includeStacks = preset === 'error_investigation'
  const ctx = await buildMonitoringAnalysisContext(filters, includeStacks)
  const { system, user } = buildMonitoringAnalysisPrompt(preset, ctx)

  const result = await openAiChatCompletion({
    apiKey: ready.config.apiKey,
    model: ready.config.model,
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
    maxOutputTokens: ready.config.maxOutputTokens,
  })

  if (!result.ok) return { error: result.error }

  await logAdminAction({
    adminUserId,
    action: OPENAI_LOG_ANALYSIS_ACTION,
    resourceType: 'monitoring_logs',
    details: { preset, period: filters.period ?? 'today' },
  })

  return {
    report: result.content,
    preset,
    presetLabel: MONITORING_PRESET_LABELS[preset],
    model: ready.config.model,
    generatedAt: new Date().toISOString(),
    entrySampleSize: ctx.entries.length,
    totalMatching: ctx.totalMatching,
    truncated: ctx.truncated,
  }
}
