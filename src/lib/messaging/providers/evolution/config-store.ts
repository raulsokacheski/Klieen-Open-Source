import 'server-only'

import { cache } from 'react'
import { createAdminClient } from '@/lib/db-client/admin'
import type { ManagedEvolutionConfig } from '@/lib/messaging/providers/evolution/config-managed'
import type { OfficialEvolutionConfig } from '@/lib/messaging/providers/evolution/config-official'

export type PlatformEvolutionRow = {
  managed_base_url: string | null
  managed_global_api_key: string | null
  official_instance_name: string | null
  connected_whatsapp_digits: string | null
}

const DEFAULT_OFFICIAL_INSTANCE = 'klieen-oficial'

export const fetchPlatformEvolutionRow = cache(async (): Promise<PlatformEvolutionRow | null> => {
  const admin = createAdminClient()
  const { data, error } = await admin
    .from('klieen_official_evolution')
    .select('managed_base_url, managed_global_api_key, official_instance_name, connected_whatsapp_digits')
    .eq('id', 1)
    .maybeSingle()

  if (error || !data) return null
  return data as PlatformEvolutionRow
})

export async function getManagedEvolutionConfig(): Promise<ManagedEvolutionConfig | null> {
  const row = await fetchPlatformEvolutionRow()
  if (!row) return null

  const baseUrl = String(row.managed_base_url ?? '').trim().replace(/\/+$/, '')
  const globalApiKey = String(row.managed_global_api_key ?? '').trim()
  if (!baseUrl || !globalApiKey) return null

  return { baseUrl, globalApiKey }
}

export async function getOfficialEvolutionConfig(): Promise<OfficialEvolutionConfig | null> {
  const managed = await getManagedEvolutionConfig()
  if (!managed) return null

  const row = await fetchPlatformEvolutionRow()
  const instanceName = (
    row?.official_instance_name?.trim() || DEFAULT_OFFICIAL_INSTANCE
  ).trim()
  if (!instanceName) return null

  return {
    baseUrl: managed.baseUrl,
    instanceName,
  }
}

export async function isManagedEvolutionConfigured(): Promise<boolean> {
  return (await getManagedEvolutionConfig()) !== null
}

export async function isOfficialEvolutionConfigured(): Promise<boolean> {
  return (await getOfficialEvolutionConfig()) !== null
}
