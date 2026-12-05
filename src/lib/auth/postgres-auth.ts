/** Login local ligado quando o Postgres nosso está configurado e não é o Supabase. */
export function isPostgresAuthEnabled(): boolean {
  const host = process.env.POSTGRES_HOST
  const appPassword = process.env.SERVICE_PASSWORD_64_APP || process.env.SERVICE_PASSWORD_APP
  if (host && appPassword) return true

  const url = process.env.DATABASE_URL
  if (!url) return false
  if (url.includes('supabase.co') || url.includes('supabase.com')) return false
  return true
}

export function sessionSecret(): string | null {
  const value = process.env.SESSION_SECRET || process.env.SERVICE_PASSWORD_64_APP || process.env.SERVICE_PASSWORD_APP
  const trimmed = value?.trim()
  return trimmed ? trimmed : null
}
