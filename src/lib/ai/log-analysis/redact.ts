const MAX_UA_LEN = 120
const MAX_STACK_LEN = 800

export function maskEmail(email: string | null | undefined): string | null {
  if (!email?.trim()) return null
  const [local, domain] = email.trim().split('@')
  if (!domain) return '***'
  const visible = local.slice(0, 1)
  return `${visible}***@${domain}`
}

export function truncateText(value: string | null | undefined, max: number): string | null {
  if (!value) return null
  if (value.length <= max) return value
  return value.slice(0, max) + '…'
}

export function redactSecurityEntry(entry: Record<string, unknown>): Record<string, unknown> {
  const next = { ...entry }
  if (typeof next.user_agent === 'string') {
    next.user_agent = truncateText(next.user_agent, MAX_UA_LEN)
  }
  return next
}

export function redactMonitoringEntry(
  entry: Record<string, unknown>,
  includeStack: boolean,
): Record<string, unknown> {
  const next = { ...entry }
  if (typeof next.user_agent === 'string') {
    next.user_agent = truncateText(next.user_agent, MAX_UA_LEN)
  }
  if (typeof next.actor_email === 'string') {
    next.actor_email = maskEmail(next.actor_email)
  }
  if (!includeStack) {
    next.stack = null
  } else if (typeof next.stack === 'string') {
    next.stack = truncateText(next.stack, MAX_STACK_LEN)
  }
  return next
}
