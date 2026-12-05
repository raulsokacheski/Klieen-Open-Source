export const ADMIN_NEW_WINDOW_DAYS = 7

export type AdminSinceFilter = '7d' | '30d' | 'all'

export function sinceToIso(since: AdminSinceFilter): string | null {
  if (since === 'all') return null
  const days = since === '7d' ? ADMIN_NEW_WINDOW_DAYS : 30
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString()
}

export function isWithinNewWindow(createdAt: string): boolean {
  const cutoff = sinceToIso('7d')
  if (!cutoff) return false
  return new Date(createdAt).getTime() >= new Date(cutoff).getTime()
}

export function relativeTimeLabel(createdAt: string): string {
  const diffMs = Date.now() - new Date(createdAt).getTime()
  const diffMin = Math.floor(diffMs / 60_000)
  if (diffMin < 1) return 'agora'
  if (diffMin < 60) return `há ${diffMin} min`
  const diffH = Math.floor(diffMin / 60)
  if (diffH < 24) return `há ${diffH}h`
  const diffD = Math.floor(diffH / 24)
  if (diffD === 1) return 'há 1 dia'
  if (diffD < 7) return `há ${diffD} dias`
  return new Date(createdAt).toLocaleDateString('pt-BR', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}
