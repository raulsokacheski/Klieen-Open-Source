import 'server-only'

import { createAdminClient } from '@/lib/db-client/admin'
import {
  getManagedEvolutionConfig,
  getOfficialEvolutionConfig,
} from '@/lib/messaging/providers/evolution'
import {
  evolutionFetchInstances,
  instanceRowApiKey,
  instanceRowName,
  parseInstancesPayload,
} from '@/lib/messaging/providers/evolution/instances'
import type { MessagingInstanceCredentials } from '@/lib/messaging/types'
import {
  shouldUseClientWhatsApp,
  type BusinessWhatsAppIntegration,
} from '@/lib/messaging/client-whatsapp-policy'

export type { BusinessWhatsAppIntegration }
export { shouldUseClientWhatsApp }

async function fetchBusinessIntegrationRow(
  businessId: string,
): Promise<BusinessWhatsAppIntegration | null> {
  const admin = createAdminClient()
  const { data } = await admin
    .from('business_evolution_integrations')
    .select('server_url, instance_name, api_key, wa_enabled')
    .eq('business_id', businessId)
    .maybeSingle()

  if (!data) return null

  const serverUrl = String(data.server_url ?? '').trim()
  const instanceName = String(data.instance_name ?? '').trim()
  const apiKey = String(data.api_key ?? '').trim()

  return {
    serverUrl,
    instanceName,
    apiKey,
    waEnabled: Boolean(data.wa_enabled),
  }
}

/** True quando o envio nativo sai pelo WhatsApp da clínica (não pela instância KLIEEN). */
export async function businessUsesClientWhatsApp(businessId: string): Promise<boolean> {
  return shouldUseClientWhatsApp(await fetchBusinessWhatsAppCredentials(businessId))
}

export async function fetchBusinessWhatsAppCredentials(
  businessId: string,
): Promise<BusinessWhatsAppIntegration | null> {
  return fetchBusinessIntegrationRow(businessId)
}

/** Instância oficial KLIEEN (quando o cliente não usa WhatsApp próprio). */
export async function fetchOfficialWhatsAppCredentials(): Promise<MessagingInstanceCredentials | null> {
  const official = await getOfficialEvolutionConfig()
  const managed = await getManagedEvolutionConfig()
  if (!official || !managed) return null

  const instances = await evolutionFetchInstances(
    {
      baseUrl: official.baseUrl,
      globalApiKey: managed.globalApiKey,
    },
    official.instanceName,
  )
  if (!instances.ok || !instances.data) return null

  const rows = parseInstancesPayload(instances.data)
  const found = rows.find((row) => instanceRowName(row) === official.instanceName)
  const apiKey = found ? instanceRowApiKey(found) : ''
  if (!apiKey) return null

  return {
    serverUrl: official.baseUrl,
    instanceName: official.instanceName,
    apiKey,
  }
}

/**
 * Credenciais para notificações de agendamento:
 * 1) WhatsApp do cliente (`wa_enabled`)
 * 2) Instância oficial KLIEEN
 */
export async function resolveBookingWhatsAppCredentials(
  businessId: string,
): Promise<MessagingInstanceCredentials | null> {
  const client = await fetchBusinessWhatsAppCredentials(businessId)

  if (shouldUseClientWhatsApp(client)) {
    return {
      serverUrl: client.serverUrl,
      instanceName: client.instanceName,
      apiKey: client.apiKey,
    }
  }
  return fetchOfficialWhatsAppCredentials()
}
