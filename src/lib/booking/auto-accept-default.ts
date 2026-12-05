/** Padrão do produto: novos agendamentos são confirmados automaticamente. */
export const AUTO_ACCEPT_REQUESTS_DEFAULT = true

export function resolveAutoAcceptRequests(value: boolean | null | undefined): boolean {
  if (value == null) return AUTO_ACCEPT_REQUESTS_DEFAULT
  return value
}
