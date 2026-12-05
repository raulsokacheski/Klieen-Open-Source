/**
 * Tipos agnósticos de provedor — use via `@/lib/messaging`.
 * Implementações concretas ficam em `providers/`.
 */

export type MessagingProviderId = 'evolution' | 'none'

export type MessagingInstanceCredentials = {
  serverUrl: string
  instanceName: string
  apiKey: string
}

export type SendTextOptions = {
  /** Tenta variante BR com/sem 9º dígito quando o provedor sinaliza número inexistente. */
  brMobileNineFallback?: boolean
  /** false tira a capa que o WhatsApp gera a partir do primeiro link. */
  linkPreview?: boolean
}

export type SendTextAttempt = {
  digits: string
  recipient: string
  ok: boolean
  httpStatus?: number
  detail?: string
  recipientNotFound?: boolean
}

export type SendTextResult =
  | {
      success: true
      digits: string
      recipient: string
      usedFallback: boolean
      sourceDigits: string
      attempts: SendTextAttempt[]
    }
  | {
      error: string
      attempts: SendTextAttempt[]
    }

export type DeliveryNoteMeta = {
  recipientSent: string | null
  deliveryNote: string | null
  errorMessage: string | null
}
