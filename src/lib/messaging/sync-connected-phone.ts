import 'server-only'

import type { ManagedEvolutionConfig } from '@/lib/messaging/providers/evolution/config-managed'
import {
  evolutionFetchInstances,
  instanceRowConnectedPhoneDigits,
  instanceRowName,
  parseInstancesPayload,
} from '@/lib/messaging/providers/evolution/instances'
import { formatBrazilPhoneForDisplay } from '@/lib/phone/brazil-mobile-alternate'
import { normalizeBrazilPhoneDigits } from '@/lib/phone/normalize-brazil-phone'

/** Busca dígitos do WhatsApp conectado na instância Evolution (owner JID). */
export async function fetchEvolutionInstanceConnectedDigits(
  cfg: ManagedEvolutionConfig,
  instanceName: string,
): Promise<string | null> {
  const name = instanceName.trim()
  if (!name) return null

  const fetched = await evolutionFetchInstances(cfg, name)
  if (!fetched.ok || !fetched.data) return null

  const rows = parseInstancesPayload(fetched.data)
  const match = rows.find((row) => instanceRowName(row) === name)
  if (!match) return null

  const digits = instanceRowConnectedPhoneDigits(match)
  if (!digits || digits.length < 10) return null

  const normalized = normalizeBrazilPhoneDigits(digits) || digits
  return normalized.length >= 10 ? normalized : null
}

export function formatConnectedWhatsAppDisplay(digits: string | null | undefined): string | null {
  const raw = String(digits ?? '').trim()
  if (!raw) return null
  const normalized = normalizeBrazilPhoneDigits(raw) || raw.replace(/\D/g, '')
  if (!normalized || normalized.length < 10) return null
  return formatBrazilPhoneForDisplay(normalized)
}
