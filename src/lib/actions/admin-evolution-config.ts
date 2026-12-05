'use server'

import { revalidatePath } from 'next/cache'
import { createAdminClient } from '@/lib/db-client/admin'
import { requireAdmin, logAdminAction } from '@/lib/admin-auth'
import { evolutionFetchInstances } from '@/lib/messaging/providers/evolution/instances'
import type { ManagedEvolutionConfig } from '@/lib/messaging/providers/evolution/config-managed'
import { fetchPlatformEvolutionRow } from '@/lib/messaging/providers/evolution/config-store'

const INSTANCE_NAME_RE = /^[a-z0-9-]+$/
const INSTANCE_MAX_LEN = 50
const MIN_API_KEY_LEN = 8

export type AdminEvolutionPlatformConfig = {
  configured: boolean
  managedBaseUrl: string
  officialInstanceName: string
  apiKeyMasked: string
  hasApiKey: boolean
}

export type AdminEvolutionPlatformResult =
  | { error: string }
  | { success: true; message?: string }

function maskToken(token: string): string {
  if (!token) return ''
  if (token.length <= 6) return '••••••'
  return '••••••••' + token.slice(-6)
}

function isMaskedApiKeyInput(value: string): boolean {
  const trimmed = value.trim()
  return trimmed === '' || trimmed.startsWith('•')
}

function normalizeBaseUrl(raw: string): string | null {
  const trimmed = raw.trim().replace(/\/+$/, '')
  if (!trimmed) return null
  try {
    const url = new URL(trimmed)
    if (url.protocol !== 'https:') return null
    return `${url.protocol}//${url.host}${url.pathname.replace(/\/+$/, '')}`
  } catch {
    return null
  }
}

function validateInstanceName(raw: string): string | null {
  const name = raw.trim().toLowerCase()
  if (!name || name.length > INSTANCE_MAX_LEN) return null
  if (!INSTANCE_NAME_RE.test(name)) return null
  return name
}

type ParsedPlatformInput = {
  managedBaseUrl: string
  globalApiKey: string
  officialInstanceName: string
}

async function parsePlatformInput(input: {
  managedBaseUrl: string
  globalApiKey: string
  officialInstanceName: string
  requireApiKey: boolean
}): Promise<{ error: string } | ParsedPlatformInput> {
  const managedBaseUrl = normalizeBaseUrl(input.managedBaseUrl)
  if (!managedBaseUrl) {
    return { error: 'Informe uma URL base válida (https://).' }
  }

  const officialInstanceName = validateInstanceName(input.officialInstanceName)
  if (!officialInstanceName) {
    return { error: 'Nome da instância inválido. Use letras minúsculas, números e hífens (máx. 50).' }
  }

  let globalApiKey = input.globalApiKey.trim()
  if (isMaskedApiKeyInput(globalApiKey)) {
    const row = await fetchPlatformEvolutionRow()
    globalApiKey = String(row?.managed_global_api_key ?? '').trim()
  }

  if (!globalApiKey) {
    if (input.requireApiKey) {
      return { error: 'Informe a API key global da Evolution.' }
    }
    return { error: 'API key global ausente. Informe a chave para continuar.' }
  }

  if (globalApiKey.length < MIN_API_KEY_LEN) {
    return { error: 'API key global inválida.' }
  }

  return { managedBaseUrl, globalApiKey, officialInstanceName }
}

async function testEvolutionConnection(cfg: ManagedEvolutionConfig): Promise<AdminEvolutionPlatformResult> {
  const result = await evolutionFetchInstances(cfg)
  if (!result.ok) return { error: result.clientMessage }
  return { success: true, message: 'Conexão com o servidor Evolution verificada com sucesso.' }
}

export async function getAdminEvolutionPlatformConfig(): Promise<AdminEvolutionPlatformConfig> {
  await requireAdmin('full_access')
  const row = await fetchPlatformEvolutionRow()

  const managedBaseUrl = String(row?.managed_base_url ?? '').trim().replace(/\/+$/, '')
  const globalApiKey = String(row?.managed_global_api_key ?? '').trim()
  const officialInstanceName =
    String(row?.official_instance_name ?? 'klieen-oficial').trim() || 'klieen-oficial'

  return {
    configured: Boolean(managedBaseUrl && globalApiKey),
    managedBaseUrl,
    officialInstanceName,
    apiKeyMasked: maskToken(globalApiKey),
    hasApiKey: Boolean(globalApiKey),
  }
}

export async function adminTestEvolutionPlatformConnection(input: {
  managedBaseUrl: string
  globalApiKey: string
  officialInstanceName: string
}): Promise<AdminEvolutionPlatformResult> {
  await requireAdmin('full_access')

  const parsed = await parsePlatformInput({ ...input, requireApiKey: true })
  if ('error' in parsed) return parsed

  return testEvolutionConnection({
    baseUrl: parsed.managedBaseUrl,
    globalApiKey: parsed.globalApiKey,
  })
}

export async function adminSaveEvolutionPlatformConnection(input: {
  managedBaseUrl: string
  globalApiKey: string
  officialInstanceName: string
}): Promise<AdminEvolutionPlatformResult> {
  const { userId } = await requireAdmin('full_access')

  const existing = await fetchPlatformEvolutionRow()
  const hasExistingKey = Boolean(String(existing?.managed_global_api_key ?? '').trim())

  const parsed = await parsePlatformInput({
    ...input,
    requireApiKey: !hasExistingKey,
  })
  if ('error' in parsed) return parsed

  const test = await testEvolutionConnection({
    baseUrl: parsed.managedBaseUrl,
    globalApiKey: parsed.globalApiKey,
  })
  if ('error' in test) return test

  const admin = createAdminClient()
  const { error } = await admin.from('klieen_official_evolution').upsert(
    {
      id: 1,
      managed_base_url: parsed.managedBaseUrl,
      managed_global_api_key: parsed.globalApiKey,
      official_instance_name: parsed.officialInstanceName,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'id' },
  )

  if (error) return { error: 'Não foi possível salvar a configuração. Tente novamente.' }

  await logAdminAction({
    adminUserId: userId,
    action: 'admin_evolution_platform_config_save',
    resourceType: 'official_whatsapp',
    details: {
      managedBaseUrl: parsed.managedBaseUrl,
      officialInstanceName: parsed.officialInstanceName,
      apiKeyUpdated: !isMaskedApiKeyInput(input.globalApiKey),
    },
  })

  revalidatePath('/admin/integracao/whatsapp/servidor')
  revalidatePath('/admin/integracao/whatsapp/conexao')

  return { success: true, message: 'Configuração do servidor Evolution salva com sucesso.' }
}
