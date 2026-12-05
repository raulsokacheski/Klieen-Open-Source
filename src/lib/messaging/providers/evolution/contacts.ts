import 'server-only'

const REQUEST_MS = 25_000

type EvoError = { ok: false; clientMessage: string }
type EvoOk<T> = { ok: true; data: T }

function extractContactRows(raw: unknown): Record<string, unknown>[] {
  if (!raw) return []
  if (Array.isArray(raw)) {
    return raw.filter((x): x is Record<string, unknown> => x !== null && typeof x === 'object')
  }
  if (typeof raw !== 'object') return []

  const o = raw as Record<string, unknown>
  const candidates = [o.contacts, o.data, o.result, o.response]
  for (const c of candidates) {
    if (Array.isArray(c)) {
      return c.filter((x): x is Record<string, unknown> => x !== null && typeof x === 'object')
    }
    if (c && typeof c === 'object') {
      const nested = c as Record<string, unknown>
      if (Array.isArray(nested.contacts)) {
        return nested.contacts.filter(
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

function isCountableContact(row: Record<string, unknown>): boolean {
  const remoteJid =
    (typeof row.remoteJid === 'string' && row.remoteJid.trim()) ||
    (typeof row.id === 'string' && row.id.includes('@') ? row.id.trim() : '') ||
    ''
  if (!remoteJid) return false
  const lower = remoteJid.toLowerCase()
  return !lower.includes('status@broadcast') && !lower.includes('@broadcast')
}

/** POST /chat/findContacts/{instance} — contatos sincronizados na sessão pareada. */
export async function evolutionFindContacts(
  serverUrl: string,
  instanceName: string,
  apiKey: string,
): Promise<EvoError | EvoOk<number>> {
  const base = serverUrl.replace(/\/+$/, '')
  const url = `${base}/chat/findContacts/${encodeURIComponent(instanceName)}`

  let response: Response
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: apiKey,
      },
      body: JSON.stringify({ where: {} }),
      signal: AbortSignal.timeout(REQUEST_MS),
    })
  } catch {
    return { ok: false, clientMessage: 'Não foi possível listar contatos no WhatsApp.' }
  }

  const text = await response.text()
  let parsed: unknown
  try {
    parsed = text ? JSON.parse(text) : null
  } catch {
    parsed = null
  }

  if (!response.ok) {
    console.error('[evolution findContacts]', response.status, text.slice(0, 500))
    return { ok: false, clientMessage: 'Não foi possível validar contatos do WhatsApp.' }
  }

  const rows = extractContactRows(parsed)
  const count = rows.filter(isCountableContact).length
  return { ok: true, data: count }
}
