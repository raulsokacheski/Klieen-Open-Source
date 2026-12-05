import 'server-only'

/** Converte nextDueDate Asaas (YYYY-MM-DD) em expires_at ISO (fim do dia America/Sao_Paulo). */
export function accessUntilFromNextDueDate(nextDueDate: string | null | undefined): string {
  if (!nextDueDate) {
    const fallback = new Date()
    fallback.setDate(fallback.getDate() + 7)
    return fallback.toISOString()
  }
  const end = new Date(`${nextDueDate}T23:59:59-03:00`)
  if (Number.isNaN(end.getTime()) || end.getTime() <= Date.now()) {
    const fallback = new Date()
    fallback.setDate(fallback.getDate() + 7)
    return fallback.toISOString()
  }
  return end.toISOString()
}
