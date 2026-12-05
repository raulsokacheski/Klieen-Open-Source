import 'server-only'

const REQUEST_MS = 25_000

export type EvolutionChatSummary = {
  remoteJid: string
  isGroup: boolean
  createdAt: Date | null
  updatedAt: Date | null
}

type EvoError = { ok: false; clientMessage: string }
type EvoOk<T> = { ok: true; data: T }

function isSystemChatJid(jid: string): boolean {
  const lower = jid.toLowerCase()
  return (
    lower.includes('status@broadcast') ||
    lower.includes('@broadcast') ||
    lower === '0@s.whatsapp.net'
  )
}

function parseChatDate(value: unknown): Date | null {
  if (value == null) return null
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value
  if (typeof value === 'number' && Number.isFinite(value)) {
    const ms = value < 1e12 ? value * 1000 : value
    const d = new Date(ms)
    return Number.isNaN(d.getTime()) ? null : d
  }
  if (typeof value === 'string' && value.trim()) {
    const d = new Date(value.trim())
    return Number.isNaN(d.getTime()) ? null : d
  }
  return null
}

function parseChatRow(row: Record<string, unknown>): EvolutionChatSummary | null {
  const remoteJid =
    (typeof row.remoteJid === 'string' && row.remoteJid.trim()) ||
    (typeof row.id === 'string' && row.id.includes('@') ? row.id.trim() : '') ||
    ''
  if (!remoteJid || isSystemChatJid(remoteJid)) return null

  const isGroup = row.isGroup === true || remoteJid.endsWith('@g.us')

  return {
    remoteJid,
    isGroup,
    createdAt: parseChatDate(row.createdAt ?? row.creationTime ?? row.conversationTimestamp),
    updatedAt: parseChatDate(row.updatedAt ?? row.lastMsgTimestamp ?? row.t),
  }
}

function extractChatRows(raw: unknown): Record<string, unknown>[] {
  if (!raw) return []
  if (Array.isArray(raw)) {
    return raw.filter((x): x is Record<string, unknown> => x !== null && typeof x === 'object')
  }
  if (typeof raw !== 'object') return []

  const o = raw as Record<string, unknown>
  const candidates = [o.chats, o.data, o.result, o.response]
  for (const c of candidates) {
    if (Array.isArray(c)) {
      return c.filter((x): x is Record<string, unknown> => x !== null && typeof x === 'object')
    }
    if (c && typeof c === 'object') {
      const nested = c as Record<string, unknown>
      if (Array.isArray(nested.chats)) {
        return nested.chats.filter(
          (x): x is Record<string, unknown> => x !== null && typeof x === 'object',
        )
      }
      if (Array.isArray(nested.data)) {
        return nested.data.filter(
          (x): x is Record<string, unknown> => x !== null && typeof x === 'object',
        )
      }
    }
  }
  return []
}

/** POST /chat/findChats/{instance} — lista conversas da sessão pareada. */
export async function evolutionFindChats(
  serverUrl: string,
  instanceName: string,
  apiKey: string,
): Promise<EvoError | EvoOk<EvolutionChatSummary[]>> {
  const base = serverUrl.replace(/\/+$/, '')
  const url = `${base}/chat/findChats/${encodeURIComponent(instanceName)}`

  let response: Response
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: apiKey,
      },
      body: JSON.stringify({}),
      signal: AbortSignal.timeout(REQUEST_MS),
    })
  } catch {
    return { ok: false, clientMessage: 'Não foi possível listar conversas no WhatsApp.' }
  }

  const text = await response.text()
  let parsed: unknown
  try {
    parsed = text ? JSON.parse(text) : null
  } catch {
    parsed = null
  }

  if (!response.ok) {
    console.error('[evolution findChats]', response.status, text.slice(0, 500))
    return { ok: false, clientMessage: 'Não foi possível validar o histórico do WhatsApp.' }
  }

  const rows = extractChatRows(parsed)
  const chats = rows
    .map(parseChatRow)
    .filter((c): c is EvolutionChatSummary => c !== null)

  return { ok: true, data: chats }
}
