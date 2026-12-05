'use server'

import { revalidatePath } from 'next/cache'

import { fetchPlatformOpenAiRow } from '@/lib/ai/config-store'
import { isOpenAiModel, OPENAI_MODELS, type OpenAiModel } from '@/lib/ai/models'
import { isMaskedApiKeyInput, maskApiKeyPrefix } from '@/lib/ai/mask-api-key'
import { openAiChatCompletion, testOpenAiConnection } from '@/lib/ai/openai-client'
import { logAdminAction, requireAdmin } from '@/lib/admin-auth'
import { createAdminClient } from '@/lib/db-client/admin'

const MIN_API_KEY_LEN = 8

export type AdminOpenAiConfig = {
  configured: boolean
  apiKeyMasked: string
  hasApiKey: boolean
  model: OpenAiModel
  enabled: boolean
  maxOutputTokens: number
}

export type AdminOpenAiResult = { error: string } | { success: true; message?: string }

function parseModel(raw: string): OpenAiModel | null {
  const trimmed = raw.trim()
  if (isOpenAiModel(trimmed)) return trimmed
  return null
}

async function resolveApiKey(inputKey: string): Promise<{ error: string } | { apiKey: string }> {
  let apiKey = inputKey.trim()
  if (isMaskedApiKeyInput(apiKey)) {
    const row = await fetchPlatformOpenAiRow()
    apiKey = String(row?.api_key ?? '').trim()
  }

  if (!apiKey) {
    return { error: 'Informe a API key da OpenAI.' }
  }
  if (apiKey.length < MIN_API_KEY_LEN) {
    return { error: 'API key inválida.' }
  }

  return { apiKey }
}

export async function getAdminOpenAiConfig(): Promise<AdminOpenAiConfig> {
  await requireAdmin('full_access')
  const row = await fetchPlatformOpenAiRow()

  const apiKey = String(row?.api_key ?? '').trim()
  const model = parseModel(String(row?.model ?? 'gpt-4o-mini')) ?? 'gpt-4o-mini'
  const enabled = Boolean(row?.enabled)
  const maxOutputTokens = Math.min(Math.max(Number(row?.max_output_tokens) || 3000, 500), 8000)

  return {
    configured: Boolean(apiKey && enabled),
    apiKeyMasked: maskApiKeyPrefix(apiKey),
    hasApiKey: Boolean(apiKey),
    model,
    enabled,
    maxOutputTokens,
  }
}

export async function adminTestOpenAiConnection(input: {
  apiKey: string
  model: string
}): Promise<AdminOpenAiResult> {
  await requireAdmin('full_access')

  const resolved = await resolveApiKey(input.apiKey)
  if ('error' in resolved) return resolved

  const test = await testOpenAiConnection(resolved.apiKey)
  if (!test.ok) return { error: test.error }

  const model = parseModel(input.model)
  if (!model) return { error: 'Modelo inválido.' }

  const chatTest = await openAiChatCompletion({
    apiKey: resolved.apiKey,
    model,
    messages: [
      { role: 'user', content: 'Responda apenas: OK' },
    ],
    maxOutputTokens: 10,
    temperature: 0,
  })

  if (!chatTest.ok) return { error: chatTest.error }

  return { success: true, message: 'Conexão e modelo verificados com sucesso.' }
}

export async function adminSaveOpenAiConfig(input: {
  apiKey: string
  model: string
  enabled: boolean
  maxOutputTokens: number
}): Promise<AdminOpenAiResult> {
  const { userId } = await requireAdmin('full_access')

  const existing = await fetchPlatformOpenAiRow()
  const hasExistingKey = Boolean(String(existing?.api_key ?? '').trim())

  const resolved = await resolveApiKey(input.apiKey)
  if ('error' in resolved) {
    if (!hasExistingKey) return resolved
    return { error: 'Informe a API key da OpenAI.' }
  }

  const model = parseModel(input.model)
  if (!model) return { error: 'Modelo inválido.' }

  const maxOutputTokens = Math.min(Math.max(Number(input.maxOutputTokens) || 3000, 500), 8000)

  const admin = createAdminClient()
  const { error } = await admin.from('platform_openai_config').upsert(
    {
      id: 1,
      api_key: resolved.apiKey,
      model,
      enabled: Boolean(input.enabled),
      max_output_tokens: maxOutputTokens,
      updated_at: new Date().toISOString(),
      updated_by: userId,
    },
    { onConflict: 'id' },
  )

  if (error) return { error: 'Não foi possível salvar a configuração. Tente novamente.' }

  await logAdminAction({
    adminUserId: userId,
    action: 'admin_openai_config_save',
    resourceType: 'platform_openai_config',
    details: {
      model,
      enabled: Boolean(input.enabled),
      apiKeyUpdated: !isMaskedApiKeyInput(input.apiKey),
    },
  })

  revalidatePath('/admin/integracao/ia')

  return { success: true, message: 'Configuração OpenAI salva com sucesso.' }
}
