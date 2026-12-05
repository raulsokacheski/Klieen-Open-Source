import 'server-only'

import { createAdminClient } from '@/lib/db-client/admin'
import {
  evolutionFindChats,
  type EvolutionChatSummary,
} from '@/lib/messaging/providers/evolution/chats'
import { evolutionFindContacts } from '@/lib/messaging/providers/evolution/contacts'
import { fetchPlatformEvolutionRow } from '@/lib/messaging/providers/evolution/config-store'
import { brazilMobileAlternateDigits } from '@/lib/phone/brazil-mobile-alternate'
import { normalizeBrazilPhoneDigits } from '@/lib/phone/normalize-brazil-phone'
import {
  assessHistoryRisk,
  shouldBlockHistoryRisk,
  whatsAppSecurityBlockedCopy,
  WHATSAPP_HISTORY_SYNC_ATTEMPTS,
  WHATSAPP_HISTORY_SYNC_DELAY_MS,
  type WhatsAppHistoryRisk,
  type WhatsAppSecurityBlockedPayload,
  type WhatsAppSecurityRejectReason,
} from '@/lib/messaging/whatsapp-security-shared'

export type {
  WhatsAppHistoryRisk,
  WhatsAppSecurityBlockedPayload,
  WhatsAppSecurityRejectReason,
} from '@/lib/messaging/whatsapp-security-shared'

export {
  assessHistoryRisk,
  shouldBlockHistoryRisk,
  whatsAppSecurityBlockedCopy,
  WHATSAPP_SECURITY_ORIENTATION_BULLETS,
  MIN_WHATSAPP_CHAT_COUNT,
  MIN_WHATSAPP_OLDEST_CHAT_AGE_DAYS,
  MIN_WHATSAPP_CONTACT_COUNT,
  WHATSAPP_HISTORY_SYNC_ATTEMPTS,
  WHATSAPP_HISTORY_SYNC_DELAY_MS,
} from '@/lib/messaging/whatsapp-security-shared'

export type WhatsAppSecuritySnapshot = {
  phone_digits: string
  chat_count: number
  contact_count: number
  oldest_chat_at: string | null
  oldest_chat_age_days: number | null
  history_risk: WhatsAppHistoryRisk
  history_sync_attempts: number
  duplicate_business_id?: string
  checked_at: string
}

export type WhatsAppSecurityResult =
  | { ok: true; snapshot: WhatsAppSecuritySnapshot }
  | {
      ok: false
      reason: WhatsAppSecurityRejectReason
      snapshot?: WhatsAppSecuritySnapshot
      blocked: WhatsAppSecurityBlockedPayload
    }

function phoneDigitVariants(digits: string): string[] {
  const normalized = normalizeBrazilPhoneDigits(digits) || digits.replace(/\D/g, '')
  if (!normalized) return []
  const variants = new Set<string>([normalized])
  const alt = brazilMobileAlternateDigits(normalized)
  if (alt) variants.add(alt)
  return [...variants]
}

function phonesMatch(a: string, b: string): boolean {
  const va = phoneDigitVariants(a)
  const vb = phoneDigitVariants(b)
  return va.some((x) => vb.includes(x))
}

function daysBetween(from: Date, to: Date): number {
  const ms = to.getTime() - from.getTime()
  return Math.floor(ms / (24 * 60 * 60 * 1000))
}

function buildSnapshotBase(phoneDigits: string): WhatsAppSecuritySnapshot {
  return {
    phone_digits: phoneDigits,
    chat_count: 0,
    contact_count: 0,
    oldest_chat_at: null,
    oldest_chat_age_days: null,
    history_risk: 'inconclusive',
    history_sync_attempts: 0,
    checked_at: new Date().toISOString(),
  }
}

function mergeChatSummaries(chats: EvolutionChatSummary[]): EvolutionChatSummary[] {
  const byJid = new Map<string, EvolutionChatSummary>()
  for (const chat of chats) {
    const existing = byJid.get(chat.remoteJid)
    if (!existing) {
      byJid.set(chat.remoteJid, chat)
      continue
    }
    const createdAt =
      existing.createdAt && chat.createdAt
        ? existing.createdAt.getTime() <= chat.createdAt.getTime()
          ? existing.createdAt
          : chat.createdAt
        : existing.createdAt ?? chat.createdAt
    const updatedAt =
      existing.updatedAt && chat.updatedAt
        ? existing.updatedAt.getTime() >= chat.updatedAt.getTime()
          ? existing.updatedAt
          : chat.updatedAt
        : existing.updatedAt ?? chat.updatedAt
    byJid.set(chat.remoteJid, { ...existing, createdAt, updatedAt })
  }
  return [...byJid.values()]
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function fetchSyncedHistorySnapshot(input: {
  serverUrl: string
  instanceName: string
  apiKey: string
}): Promise<
  | { ok: true; history: ReturnType<typeof analyzeChats>; contact_count: number; attempts: number }
  | { ok: false }
> {
  let mergedChats: EvolutionChatSummary[] = []
  let contactCount = 0
  let chatsAvailable = false
  let contactsAvailable = false

  for (let attempt = 1; attempt <= WHATSAPP_HISTORY_SYNC_ATTEMPTS; attempt++) {
    const [chatsResult, contactsResult] = await Promise.all([
      evolutionFindChats(input.serverUrl, input.instanceName, input.apiKey),
      evolutionFindContacts(input.serverUrl, input.instanceName, input.apiKey),
    ])

    if (chatsResult.ok) {
      chatsAvailable = true
      mergedChats = mergeChatSummaries([...mergedChats, ...chatsResult.data])
    }
    if (contactsResult.ok) {
      contactsAvailable = true
      contactCount = Math.max(contactCount, contactsResult.data)
    }

    const history = analyzeChats(mergedChats)
    const risk = assessHistoryRisk({
      ...history,
      contact_count: contactCount,
    })

    if (risk === 'ok' || attempt === WHATSAPP_HISTORY_SYNC_ATTEMPTS) {
      return {
        ok: true,
        history,
        contact_count: contactCount,
        attempts: attempt,
      }
    }

    if (attempt < WHATSAPP_HISTORY_SYNC_ATTEMPTS) {
      await sleep(WHATSAPP_HISTORY_SYNC_DELAY_MS)
    }
  }

  if (!chatsAvailable && !contactsAvailable) return { ok: false }

  return {
    ok: true,
    history: analyzeChats(mergedChats),
    contact_count: contactCount,
    attempts: WHATSAPP_HISTORY_SYNC_ATTEMPTS,
  }
}

function analyzeChats(
  chats: EvolutionChatSummary[],
): Pick<WhatsAppSecuritySnapshot, 'chat_count' | 'oldest_chat_at' | 'oldest_chat_age_days'> {
  const now = new Date()
  let oldest: Date | null = null

  for (const chat of chats) {
    const candidates = [chat.createdAt, chat.updatedAt].filter((d): d is Date => d instanceof Date)
    for (const d of candidates) {
      if (!oldest || d.getTime() < oldest.getTime()) oldest = d
    }
  }

  return {
    chat_count: chats.length,
    oldest_chat_at: oldest ? oldest.toISOString() : null,
    oldest_chat_age_days: oldest ? daysBetween(oldest, now) : null,
  }
}

async function findDuplicateBusinessId(
  phoneDigits: string,
  currentBusinessId: string,
): Promise<string | null> {
  const admin = createAdminClient()

  const platformRow = await fetchPlatformEvolutionRow()
  const officialDigits = String(platformRow?.connected_whatsapp_digits ?? '').trim()
  if (officialDigits && phonesMatch(phoneDigits, officialDigits)) {
    return '__official__'
  }

  const { data: rows } = await admin
    .from('business_evolution_integrations')
    .select('business_id, connected_whatsapp_digits')
    .not('connected_whatsapp_digits', 'is', null)

  for (const row of rows ?? []) {
    if (row.business_id === currentBusinessId) continue
    const other = String(row.connected_whatsapp_digits ?? '').trim()
    if (!other) continue
    if (phonesMatch(phoneDigits, other)) return String(row.business_id)
  }

  return null
}

export async function runWhatsAppSecurityCheck(input: {
  businessId: string
  serverUrl: string
  instanceName: string
  apiKey: string
  phoneDigits: string
}): Promise<WhatsAppSecurityResult> {
  const phoneDigits =
    normalizeBrazilPhoneDigits(input.phoneDigits) ||
    String(input.phoneDigits ?? '').replace(/\D/g, '')

  if (!phoneDigits || phoneDigits.length < 10) {
    const blocked = whatsAppSecurityBlockedCopy('check_unavailable')
    return { ok: false, reason: 'check_unavailable', blocked }
  }

  const duplicateId = await findDuplicateBusinessId(phoneDigits, input.businessId)
  if (duplicateId) {
    const snapshot: WhatsAppSecuritySnapshot = {
      ...buildSnapshotBase(phoneDigits),
      duplicate_business_id: duplicateId === '__official__' ? 'klieen_official' : duplicateId,
    }
    const blocked = whatsAppSecurityBlockedCopy('duplicate_number')
    return { ok: false, reason: 'duplicate_number', snapshot, blocked }
  }

  const synced = await fetchSyncedHistorySnapshot({
    serverUrl: input.serverUrl,
    instanceName: input.instanceName,
    apiKey: input.apiKey,
  })

  if (!synced.ok) {
    const blocked = whatsAppSecurityBlockedCopy('check_unavailable')
    return { ok: false, reason: 'check_unavailable', blocked }
  }

  const historyRisk = assessHistoryRisk({
    ...synced.history,
    contact_count: synced.contact_count,
  })
  const snapshot: WhatsAppSecuritySnapshot = {
    ...buildSnapshotBase(phoneDigits),
    ...synced.history,
    contact_count: synced.contact_count,
    history_risk: historyRisk,
    history_sync_attempts: synced.attempts,
  }

  if (shouldBlockHistoryRisk(historyRisk)) {
    const blocked = whatsAppSecurityBlockedCopy('low_history')
    return { ok: false, reason: 'low_history', snapshot, blocked }
  }

  return { ok: true, snapshot }
}
