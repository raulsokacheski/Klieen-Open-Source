import 'server-only'

export type OpsAlertChannel = 'discord' | 'telegram'

export type OpsAlertDeliveryResult = {
  channel: OpsAlertChannel
  ok: boolean
  skipped?: boolean
  error?: string
}

export type OpsAlertPayload = {
  title: string
  bodyLines: string[]
  severity: 'down' | 'reminder' | 'recovery'
}

function envTrim(key: string): string | null {
  const value = process.env[key]?.trim()
  return value || null
}

export function getOpsAlertChannelConfig(): {
  discord: boolean
  telegram: boolean
} {
  return {
    discord: Boolean(envTrim('EVOLUTION_OPS_DISCORD_WEBHOOK_URL')),
    telegram: Boolean(
      envTrim('EVOLUTION_OPS_TELEGRAM_BOT_TOKEN') && envTrim('EVOLUTION_OPS_TELEGRAM_CHAT_ID'),
    ),
  }
}

function buildPlainText(payload: OpsAlertPayload): string {
  return [payload.title, '', ...payload.bodyLines].join('\n')
}

async function sendDiscordAlert(payload: OpsAlertPayload): Promise<OpsAlertDeliveryResult> {
  const url = envTrim('EVOLUTION_OPS_DISCORD_WEBHOOK_URL')
  if (!url) return { channel: 'discord', ok: false, skipped: true }

  const color =
    payload.severity === 'recovery' ? 0x16a34a : payload.severity === 'reminder' ? 0xd97706 : 0xdc2626

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        embeds: [
          {
            title: payload.title,
            description: payload.bodyLines.join('\n'),
            color,
            timestamp: new Date().toISOString(),
          },
        ],
      }),
      signal: AbortSignal.timeout(15_000),
    })

    if (!response.ok) {
      const body = await response.text().catch(() => '')
      return {
        channel: 'discord',
        ok: false,
        error: `HTTP ${response.status}: ${body.slice(0, 200)}`,
      }
    }

    return { channel: 'discord', ok: true }
  } catch (error) {
    return {
      channel: 'discord',
      ok: false,
      error: error instanceof Error ? error.message : 'Falha ao enviar Discord',
    }
  }
}

function normalizeTelegramChatId(raw: string): string {
  return raw.replace(/^['"]|['"]$/g, '').trim()
}

type TelegramSendResult = {
  ok: boolean
  error?: string
  migrateToChatId?: string
}

async function telegramSendMessage(
  token: string,
  chatId: string,
  text: string,
): Promise<TelegramSendResult> {
  const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      disable_web_page_preview: true,
    }),
    signal: AbortSignal.timeout(15_000),
  })

  const json = (await response.json().catch(() => null)) as {
    ok?: boolean
    description?: string
    parameters?: { migrate_to_chat_id?: number }
  } | null
  if (!response.ok || !json?.ok) {
    const migrate = json?.parameters?.migrate_to_chat_id
    return {
      ok: false,
      error: json?.description ?? `HTTP ${response.status}`,
      migrateToChatId: typeof migrate === 'number' ? String(migrate) : undefined,
    }
  }
  return { ok: true }
}

function telegramGroupIdCandidates(chatId: string): string[] {
  const ids = [chatId]
  if (/^\d+$/.test(chatId)) ids.push(`-${chatId}`)
  const digits = chatId.replace(/^-/, '')
  if (/^\d+$/.test(digits) && !digits.startsWith('100')) {
    ids.push(`-100${digits}`)
  }
  return [...new Set(ids)]
}

async function sendTelegramAlert(payload: OpsAlertPayload): Promise<OpsAlertDeliveryResult> {
  const token = envTrim('EVOLUTION_OPS_TELEGRAM_BOT_TOKEN')
  const rawChatId = envTrim('EVOLUTION_OPS_TELEGRAM_CHAT_ID')
  if (!token || !rawChatId) return { channel: 'telegram', ok: false, skipped: true }

  const chatId = normalizeTelegramChatId(rawChatId)
  const text = buildPlainText(payload)

  try {
    let lastError = 'Falha ao enviar Telegram'
    const tried = new Set<string>()

    for (const candidate of telegramGroupIdCandidates(chatId)) {
      if (tried.has(candidate)) continue
      tried.add(candidate)
      const result = await telegramSendMessage(token, candidate, text)
      if (result.ok) return { channel: 'telegram', ok: true }
      lastError = result.error ?? lastError

      if (result.migrateToChatId && !tried.has(result.migrateToChatId)) {
        tried.add(result.migrateToChatId)
        const migrated = await telegramSendMessage(token, result.migrateToChatId, text)
        if (migrated.ok) return { channel: 'telegram', ok: true }
        lastError = migrated.error ?? lastError
      }
    }

    return { channel: 'telegram', ok: false, error: lastError }
  } catch (error) {
    return {
      channel: 'telegram',
      ok: false,
      error: error instanceof Error ? error.message : 'Falha ao enviar Telegram',
    }
  }
}

/** Envia alerta para Discord e Telegram (best-effort). Canais sem env são ignorados. */
export async function sendOpsAlert(payload: OpsAlertPayload): Promise<OpsAlertDeliveryResult[]> {
  const results = await Promise.all([sendDiscordAlert(payload), sendTelegramAlert(payload)])

  for (const result of results) {
    if (!result.ok && !result.skipped) {
      console.error(`[ops-alert/${result.channel}]`, result.error)
    }
  }

  return results
}
