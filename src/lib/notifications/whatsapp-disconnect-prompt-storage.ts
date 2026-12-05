export const WHATSAPP_DISCONNECT_PROMPT_MAX_SHOWS = 1

/** Aguarda alguns segundos após o login antes de exibir o aviso. */
export const WHATSAPP_DISCONNECT_PROMPT_INITIAL_DELAY_MS = 5 * 1000

export function whatsappDisconnectPromptStorageKey(
  userId: string,
  sessionStartedAt: string,
  businessId: string,
): string {
  return `klieen:wa-disconnect-prompt:${userId}:${sessionStartedAt}:${businessId}`
}

export function readWhatsAppDisconnectPromptCount(key: string): number {
  if (typeof sessionStorage === 'undefined') return WHATSAPP_DISCONNECT_PROMPT_MAX_SHOWS
  const raw = sessionStorage.getItem(key)
  const parsed = parseInt(raw ?? '0', 10)
  return Number.isFinite(parsed) ? parsed : 0
}

export function incrementWhatsAppDisconnectPromptCount(key: string): number {
  const next = readWhatsAppDisconnectPromptCount(key) + 1
  sessionStorage.setItem(key, String(next))
  return next
}
