import 'server-only'

import { createAdminClient } from '@/lib/db-client/admin'

import { OPENAI_DEFAULT_MODEL, isOpenAiModel, type OpenAiModel } from '@/lib/ai/models'

export type PlatformOpenAiConfigRow = {
  id: number
  api_key: string
  model: string
  enabled: boolean
  max_output_tokens: number
  updated_at: string
  updated_by: string | null
}

export type PlatformOpenAiConfig = {
  apiKey: string
  model: OpenAiModel
  enabled: boolean
  maxOutputTokens: number
}

const DEFAULT_MODEL: OpenAiModel = OPENAI_DEFAULT_MODEL

function parseModel(raw: string): OpenAiModel {
  const trimmed = raw.trim()
  if (isOpenAiModel(trimmed)) return trimmed
  return DEFAULT_MODEL
}

export async function fetchPlatformOpenAiRow(): Promise<PlatformOpenAiConfigRow | null> {
  const supabase = createAdminClient()
  const { data, error } = await supabase
    .from('platform_openai_config')
    .select('*')
    .eq('id', 1)
    .maybeSingle()

  if (error) {
    console.error('[fetchPlatformOpenAiRow]', error.message)
    return null
  }

  return data as PlatformOpenAiConfigRow | null
}

export async function getPlatformOpenAiConfig(): Promise<PlatformOpenAiConfig | null> {
  const row = await fetchPlatformOpenAiRow()
  if (!row) return null

  const apiKey = String(row.api_key ?? '').trim()
  if (!apiKey) return null

  return {
    apiKey,
    model: parseModel(String(row.model ?? DEFAULT_MODEL)),
    enabled: Boolean(row.enabled),
    maxOutputTokens: Math.min(Math.max(Number(row.max_output_tokens) || 3000, 500), 8000),
  }
}
