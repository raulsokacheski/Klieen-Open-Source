'use server'

import { revalidatePath } from 'next/cache'
import { createAdminClient } from '@/lib/db-client/admin'
import { getUserBusiness } from '@/lib/actions/business'
import { getAccountBusinessContext } from '@/lib/actions/account-context'
import { assertOwnerOrSecretariadoModule, integrationScopedDb } from '@/lib/secretariado/access'
import {
  buildDeliveryNote,
  evolution,
  messagingFeatures,
  sendWhatsAppText,
} from '@/lib/messaging'

const {
  buildManagedEvolutionInstanceName,
  evolutionConnectInstance,
  evolutionConnectionState,
  evolutionCreateInstance,
  evolutionDeleteInstance,
  evolutionFetchInstances,
  extractQrBase64FromConnectPayload,
  getManagedEvolutionConfig,
  getOfficialEvolutionConfig,
  instanceRowApiKey,
  instanceRowName,
  instanceRowState,
  parseInstancesPayload,
  pingManagedEvolutionServer,
} = evolution
import { normalizeBrazilPhoneDigits } from '@/lib/phone/normalize-brazil-phone'
import {
  fetchEvolutionInstanceConnectedDigits,
  formatConnectedWhatsAppDisplay,
} from '@/lib/messaging/sync-connected-phone'
import {
  runWhatsAppSecurityCheck,
  type WhatsAppSecurityRejectReason,
  type WhatsAppSecuritySnapshot,
} from '@/lib/messaging/whatsapp-security-check'
import type { WhatsAppSecurityBlockedPayload } from '@/lib/messaging/whatsapp-security-shared'
import { brazilMobileAlternateDigits } from '@/lib/phone/brazil-mobile-alternate'

export type { WhatsAppSecurityBlockedPayload } from '@/lib/messaging/whatsapp-security-shared'

async function resolveIntegrationBusinessContext(): Promise<
  { error: string } | { businessId: string; slug: string }
> {
  const gate = await assertOwnerOrSecretariadoModule('b_integration_whatsapp')
  if ('error' in gate) return { error: gate.error }

  const owned = await getUserBusiness()
  if (owned && owned.id === gate.ctx.businessId) {
    return { businessId: owned.id, slug: owned.slug }
  }

  const admin = createAdminClient()
  const { data } = await admin
    .from('businesses')
    .select('id, slug')
    .eq('id', gate.ctx.businessId)
    .maybeSingle()
  if (!data?.slug) return { error: 'Negócio não encontrado.' }
  return { businessId: data.id, slug: data.slug }
}

// ── Types ─────────────────────────────────────────────────────────────────────

export type IntegrationFormState =
  | { error: string }
  | { success: true; message?: string }
  | undefined

export interface EvolutionIntegrationRow {
  id: string
  business_id: string
  server_url: string
  instance_name: string
  /** API key — masked to last 6 chars when returned to the client */
  api_key_masked: string
  wa_enabled: boolean
  wa_test_to: string
  /** Dígitos da sessão WhatsApp pareada (persistido na conexão). */
  connected_whatsapp_digits: string | null
  /** Telefone formatado para exibição (derivado de connected_whatsapp_digits). */
  connected_whatsapp_display: string | null
  wa_security_status: 'pending' | 'approved' | 'rejected' | null
  wa_security_rejected_reason: WhatsAppSecurityRejectReason | null
  created_at: string
  updated_at: string
}

export type EvolutionPairingState =
  | { error: string }
  | {
      success: true
      /** Base64 puro (sem prefixo data:) */
      qrcodeBase64?: string
      connected: boolean
      instanceName: string
      securityBlocked?: WhatsAppSecurityBlockedPayload
    }

export type EvolutionConnectionStatusState =
  | { error: string }
  | {
      success: true
      connected: boolean
      instanceName: string
      securityBlocked?: WhatsAppSecurityBlockedPayload
    }

export type EvolutionRefreshQrState =
  | { error: string }
  | { success: true; qrcodeBase64?: string; connected?: boolean }

export type KlieenNativeServerStatus =
  | { success: true; configured: boolean; connected: boolean }
  | { error: string }

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Return only the last 6 characters of a secret, prefixed with asterisks */
function maskToken(token: string): string {
  if (!token) return ''
  if (token.length <= 6) return '••••••'
  return '••••••••' + token.slice(-6)
}

async function setBusinessConnectedWhatsAppDigits(
  businessId: string,
  digits: string | null,
): Promise<void> {
  const supabase = await integrationScopedDb()
  await supabase
    .from('business_evolution_integrations')
    .update({ connected_whatsapp_digits: digits })
    .eq('business_id', businessId)
}

/**
 * Atualiza o último número pareado só quando a Evolution devolve dígitos válidos.
 * Não grava `null`: falha/atraso no owner JID não pode apagar o número conhecido
 * (isso quebrava templates, checklist e o atalho de segurança na reconexão).
 */
async function syncBusinessConnectedWhatsAppFromEvolution(
  businessId: string,
  instanceName: string,
): Promise<string | null> {
  const cfg = await getManagedEvolutionConfig()
  if (!cfg) return null
  const digits = await fetchEvolutionInstanceConnectedDigits(cfg, instanceName)
  if (!digits) return null
  await setBusinessConnectedWhatsAppDigits(businessId, digits)
  return digits
}

function phonesMatchForSecurity(a: string, b: string): boolean {
  const na = normalizeBrazilPhoneDigits(a) || String(a).replace(/\D/g, '')
  const nb = normalizeBrazilPhoneDigits(b) || String(b).replace(/\D/g, '')
  if (!na || !nb) return false
  if (na === nb) return true
  const altA = brazilMobileAlternateDigits(na)
  const altB = brazilMobileAlternateDigits(nb)
  return (altA !== null && altA === nb) || (altB !== null && altB === na)
}

type SecurityGateResult =
  | { approved: true }
  | { approved: false; blocked: WhatsAppSecurityBlockedPayload }

async function persistSecurityApproved(
  businessId: string,
  snapshot: WhatsAppSecuritySnapshot,
): Promise<void> {
  const supabase = await integrationScopedDb()
  await supabase
    .from('business_evolution_integrations')
    .update({
      wa_security_status: 'approved',
      wa_security_rejected_reason: null,
      wa_security_checked_at: snapshot.checked_at,
      wa_security_snapshot: snapshot,
    })
    .eq('business_id', businessId)
}

/** Rejeição de segurança: desliga envio próprio e esquece o número (único clear intencional, além de apagar a integração). */
async function persistSecurityRejected(
  businessId: string,
  reason: WhatsAppSecurityRejectReason,
  snapshot: WhatsAppSecuritySnapshot | undefined,
): Promise<void> {
  const supabase = await integrationScopedDb()
  await supabase
    .from('business_evolution_integrations')
    .update({
      wa_security_status: 'rejected',
      wa_security_rejected_reason: reason,
      wa_security_checked_at: new Date().toISOString(),
      wa_security_snapshot: snapshot ?? null,
      connected_whatsapp_digits: null,
      wa_enabled: false,
    })
    .eq('business_id', businessId)
}

async function runPostConnectionSecurityGate(input: {
  businessId: string
  instanceName: string
  apiKey: string
  serverUrl: string
  phoneDigits: string
}): Promise<SecurityGateResult> {
  const supabase = await integrationScopedDb()
  const { data: row } = await supabase
    .from('business_evolution_integrations')
    .select('wa_security_status, connected_whatsapp_digits')
    .eq('business_id', input.businessId)
    .maybeSingle()

  const storedDigits = String(row?.connected_whatsapp_digits ?? '').trim()
  if (
    row?.wa_security_status === 'approved' &&
    storedDigits &&
    phonesMatchForSecurity(storedDigits, input.phoneDigits)
  ) {
    return { approved: true }
  }

  if (
    row?.wa_security_status == null &&
    storedDigits &&
    phonesMatchForSecurity(storedDigits, input.phoneDigits)
  ) {
    await persistSecurityApproved(input.businessId, {
      phone_digits: input.phoneDigits,
      chat_count: 0,
      contact_count: 0,
      oldest_chat_at: null,
      oldest_chat_age_days: null,
      history_risk: 'inconclusive',
      history_sync_attempts: 0,
      checked_at: new Date().toISOString(),
    })
    return { approved: true }
  }

  const result = await runWhatsAppSecurityCheck(input)
  if (result.ok) {
    await persistSecurityApproved(input.businessId, result.snapshot)
    return { approved: true }
  }

  const cfg = await getManagedEvolutionConfig()
  if (cfg) {
    await evolutionDeleteInstance(cfg, input.instanceName)
  }
  await persistSecurityRejected(input.businessId, result.reason, result.snapshot)
  revalidatePath('/b/dashboard/integration')
  return { approved: false, blocked: result.blocked }
}

async function afterBusinessWhatsAppSessionConnected(
  businessId: string,
  instanceName: string,
  options?: { serverUrl?: string; apiKey?: string },
): Promise<SecurityGateResult> {
  const digits = await syncBusinessConnectedWhatsAppFromEvolution(businessId, instanceName)
  if (!digits) return { approved: true }

  const supabase = await integrationScopedDb()
  const { data: row } = await supabase
    .from('business_evolution_integrations')
    .select('server_url, api_key')
    .eq('business_id', businessId)
    .maybeSingle()

  const serverUrl = options?.serverUrl?.trim() || String(row?.server_url ?? '').trim()
  const apiKey = options?.apiKey?.trim() || String(row?.api_key ?? '').trim()
  if (!serverUrl || !apiKey) return { approved: true }

  return runPostConnectionSecurityGate({
    businessId,
    instanceName,
    apiKey,
    serverUrl,
    phoneDigits: digits,
  })
}

async function finalizeConnectedPairing(
  businessId: string,
  cfg: { baseUrl: string },
  instanceName: string,
  apiKey: string,
): Promise<EvolutionPairingState> {
  const gate = await afterBusinessWhatsAppSessionConnected(businessId, instanceName, {
    serverUrl: cfg.baseUrl,
    apiKey,
  })
  revalidatePath('/b/dashboard/integration')
  if (!gate.approved) {
    return {
      success: true,
      connected: false,
      instanceName,
      securityBlocked: gate.blocked,
    }
  }
  return { success: true, connected: true, instanceName }
}

async function upsertEvolutionCredentials(
  businessId: string,
  serverUrl: string,
  instanceName: string,
  apiKey: string,
  options?: { activateClientDelivery?: boolean; connectedWhatsappDigits?: string | null },
): Promise<{ error?: string }> {
  if (!apiKey.trim()) return { error: 'Chave da instância ausente. Contate o suporte.' }

  const supabase = await integrationScopedDb()
  const { data: existing } = await supabase
    .from('business_evolution_integrations')
    .select('wa_enabled, wa_test_to')
    .eq('business_id', businessId)
    .maybeSingle()

  const waEnabled = options?.activateClientDelivery
    ? true
    : (existing?.wa_enabled ?? false)

  const patch: Record<string, unknown> = {
    business_id: businessId,
    server_url: serverUrl,
    instance_name: instanceName,
    api_key: apiKey.trim(),
    wa_enabled: waEnabled,
    wa_test_to: existing?.wa_test_to ?? null,
  }
  if (options?.activateClientDelivery) {
    patch.wa_security_status = 'pending'
  }
  if (options?.connectedWhatsappDigits !== undefined) {
    patch.connected_whatsapp_digits = options.connectedWhatsappDigits
  }

  const { error } = await supabase.from('business_evolution_integrations').upsert(patch, {
    onConflict: 'business_id',
  })

  if (error) return { error: 'Erro ao salvar integração. Tente novamente.' }
  return {}
}

function resolveInstanceNameForBusiness(
  business: { id: string; slug?: string | null },
  row: { instance_name?: string | null } | null,
): string {
  if (row?.instance_name?.trim()) return row.instance_name.trim()
  return buildManagedEvolutionInstanceName(String(business.slug ?? ''), business.id)
}

/** Evolution pode devolver state/status como open ou connected. */
function isInstanceOpenState(state: string): boolean {
  return state === 'open' || state === 'connected'
}

// ── Read ──────────────────────────────────────────────────────────────────────

/**
 * Fetch Evolution API integration config for the authenticated business.
 * The api_key is NEVER returned to the client — only a masked version is sent.
 */
export type EvolutionIntegrationPageState = {
  integration: EvolutionIntegrationRow | null
  /** Instância do consultório conectada na Evolution (QR pareado). */
  clientWhatsAppConnected: boolean
}

/**
 * Leitura leve para checklist/layout — sem chamada Evolution nem mutações no banco.
 * Usa o último número pareado conhecido, não o estado ao vivo da sessão.
 */
export async function peekClientWhatsAppConnected(): Promise<boolean> {
  const integration = await getEvolutionIntegration()
  if (!integration?.server_url?.trim() || !integration.instance_name?.trim()) {
    return false
  }
  return Boolean(integration.connected_whatsapp_digits?.trim())
}

/**
 * True quando o envio nativo usa o WhatsApp da clínica (mesmo critério de
 * `shouldUseClientWhatsApp`). Sem ping na Evolution e sem mutar o banco.
 */
export async function peekClientWhatsAppDeliveryEnabled(): Promise<boolean> {
  const integration = await getEvolutionIntegration()
  if (!integration?.wa_enabled) return false
  return Boolean(
    integration.server_url.trim() &&
    integration.instance_name.trim() &&
    integration.api_key_masked.trim(),
  )
}

/**
 * Dados da página de conexão WhatsApp. Tem efeito colateral: sincroniza
 * dígitos e pode disparar o gate de segurança. Não usar em páginas que só
 * leem templates/preferências.
 */
export async function getEvolutionIntegrationPageState(): Promise<EvolutionIntegrationPageState> {
  const integration = await getEvolutionIntegration()
  if (!integration?.api_key_masked || !integration.server_url?.trim()) {
    return { integration, clientWhatsAppConnected: false }
  }

  const status = await getEvolutionConnectionStatus()
  const connected = 'success' in status && status.connected

  return { integration, clientWhatsAppConnected: connected }
}

export async function getEvolutionIntegration(): Promise<EvolutionIntegrationRow | null> {
  const access = await resolveIntegrationBusinessContext()
  if ('error' in access) return null

  const supabase = await integrationScopedDb()
  const { data, error } = await supabase
    .from('business_evolution_integrations')
    .select('*')
    .eq('business_id', access.businessId)
    .maybeSingle()

  if (error || !data) return null

  const connectedDigits =
    data.connected_whatsapp_digits != null && String(data.connected_whatsapp_digits).trim() !== ''
      ? String(data.connected_whatsapp_digits).trim()
      : null

  return {
    id: data.id,
    business_id: data.business_id,
    server_url: data.server_url ?? '',
    instance_name: data.instance_name ?? '',
    api_key_masked: maskToken(data.api_key ?? ''),
    wa_enabled: data.wa_enabled ?? false,
    wa_test_to: data.wa_test_to ?? '',
    connected_whatsapp_digits: connectedDigits,
    connected_whatsapp_display: formatConnectedWhatsAppDisplay(connectedDigits),
    wa_security_status:
      data.wa_security_status === 'pending' ||
      data.wa_security_status === 'approved' ||
      data.wa_security_status === 'rejected'
        ? data.wa_security_status
        : null,
    wa_security_rejected_reason:
      data.wa_security_rejected_reason === 'duplicate_number' ||
      data.wa_security_rejected_reason === 'low_history' ||
      data.wa_security_rejected_reason === 'check_unavailable'
        ? data.wa_security_rejected_reason
        : null,
    created_at: data.created_at,
    updated_at: data.updated_at,
  }
}

export async function getKlieenNativeServerStatus(): Promise<KlieenNativeServerStatus> {
  const access = await resolveIntegrationBusinessContext()
  if ('error' in access) return { error: access.error }

  const official = await getOfficialEvolutionConfig()
  const managed = await getManagedEvolutionConfig()
  if (!official || !managed) {
    return { success: true, configured: false, connected: false }
  }

  const st = await evolutionConnectionState(managed, official.instanceName)
  if (!st.ok) {
    return { success: true, configured: true, connected: false }
  }

  return { success: true, configured: true, connected: st.data.connected }
}

export type ManagedEvolutionAvailabilityState =
  | { success: true; available: boolean }
  | { error: string }

/** Verifica se a integração Evolution gerenciada está configurada e o servidor responde. */
export async function checkManagedEvolutionAvailability(): Promise<ManagedEvolutionAvailabilityState> {
  const access = await resolveIntegrationBusinessContext()
  if ('error' in access) return { error: access.error }

  const managed = await getManagedEvolutionConfig()
  if (!managed) return { success: true, available: false }

  const reachable = await pingManagedEvolutionServer(managed)
  return { success: true, available: reachable }
}

export type BusinessNotificationDeliveryStatus =
  | { error: string }
  | {
      success: true
      mode: 'own' | 'klieen'
      deliveryActive: boolean
      whatsAppConnected: boolean
      serviceAvailable: boolean
      connectedPhoneDisplay: string | null
    }

/** Status resumido do canal de notificações WhatsApp (topbar / alertas). */
async function resolveNotificationStatusScope(): Promise<
  { businessId: string; businessSlug: string } | { error: string }
> {
  const ctx = await getAccountBusinessContext()
  const businessId = ctx.currentBusinessId
  if (!businessId) return { error: 'Negócio não encontrado. Faça login novamente.' }
  if (!ctx.allBusinesses.some((b) => b.id === businessId)) {
    return { error: 'Sem permissão para este negócio.' }
  }

  let businessSlug = ''
  if (ctx.ownedBusiness?.id === businessId) {
    businessSlug = String(ctx.ownedBusiness.slug ?? '')
  } else if (ctx.linkedProf?.businessId === businessId) {
    businessSlug = String(ctx.linkedProf.businessSlug ?? '')
  } else {
    const owned = ctx.ownedBusinesses.find((b) => b.id === businessId)
    businessSlug = String(owned?.slug ?? '')
  }

  return { businessId, businessSlug }
}

export async function getBusinessNotificationDeliveryStatus(): Promise<BusinessNotificationDeliveryStatus> {
  const scope = await resolveNotificationStatusScope()
  if ('error' in scope) return scope

  const managed = await getManagedEvolutionConfig()
  const serviceAvailable = managed ? await pingManagedEvolutionServer(managed) : false

  const admin = createAdminClient()
  const { data: row } = await admin
    .from('business_evolution_integrations')
    .select('wa_enabled, server_url, instance_name, api_key, connected_whatsapp_digits')
    .eq('business_id', scope.businessId)
    .maybeSingle()

  const mode: 'own' | 'klieen' = row?.wa_enabled ? 'own' : 'klieen'
  const connectedDigits =
    row?.connected_whatsapp_digits != null && String(row.connected_whatsapp_digits).trim() !== ''
      ? String(row.connected_whatsapp_digits).trim()
      : null
  const connectedPhoneDisplay = connectedDigits
    ? formatConnectedWhatsAppDisplay(connectedDigits)
    : null

  if (mode === 'own') {
    const hasConfig = Boolean(
      row?.api_key?.trim() && row?.server_url?.trim() && row?.instance_name?.trim(),
    )
    let whatsAppConnected = false
    if (hasConfig && serviceAvailable && managed) {
      const instanceName = resolveInstanceNameForBusiness(
        { id: scope.businessId, slug: scope.businessSlug },
        row,
      )
      const st = await evolutionConnectionState(managed, instanceName)
      whatsAppConnected = st.ok && st.data.connected
    }
    return {
      success: true,
      mode: 'own',
      deliveryActive: whatsAppConnected && serviceAvailable,
      whatsAppConnected,
      serviceAvailable,
      connectedPhoneDisplay: whatsAppConnected ? connectedPhoneDisplay : null,
    }
  }

  let whatsAppConnected = false
  if (serviceAvailable && managed) {
    const official = await getOfficialEvolutionConfig()
    if (official) {
      const st = await evolutionConnectionState(managed, official.instanceName)
      whatsAppConnected = st.ok && st.data.connected
    }
  }

  return {
    success: true,
    mode: 'klieen',
    deliveryActive: whatsAppConnected && serviceAvailable,
    whatsAppConnected,
    serviceAvailable,
    connectedPhoneDisplay: null,
  }
}

// ── Managed pairing ───────────────────────────────────────────────────────────

async function clearStaleLowHistoryRejection(businessId: string): Promise<void> {
  const supabase = await integrationScopedDb()
  await supabase
    .from('business_evolution_integrations')
    .update({
      wa_security_status: null,
      wa_security_rejected_reason: null,
      wa_security_checked_at: null,
      wa_security_snapshot: null,
    })
    .eq('business_id', businessId)
    .eq('wa_security_rejected_reason', 'low_history')
}

export async function startEvolutionPairing(): Promise<EvolutionPairingState> {
  const access = await resolveIntegrationBusinessContext()
  if ('error' in access) return { error: access.error }
  const { businessId, slug } = access

  await clearStaleLowHistoryRejection(businessId)

  const { requireBusinessOwnerPlanFeature } = await import('@/lib/plans/plan-gates')
  const gate = await requireBusinessOwnerPlanFeature(businessId, 'whatsapp_evolution_own', 'update')
  if ('error' in gate) return { error: gate.error }

  const cfg = await getManagedEvolutionConfig()
  if (!cfg) {
    return { error: 'Integração WhatsApp não está disponível no momento. Tente mais tarde.' }
  }

  const supabase = await integrationScopedDb()
  const { data: existingRow } = await supabase
    .from('business_evolution_integrations')
    .select('instance_name, api_key, server_url')
    .eq('business_id', businessId)
    .maybeSingle()

  /**
   * Legado: nome da instância diferente de klieen-{slug}, já pareado e conectado na Evolution.
   * Evita create/connect desnecessários e o erro quando a API não devolve QR estando open.
   */
  if (existingRow?.instance_name?.trim() && existingRow.api_key?.trim()) {
    const legacyName = existingRow.instance_name.trim()
    const stLegacy = await evolutionConnectionState(cfg, legacyName)
    if (stLegacy.ok && stLegacy.data.connected) {
      const up = await upsertEvolutionCredentials(
        businessId,
        cfg.baseUrl,
        legacyName,
        existingRow.api_key,
        { activateClientDelivery: true },
      )
      if (up.error) return { error: up.error }
      return finalizeConnectedPairing(businessId, cfg, legacyName, existingRow.api_key)
    }
  }

  const instanceName = buildManagedEvolutionInstanceName(String(slug ?? ''), businessId)

  /**
   * Alguns servidores Evolution aceitam create com a chave master, mas bloqueiam
   * fetchInstances. Nesse caso, não abortamos: seguimos para create/connect.
   */
  const fetched = await evolutionFetchInstances(cfg, instanceName)
  let rows = fetched.ok ? parseInstancesPayload(fetched.data) : []
  let match = rows.find((r) => instanceRowName(r) === instanceName)

  if (!match) {
    const all = await evolutionFetchInstances(cfg)
    if (all.ok && all.data) {
      rows = parseInstancesPayload(all.data)
      match = rows.find((r) => instanceRowName(r) === instanceName)
    }
  }

  if (!match) {
    const created = await evolutionCreateInstance(cfg, instanceName)
    if (created.ok) {
      let qrBase64 = extractQrBase64FromConnectPayload(created.data.raw)
      if (!qrBase64) {
        const conn = await evolutionConnectInstance(cfg, instanceName)
        if (!conn.ok) {
          const stFix = await evolutionConnectionState(cfg, instanceName)
          if (stFix.ok && stFix.data.connected) {
            const up = await upsertEvolutionCredentials(
              businessId,
              cfg.baseUrl,
              instanceName,
              created.data.apiKey,
              { activateClientDelivery: true },
            )
            if (up.error) return { error: up.error }
            return finalizeConnectedPairing(
              businessId,
              cfg,
              instanceName,
              created.data.apiKey,
            )
          }
          return { error: conn.clientMessage }
        }
        qrBase64 = conn.data.qrBase64
      }

      const up = await upsertEvolutionCredentials(
        businessId,
        cfg.baseUrl,
        instanceName,
        created.data.apiKey,
        { activateClientDelivery: true },
      )
      if (up.error) return { error: up.error }

      const st = await evolutionConnectionState(cfg, instanceName)
      const connected = st.ok && st.data.connected
      if (connected) {
        const finalized = await finalizeConnectedPairing(
          businessId,
          cfg,
          instanceName,
          created.data.apiKey,
        )
        if ('error' in finalized) return finalized
        if (!finalized.connected) {
          return finalized
        }
      }

      revalidatePath('/b/dashboard/integration')
      return {
        success: true,
        qrcodeBase64: connected ? undefined : qrBase64,
        connected,
        instanceName,
      }
    }

    const refetch = await evolutionFetchInstances(cfg)
    if (refetch.ok && refetch.data) {
      rows = parseInstancesPayload(refetch.data)
      match = rows.find((r) => instanceRowName(r) === instanceName)
    }
    if (!match) {
      return { error: created.clientMessage }
    }
  }

  if (!match) {
    return { error: 'Não foi possível localizar a instância no servidor.' }
  }

  const instanceRow = match
  let apiKey = instanceRowApiKey(instanceRow)
  const state = instanceRowState(instanceRow)

  if (isInstanceOpenState(state)) {
    if (!apiKey) {
      const again = await evolutionFetchInstances(cfg, instanceName)
      if (again.ok && again.data) {
        const rows2 = parseInstancesPayload(again.data)
        const m2 = rows2.find((r) => instanceRowName(r) === instanceName)
        if (m2) apiKey = instanceRowApiKey(m2)
      }
    }
    if (!apiKey) {
      return { error: 'Não foi possível recuperar a chave da instância. Contate o suporte.' }
    }
    const up = await upsertEvolutionCredentials(businessId, cfg.baseUrl, instanceName, apiKey, {
      activateClientDelivery: true,
    })
    if (up.error) return { error: up.error }
    return finalizeConnectedPairing(businessId, cfg, instanceName, apiKey)
  }

  const stLive = await evolutionConnectionState(cfg, instanceName)
  if (stLive.ok && stLive.data.connected) {
    if (!apiKey) {
      const again = await evolutionFetchInstances(cfg, instanceName)
      if (again.ok && again.data) {
        const rows2 = parseInstancesPayload(again.data)
        const m2 = rows2.find((r) => instanceRowName(r) === instanceName)
        if (m2) apiKey = instanceRowApiKey(m2)
      }
    }
    if (!apiKey) {
      return { error: 'Não foi possível recuperar a chave da instância. Contate o suporte.' }
    }
    const up = await upsertEvolutionCredentials(businessId, cfg.baseUrl, instanceName, apiKey, {
      activateClientDelivery: true,
    })
    if (up.error) return { error: up.error }
    return finalizeConnectedPairing(businessId, cfg, instanceName, apiKey)
  }

  if (!apiKey) {
    const again = await evolutionFetchInstances(cfg, instanceName)
    if (again.ok && again.data) {
      const rows2 = parseInstancesPayload(again.data)
      const m2 = rows2.find((r) => instanceRowName(r) === instanceName)
      if (m2) apiKey = instanceRowApiKey(m2)
    }
  }

  if (!apiKey) {
    return { error: 'Não foi possível obter a chave da instância. Contate o suporte.' }
  }

  const conn = await evolutionConnectInstance(cfg, instanceName)
  if (!conn.ok) {
    const stFix = await evolutionConnectionState(cfg, instanceName)
    if (stFix.ok && stFix.data.connected) {
      const up = await upsertEvolutionCredentials(businessId, cfg.baseUrl, instanceName, apiKey, {
        activateClientDelivery: true,
      })
      if (up.error) return { error: up.error }
      return finalizeConnectedPairing(businessId, cfg, instanceName, apiKey)
    }
    return { error: conn.clientMessage }
  }

  const up = await upsertEvolutionCredentials(businessId, cfg.baseUrl, instanceName, apiKey, {
    activateClientDelivery: true,
  })
  if (up.error) return { error: up.error }

  revalidatePath('/b/dashboard/integration')
  return {
    success: true,
    qrcodeBase64: conn.data.qrBase64,
    connected: false,
    instanceName,
  }
}

/**
 * Apaga a instância na Evolution (servidor configurado no env) e remove a linha no Supabase.
 * Só afeta o negócio da sessão autenticada.
 */
export async function disconnectManagedEvolution(): Promise<IntegrationFormState> {
  const access = await resolveIntegrationBusinessContext()
  if ('error' in access) return { error: access.error }
  const businessId = access.businessId

  const cfg = await getManagedEvolutionConfig()
  if (!cfg) {
    return { error: 'Integração WhatsApp não está disponível no momento.' }
  }

  const supabase = await integrationScopedDb()
  const { data: row } = await supabase
    .from('business_evolution_integrations')
    .select('instance_name')
    .eq('business_id', businessId)
    .maybeSingle()

  const name = row?.instance_name?.trim()
  if (name) {
    const del = await evolutionDeleteInstance(cfg, name)
    if (!del.ok) return { error: del.clientMessage }
  }

  const { error } = await supabase
    .from('business_evolution_integrations')
    .delete()
    .eq('business_id', businessId)

  if (error) return { error: 'Não foi possível remover a integração local. Tente novamente.' }

  revalidatePath('/b/dashboard/integration')
  return {
    success: true,
    message: name
      ? 'Conexão removida no serviço de integração e no KLIEEN. Você pode conectar de novo pelo QR.'
      : 'Integração removida. Você pode conectar de novo pelo QR.',
  }
}

export async function refreshEvolutionQr(): Promise<EvolutionRefreshQrState> {
  const access = await resolveIntegrationBusinessContext()
  if ('error' in access) return { error: access.error }
  const businessId = access.businessId
  const business = { id: access.businessId, slug: access.slug }

  const cfg = await getManagedEvolutionConfig()
  if (!cfg) return { error: 'Integração WhatsApp não está disponível no momento.' }

  const supabase = await integrationScopedDb()
  const { data: row } = await supabase
    .from('business_evolution_integrations')
    .select('instance_name')
    .eq('business_id', businessId)
    .maybeSingle()

  const instanceName = resolveInstanceNameForBusiness(business, row)

  const st = await evolutionConnectionState(cfg, instanceName)
  if (st.ok && st.data.connected) {
    return { success: true, connected: true }
  }

  const conn = await evolutionConnectInstance(cfg, instanceName)
  if (!conn.ok) return { error: conn.clientMessage }
  return { success: true, qrcodeBase64: conn.data.qrBase64 }
}

export async function getEvolutionConnectionStatus(): Promise<EvolutionConnectionStatusState> {
  const access = await resolveIntegrationBusinessContext()
  if ('error' in access) return { error: access.error }
  const businessId = access.businessId
  const business = { id: access.businessId, slug: access.slug }

  const cfg = await getManagedEvolutionConfig()
  if (!cfg) return { error: 'Integração WhatsApp não está disponível no momento.' }

  const supabase = await integrationScopedDb()
  const { data: row } = await supabase
    .from('business_evolution_integrations')
    .select('instance_name, api_key')
    .eq('business_id', businessId)
    .maybeSingle()

  const instanceName = resolveInstanceNameForBusiness(business, row)

  const st = await evolutionConnectionState(cfg, instanceName)
  if (!st.ok) return { error: st.clientMessage }

  if (st.data.connected && row && (!row.api_key || !String(row.api_key).trim())) {
    const fetched = await evolutionFetchInstances(cfg, instanceName)
    if (fetched.ok && fetched.data) {
      const rows = parseInstancesPayload(fetched.data)
      const match = rows.find((r) => instanceRowName(r) === instanceName)
      const apiKey = match ? instanceRowApiKey(match) : ''
      if (apiKey) {
        await upsertEvolutionCredentials(businessId, cfg.baseUrl, instanceName, apiKey)
        revalidatePath('/b/dashboard/integration')
      }
    }
  }

  if (st.data.connected) {
    const apiKey = row?.api_key ? String(row.api_key).trim() : ''
    const gate = await afterBusinessWhatsAppSessionConnected(businessId, instanceName, {
      serverUrl: cfg.baseUrl,
      apiKey: apiKey || undefined,
    })
    if (!gate.approved) {
      return {
        success: true,
        connected: false,
        instanceName,
        securityBlocked: gate.blocked,
      }
    }
  }
  // Sessão fechada: não apagar connected_whatsapp_digits. Esse campo é o último
  // número pareado (UI, segurança, checklist). Só some em rejeição de segurança
  // ou ao remover a integração. O `connected` abaixo já reflete o estado ao vivo.

  return { success: true, connected: st.data.connected, instanceName }
}

// ── WhatsApp preferences (wa_enabled, wa_test_to) ──────────────────────────────

export async function saveEvolutionWhatsAppPreferences(
  _prev: IntegrationFormState,
  formData: FormData,
): Promise<IntegrationFormState> {
  const access = await resolveIntegrationBusinessContext()
  if ('error' in access) return { error: access.error }
  const businessId = access.businessId

  const waEnabled = formData.get('wa_enabled') === 'true'

  const supabase = await integrationScopedDb()
  const { data: existing, error: loadErr } = await supabase
    .from('business_evolution_integrations')
    .select('id, server_url, instance_name, api_key')
    .eq('business_id', businessId)
    .maybeSingle()

  if (loadErr) {
    return { error: 'Erro ao carregar as preferências de WhatsApp. Tente novamente.' }
  }

  // Sem integração conectada: KLIEEN já é o comportamento padrão (webhook), então é no-op com sucesso.
  if (!existing?.id && !waEnabled) {
    revalidatePath('/b/dashboard/integration')
    return { success: true, message: 'Notificações KLIEEN ativadas.' }
  }

  if (!existing?.id) {
    return { error: 'Conecte o WhatsApp pelo QR Code antes de salvar estas opções.' }
  }

  if (!existing.server_url?.trim() || !existing.instance_name?.trim() || !existing.api_key?.trim()) {
    return { error: 'Conecte o WhatsApp pelo QR Code antes de salvar estas opções.' }
  }

  const { error } = await supabase
    .from('business_evolution_integrations')
    .update({
      wa_enabled: waEnabled,
    })
    .eq('business_id', businessId)

  if (error) return { error: 'Erro ao salvar preferências. Tente novamente.' }

  revalidatePath('/b/dashboard/integration')
  return { success: true, message: 'Preferências salvas com sucesso.' }
}

// ── Debug send ────────────────────────────────────────────────────────────────

/** Send a test WhatsApp message via Evolution API to a provided number. */
export async function sendWhatsAppTestMessage(rawPhone: string): Promise<IntegrationFormState> {
  const access = await resolveIntegrationBusinessContext()
  if ('error' in access) return { error: access.error }
  const businessId = access.businessId

  const to = normalizeBrazilPhoneDigits(rawPhone ?? '')
  if (!to || to.length < 12) {
    return { error: 'Número inválido. Use DDD + celular ou número completo com 55.' }
  }

  const supabase = await integrationScopedDb()
  const { data } = await supabase
    .from('business_evolution_integrations')
    .select('server_url, instance_name, api_key')
    .eq('business_id', businessId)
    .maybeSingle()

  if (!data?.server_url || !data?.instance_name || !data?.api_key) {
    return { error: 'Conecte o WhatsApp pelo QR Code antes de testar o envio.' }
  }

  if (!messagingFeatures.sendText) {
    return { error: 'Envio de teste desativado no ambiente.' }
  }

  const result = await sendWhatsAppText(
    {
      serverUrl: String(data.server_url),
      instanceName: String(data.instance_name),
      apiKey: String(data.api_key),
    },
    to,
    '✅ Teste de integração KLIEEN — se você recebeu esta mensagem no WhatsApp, a configuração está correta!',
  )

  const meta = buildDeliveryNote(result)
  if ('error' in result) return { error: meta.errorMessage ?? result.error }

  let message = 'Mensagem WhatsApp enviada com sucesso! Verifique o número de teste.'
  if (meta.deliveryNote) {
    message = `${message} ${meta.deliveryNote}`
  }
  return { success: true, message }
}
