export type SmtpConfig = {
  host: string
  port: number
  secure: boolean
  user: string
  pass: string
  from: string
}

/** True quando `KLIEEN_EMAIL_MODE=smtp` e credenciais mínimas estão presentes. */
export function isSmtpEmailConfigured(): boolean {
  const mode = (process.env.KLIEEN_EMAIL_MODE ?? '').trim().toLowerCase()
  if (mode !== 'smtp') return false
  const host = (process.env.SMTP_HOST ?? '').trim()
  const user = (process.env.SMTP_USER ?? '').trim()
  const pass = process.env.SMTP_PASS ?? ''
  return Boolean(host && user && pass)
}

/**
 * Lê SMTP_* do ambiente.
 * Hostinger típico: host=smtp.hostinger.com, port=465, SMTP_SECURE=true
 * Alternativa: port=587, SMTP_SECURE=false (STARTTLS).
 */
export function readSmtpConfig(): SmtpConfig | null {
  if (!isSmtpEmailConfigured()) return null

  const host = (process.env.SMTP_HOST ?? '').trim()
  const user = (process.env.SMTP_USER ?? '').trim()
  const pass = process.env.SMTP_PASS ?? ''
  const portRaw = (process.env.SMTP_PORT ?? '465').trim()
  const port = Number(portRaw)
  if (!Number.isFinite(port) || port < 1 || port > 65535) return null

  const secureEnv = (process.env.SMTP_SECURE ?? '').trim().toLowerCase()
  const secure = secureEnv === 'true' || secureEnv === '1' || (!secureEnv && port === 465)

  const fromRaw = (process.env.SMTP_FROM ?? '').trim()
  const from = fromRaw || user

  return { host, port, secure, user, pass, from }
}
