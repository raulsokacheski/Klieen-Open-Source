/** Mascara e-mail para exibição (ex.: sokac****@gmail.com). */
export function maskLoginEmail(email: string): string {
  const trimmed = email.trim()
  const at = trimmed.indexOf('@')
  if (at <= 0) return trimmed || 'seu e-mail'

  const local = trimmed.slice(0, at)
  const domain = trimmed.slice(at)
  const visibleLength = Math.min(5, Math.max(1, local.length))
  const visible = local.slice(0, visibleLength)

  return `${visible}****${domain}`
}
