import 'server-only'

import {
  brazilMobileAlternateDigits,
} from '@/lib/phone/brazil-mobile-alternate'
import { normalizeBrazilPhoneDigits } from '@/lib/phone/normalize-brazil-phone'
import {
  EVOLUTION_CONNECTION_RETRY_DELAYS_MS,
  isRetryableEvolutionConnectionError,
  sleep,
} from '@/lib/messaging/providers/evolution/connection-retry'
import { toWhatsAppRecipientJid } from '@/lib/messaging/providers/evolution/recipient'
import type { SendTextAttempt, SendTextOptions, SendTextResult } from '@/lib/messaging/types'

function collectErrorStrings(v: unknown): string[] {
  if (typeof v === 'string') {
    const t = v.trim()
    return t ? [t] : []
  }
  if (Array.isArray(v)) return v.flatMap(collectErrorStrings)
  return []
}

function formatEvolutionErrorPayload(parsed: unknown): string | null {
  if (!parsed || typeof parsed !== 'object') return null
  const p = parsed as Record<string, unknown>

  if (p.response !== null && typeof p.response === 'object') {
    const msg = (p.response as Record<string, unknown>).message
    const fromNested = collectErrorStrings(msg)
    if (fromNested.length) return fromNested.join(' · ')
  }

  const fromTop = collectErrorStrings(p.message)
  if (fromTop.length) return fromTop.join(' · ')

  const err = p.error
  if (typeof err === 'string' && err.trim()) return err.trim()

  return null
}

/** Evolution retorna exists:false quando o JID não está no WhatsApp. */
export function evolutionResponseIndicatesRecipientNotExists(parsed: unknown): boolean {
  if (!parsed || typeof parsed !== 'object') return false
  const p = parsed as Record<string, unknown>
  const resp = p.response
  if (resp == null || typeof resp !== 'object') return false

  const msg = (resp as Record<string, unknown>).message
  if (!Array.isArray(msg)) return false

  return msg.some((item) => {
    if (!item || typeof item !== 'object') return false
    return (item as Record<string, unknown>).exists === false
  })
}

async function sendOnce(
  serverUrl: string,
  instanceName: string,
  apiKey: string,
  digits: string,
  text: string,
  linkPreview?: boolean,
): Promise<SendTextAttempt> {
  const recipient = toWhatsAppRecipientJid(digits)
  if (!recipient.trim()) {
    return {
      digits,
      recipient: '',
      ok: false,
      detail: 'Número de destino inválido ou incompleto para WhatsApp (confira DDD e código do país).',
    }
  }

  const base = serverUrl.replace(/\/+$/, '')
  const url = `${base}/message/sendText/${encodeURIComponent(instanceName)}`

  let response: Response
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: apiKey,
      },
      body: JSON.stringify({
        number: recipient,
        text,
        ...(typeof linkPreview === 'boolean' ? { linkPreview } : {}),
      }),
      signal: AbortSignal.timeout(15_000),
    })
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    if (msg.toLowerCase().includes('timeout') || msg.toLowerCase().includes('abort')) {
      return {
        digits,
        recipient,
        ok: false,
        detail: 'A requisição excedeu o tempo limite. Verifique o endereço do servidor e tente novamente.',
      }
    }
    return {
      digits,
      recipient,
      ok: false,
      detail: 'Falha na conexão com o servidor WhatsApp. Verifique o endereço do servidor.',
    }
  }

  if (!response.ok) {
    let detail = 'Erro desconhecido da API.'
    let recipientNotFound = false
    try {
      const raw = await response.text()
      try {
        const parsed = JSON.parse(raw) as unknown
        recipientNotFound = evolutionResponseIndicatesRecipientNotExists(parsed)
        detail = formatEvolutionErrorPayload(parsed) ?? detail
        if (recipientNotFound) {
          detail = 'Número não encontrado no WhatsApp (exists: false).'
        }
      } catch {
        if (raw?.trim()) detail = raw.trim().slice(0, 500)
      }
    } catch { /* ignore */ }
    return {
      digits,
      recipient,
      ok: false,
      httpStatus: response.status,
      detail: `Erro do servidor WhatsApp (${response.status}): ${detail}`,
      recipientNotFound,
    }
  }

  return { digits, recipient, ok: true }
}

async function sendOnceWithConnectionRetry(
  serverUrl: string,
  instanceName: string,
  apiKey: string,
  digits: string,
  text: string,
  linkPreview?: boolean,
): Promise<SendTextAttempt[]> {
  const batch: SendTextAttempt[] = []

  for (let i = 0; i < EVOLUTION_CONNECTION_RETRY_DELAYS_MS.length; i++) {
    if (i > 0) await sleep(EVOLUTION_CONNECTION_RETRY_DELAYS_MS[i])
    const attempt = await sendOnce(serverUrl, instanceName, apiKey, digits, text, linkPreview)
    batch.push(attempt)
    if (attempt.ok || !isRetryableEvolutionConnectionError(attempt)) break
  }

  return batch
}

function summarizeFailedAttempts(attempts: SendTextAttempt[]): string {
  const parts = attempts
    .filter((a) => !a.ok)
    .map((a, i) => {
      const label = i === 0 ? '1ª tentativa' : '2ª tentativa'
      const variant =
        a.digits.length === 13 && a.digits.startsWith('55')
          ? 'com 9º dígito'
          : a.digits.length === 12 && a.digits.startsWith('55')
            ? 'sem 9º dígito'
            : 'formato informado'
      const reason = a.recipientNotFound
        ? 'não existe no WhatsApp'
        : (a.detail ?? 'falhou')
      return `${label} (${variant}, ${a.digits}): ${reason}`
    })
  return parts.join(' · ')
}

/**
 * POST /message/sendText/{instanceName} (Evolution API).
 */
export async function sendTextViaEvolution(
  serverUrl: string,
  instanceName: string,
  apiKey: string,
  to: string,
  text: string,
  options?: SendTextOptions,
): Promise<SendTextResult> {
  const sourceDigits = normalizeBrazilPhoneDigits(to)
  if (!sourceDigits) {
    return {
      error: 'Número de destino inválido ou incompleto para WhatsApp (confira DDD e código do país).',
      attempts: [],
    }
  }

  const alternateDigits =
    options?.brMobileNineFallback !== false ? brazilMobileAlternateDigits(sourceDigits) : null
  const digitsToTry = alternateDigits ? [sourceDigits, alternateDigits] : [sourceDigits]

  const attempts: SendTextAttempt[] = []

  for (const digits of digitsToTry) {
    const batch = await sendOnceWithConnectionRetry(
      serverUrl,
      instanceName,
      apiKey,
      digits,
      text,
      options?.linkPreview,
    )
    attempts.push(...batch)
    const attempt = batch[batch.length - 1]
    if (!attempt) break

    if (attempt.ok) {
      return {
        success: true,
        digits: attempt.digits,
        recipient: attempt.recipient,
        usedFallback: digits !== sourceDigits,
        sourceDigits,
        attempts,
      }
    }

    if (!attempt.recipientNotFound) {
      break
    }
  }

  return {
    error:
      attempts.length > 1
        ? `Não foi possível enviar após ${attempts.length} tentativas. ${summarizeFailedAttempts(attempts)}`
        : (attempts[0]?.detail ?? 'Não foi possível enviar a mensagem.'),
    attempts,
  }
}
