/**
 * Chamadas administrativas à Evolution API (apikey global).
 * Somente uso no servidor; erros internos não expor ao cliente.
 */

import type { ManagedEvolutionConfig } from '@/lib/messaging/providers/evolution/config-managed'

const REQUEST_MS = 25_000

const INSTANCE_MAX_LEN = 50
const PREFIX = 'klieen-'

/** Nome determinístico da instância no Evolution (slug único + prefixo). */
export function buildManagedEvolutionInstanceName(slug: string, businessId: string): string {
  let s = (slug ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')

  if (!s) {
    s = businessId.replace(/-/g, '').slice(0, 12) || 'negocio'
  }

  const combined = `${PREFIX}${s}`.slice(0, INSTANCE_MAX_LEN)
  return combined || `${PREFIX}${businessId.replace(/-/g, '').slice(0, 8)}`
}

type EvoError = { ok: false; clientMessage: string; httpStatus?: number }
type EvoOk<T> = { ok: true; data: T }

function normalizeHashToApiKey(hash: unknown): string {
  if (typeof hash === 'string' && hash.trim()) return hash.trim()
  if (hash && typeof hash === 'object' && 'apikey' in hash) {
    const v = (hash as { apikey?: unknown }).apikey
    if (typeof v === 'string' && v.trim()) return v.trim()
  }
  return ''
}

/** Extrai lista de instâncias do JSON da Evolution (formatos variados). */
export function parseInstancesPayload(raw: unknown): Array<Record<string, unknown>> {
  if (!raw) return []
  if (Array.isArray(raw)) {
    return raw.filter((x): x is Record<string, unknown> => x !== null && typeof x === 'object')
  }
  if (typeof raw === 'object') {
    const o = raw as Record<string, unknown>
    if (Array.isArray(o.data)) {
      return o.data.filter((x): x is Record<string, unknown> => x !== null && typeof x === 'object')
    }
    if (Array.isArray(o.instances)) {
      return o.instances.filter((x): x is Record<string, unknown> => x !== null && typeof x === 'object')
    }
    if (Array.isArray(o.instance)) {
      return o.instance.filter((x): x is Record<string, unknown> => x !== null && typeof x === 'object')
    }
    const resp = o.response
    if (resp && typeof resp === 'object') {
      const r = resp as Record<string, unknown>
      if (Array.isArray(r.message)) {
        return r.message.filter((x): x is Record<string, unknown> => x !== null && typeof x === 'object')
      }
      if (Array.isArray(r.data)) {
        return r.data.filter((x): x is Record<string, unknown> => x !== null && typeof x === 'object')
      }
    }
    if (o.instance && typeof o.instance === 'object') {
      return [o.instance as Record<string, unknown>]
    }
    const numericKeyed = Object.keys(o).filter((k) => /^\d+$/.test(k))
    if (numericKeyed.length > 0) {
      return numericKeyed
        .sort((a, b) => Number(a) - Number(b))
        .map((k) => o[k])
        .filter((x): x is Record<string, unknown> => x !== null && typeof x === 'object')
    }
  }
  return []
}

function getNestedInstance(row: Record<string, unknown>): Record<string, unknown> | null {
  const inst = row.instance
  if (inst && typeof inst === 'object') return inst as Record<string, unknown>
  return row
}

export function instanceRowState(row: Record<string, unknown>): string {
  const inner = getNestedInstance(row) ?? row
  const s =
    inner.state ??
    inner.status ??
    inner.connectionStatus ??
    row.connectionStatus
  return typeof s === 'string' ? s.toLowerCase() : ''
}

export function instanceRowName(row: Record<string, unknown>): string {
  const inner = getNestedInstance(row) ?? row
  const n = inner.instanceName ?? inner.name
  return typeof n === 'string' ? n : ''
}

export function instanceRowApiKey(row: Record<string, unknown>): string {
  const inner = getNestedInstance(row) ?? row
  const k = inner.apikey ?? inner.token
  return typeof k === 'string' ? k.trim() : ''
}

/** JID do dono da sessão WhatsApp (ex.: 5531999999999@s.whatsapp.net). */
export function instanceRowOwnerJid(row: Record<string, unknown>): string {
  const inner = getNestedInstance(row) ?? row
  const owner = inner.owner ?? inner.ownerJid ?? row.owner ?? row.ownerJid
  return typeof owner === 'string' ? owner.trim() : ''
}

/** Extrai dígitos E.164/BR do owner JID da instância conectada. */
export function parseWhatsAppOwnerJidToDigits(jid: string | null | undefined): string | null {
  const raw = String(jid ?? '').trim()
  if (!raw) return null
  const local = raw.split('@')[0] ?? ''
  const digits = local.replace(/\D/g, '')
  return digits.length >= 10 ? digits : null
}

/** Número conectado na instância (quando pareada). */
export function instanceRowConnectedPhoneDigits(row: Record<string, unknown>): string | null {
  const inner = getNestedInstance(row) ?? row
  const direct =
    inner.number ??
    inner.phoneNumber ??
    inner.ownerNumber ??
    row.number ??
    row.phoneNumber
  if (typeof direct === 'string' || typeof direct === 'number') {
    const digits = String(direct).replace(/\D/g, '')
    if (digits.length >= 10) return digits
  }
  return parseWhatsAppOwnerJidToDigits(instanceRowOwnerJid(row))
}

/** QR base64 sem prefixo data: (ou com prefixo — normalizado). */
export function extractQrBase64FromConnectPayload(raw: unknown): string {
  if (!raw || typeof raw !== 'object') return ''
  const o = raw as Record<string, unknown>

  const qrcode = o.qrcode
  if (qrcode && typeof qrcode === 'object') {
    const b = (qrcode as Record<string, unknown>).base64
    if (typeof b === 'string' && b.trim()) return stripDataUrlPrefix(b.trim())
  }

  const base64 = o.base64
  if (typeof base64 === 'string' && base64.trim()) return stripDataUrlPrefix(base64.trim())

  const qrCodeBase64 = o.qrCodeBase64
  if (typeof qrCodeBase64 === 'string' && qrCodeBase64.trim()) {
    return stripDataUrlPrefix(qrCodeBase64.trim())
  }

  return ''
}

function stripDataUrlPrefix(b64: string): string {
  return b64.replace(/^data:image\/png;base64,/i, '')
}

async function evolutionFetchJson(
  cfg: ManagedEvolutionConfig,
  path: string,
  init: RequestInit,
): Promise<EvoError | EvoOk<unknown>> {
  const url = `${cfg.baseUrl}${path.startsWith('/') ? path : `/${path}`}`
  let response: Response
  try {
    response = await fetch(url, {
      ...init,
      headers: {
        apikey: cfg.globalApiKey,
        ...init.headers,
      },
      signal: AbortSignal.timeout(REQUEST_MS),
    })
  } catch {
    return { ok: false, clientMessage: 'Não foi possível contatar o servidor WhatsApp. Tente novamente.' }
  }

  const text = await response.text()
  let parsed: unknown
  try {
    parsed = text ? JSON.parse(text) : null
  } catch {
    parsed = null
  }

  if (!response.ok) {
    // 404 é comum (instância ainda não criada ou removida no servidor).
    if (response.status !== 404) {
      console.error('[evolution]', response.status, path, text.slice(0, 500))
    }
    if (response.status === 401 || response.status === 403) {
      return {
        ok: false,
        httpStatus: response.status,
        clientMessage:
          'Chave de integração WhatsApp inválida neste ambiente. Verifique a configuração em Admin → Integração WhatsApp.',
      }
    }
    return {
      ok: false,
      httpStatus: response.status,
      clientMessage: 'O servidor WhatsApp retornou um erro. Tente novamente em instantes.',
    }
  }

  return { ok: true, data: parsed }
}

export async function evolutionFetchInstances(
  cfg: ManagedEvolutionConfig,
  instanceName?: string,
): Promise<EvoError | EvoOk<unknown>> {
  const q = instanceName
    ? `?instanceName=${encodeURIComponent(instanceName)}`
    : ''
  return evolutionFetchJson(cfg, `/instance/fetchInstances${q}`, { method: 'GET' })
}

/** Verifica se o servidor Evolution responde (configurado e acessível). */
export async function pingManagedEvolutionServer(cfg: ManagedEvolutionConfig): Promise<boolean> {
  const result = await evolutionFetchInstances(cfg)
  return result.ok
}

export async function evolutionCreateInstance(
  cfg: ManagedEvolutionConfig,
  instanceName: string,
): Promise<
  EvoError | EvoOk<{ apiKey: string; raw: unknown }>
> {
  const body = {
    instanceName,
    integration: 'WHATSAPP-BAILEYS',
    owner: 'Klieen Notificações',
    qrcode: true,
  }

  const result = await evolutionFetchJson(cfg, '/instance/create', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })

  if (!result.ok) return result

  const raw = result.data
  let apiKey = ''
  if (raw && typeof raw === 'object') {
    const o = raw as Record<string, unknown>
    apiKey = normalizeHashToApiKey(o.hash)
  }

  if (!apiKey) {
    const again = await evolutionFetchInstances(cfg, instanceName)
    if (again.ok && again.data) {
      const rows = parseInstancesPayload(again.data)
      const match = rows.find((r) => instanceRowName(r) === instanceName)
      if (match) apiKey = instanceRowApiKey(match)
    }
  }

  if (!apiKey) {
    return { ok: false, clientMessage: 'Instância criada, mas não foi possível obter a chave. Contate o suporte.' }
  }

  return { ok: true, data: { apiKey, raw } }
}

/** Obtém QR code (base64 puro) para pareamento. */
export async function evolutionConnectInstance(
  cfg: ManagedEvolutionConfig,
  instanceName: string,
): Promise<EvoError | EvoOk<{ qrBase64: string }>> {
  const encoded = encodeURIComponent(instanceName)
  const tryGet = await evolutionFetchJson(cfg, `/instance/connect/${encoded}`, { method: 'GET' })
  if (tryGet.ok) {
    const qr = extractQrBase64FromConnectPayload(tryGet.data)
    if (qr) return { ok: true, data: { qrBase64: qr } }
  }

  const tryPost = await evolutionFetchJson(cfg, `/instance/connect/${encoded}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
  })
  if (!tryPost.ok) return tryPost

  const qr = extractQrBase64FromConnectPayload(tryPost.data)
  if (!qr) {
    return { ok: false, clientMessage: 'Não foi possível obter o QR Code. Tente novamente.' }
  }
  return { ok: true, data: { qrBase64: qr } }
}

/**
 * Remove a instância na Evolution (chave global).
 * 404 = instância já inexistente; tratamos como sucesso para permitir limpar o app.
 */
export async function evolutionDeleteInstance(
  cfg: ManagedEvolutionConfig,
  instanceName: string,
): Promise<EvoError | EvoOk<void>> {
  const encoded = encodeURIComponent(instanceName)
  const url = `${cfg.baseUrl.replace(/\/+$/, '')}/instance/delete/${encoded}`

  let response: Response
  try {
    response = await fetch(url, {
      method: 'DELETE',
      headers: { apikey: cfg.globalApiKey },
      signal: AbortSignal.timeout(REQUEST_MS),
    })
  } catch {
    return { ok: false, clientMessage: 'Não foi possível contatar o servidor WhatsApp. Tente novamente.' }
  }

  if (response.status === 404) {
    return { ok: true, data: undefined }
  }

  if (!response.ok) {
    return { ok: false, clientMessage: 'Não foi possível remover a instância no servidor. Tente novamente.' }
  }

  return { ok: true, data: undefined }
}

export async function evolutionConnectionState(
  cfg: ManagedEvolutionConfig,
  instanceName: string,
): Promise<EvoError | EvoOk<{ state: string; connected: boolean }>> {
  const encoded = encodeURIComponent(instanceName)
  const disconnected = { state: 'close', connected: false } as const

  const tryGet = await evolutionFetchJson(cfg, `/instance/connectionState/${encoded}`, { method: 'GET' })
  if (tryGet.ok) {
    const { state, connected } = parseConnectionState(tryGet.data)
    return { ok: true, data: { state, connected } }
  }
  if (tryGet.httpStatus === 404) {
    return { ok: true, data: disconnected }
  }

  const tryPost = await evolutionFetchJson(cfg, `/instance/connectionState/${encoded}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
  })
  if (!tryPost.ok) {
    if (tryPost.httpStatus === 404) {
      return { ok: true, data: disconnected }
    }
    return tryPost
  }

  const { state, connected } = parseConnectionState(tryPost.data)
  return { ok: true, data: { state, connected } }
}

function parseConnectionState(raw: unknown): { state: string; connected: boolean } {
  let state = ''
  let explicitConnected: boolean | undefined
  if (Array.isArray(raw) && raw.length > 0 && raw[0] && typeof raw[0] === 'object') {
    const row = raw[0] as Record<string, unknown>
    const inst = row.instance && typeof row.instance === 'object' ? (row.instance as Record<string, unknown>) : row
    const s =
      inst.state ??
      inst.status ??
      inst.connectionStatus ??
      row.connectionStatus
    state = typeof s === 'string' ? s.toLowerCase() : ''
    if (typeof row.connected === 'boolean') explicitConnected = row.connected
  } else if (raw && typeof raw === 'object') {
    const o = raw as Record<string, unknown>
    const inst = o.instance && typeof o.instance === 'object' ? (o.instance as Record<string, unknown>) : o
    const s =
      inst.state ??
      inst.status ??
      inst.connectionStatus ??
      o.state ??
      o.status ??
      o.connectionStatus
    state = typeof s === 'string' ? s.toLowerCase() : ''
    if (typeof o.connected === 'boolean') explicitConnected = o.connected
  }
  const connected =
    explicitConnected === true ||
    state === 'open' ||
    state === 'connected'
  return { state, connected }
}
