import type { SecurityCategory, SecurityReason, SecurityThreatLevel } from '@/lib/security/types'

export const SUSPICIOUS_PATH_PATTERNS: RegExp[] = [
  /\/wp(-|\/|$|includes|admin|content)/i,
  /wlwmanifest\.xml/i,
  /xmlrpc\.php/i,
  /\.env(\.|$|\/)/i,
  /\/\.git/i,
  /phpmyadmin/i,
  /\/admin\.php/i,
  /\.php(\?|$)/i,
  /vendor\/phpunit/i,
  /\/cgi-bin\//i,
  /\/shell/i,
  /eval-stdin/i,
  /\/actuator/i,
  /\/\.aws/i,
  /\/boaform\//i,
  /\/sdk\//i,
  /\/solr\//i,
]

export const SCANNER_UA_PATTERNS: RegExp[] = [
  /sqlmap/i,
  /nikto/i,
  /nmap/i,
  /masscan/i,
  /zgrab/i,
  /acunetix/i,
  /nessus/i,
  /dirbuster/i,
  /gobuster/i,
]

export const BOT_UA_PATTERNS: RegExp[] = [
  /bot/i,
  /crawl/i,
  /spider/i,
  /slurp/i,
  /mediapartners/i,
  /facebookexternalhit/i,
  /bingpreview/i,
]

/** Polling interno — não gera evento de segurança. */
export const INTERNAL_POLL_PATHS = [
  '/api/monitoring/ingest',
] as const

export const RATE_SPIKE_REASONS: SecurityReason[] = [
  'wp_probe',
  'path_probe',
  'isbot',
  'scanner_ua',
  'api_auth_fail',
  'api_rate_limited',
  'api_server_error',
  'rate_spike',
]

export function normalizeSecurityPath(path: string): string {
  return path.split('?')[0].replace(/\.data$/, '')
}

export function isApiPath(path: string): boolean {
  return path.startsWith('/api/')
}

export function isInternalPollPath(path: string): boolean {
  const normalized = normalizeSecurityPath(path)
  return INTERNAL_POLL_PATHS.some(
    (p) => normalized === p || normalized.startsWith(`${p}/`),
  )
}

export function shouldSkipSecurityPath(path: string): boolean {
  const normalized = normalizeSecurityPath(path)
  if (normalized === '/health' || normalized === '/favicon.ico') return true
  if (normalized.startsWith('/_next')) return true
  if (normalized.startsWith('/assets')) return true
  return false
}

export function isSuspiciousPath(path: string): boolean {
  return SUSPICIOUS_PATH_PATTERNS.some((re) => re.test(path))
}

export function isScannerUserAgent(userAgent: string): boolean {
  return SCANNER_UA_PATTERNS.some((re) => re.test(userAgent))
}

export function isBotUserAgent(userAgent: string | null): boolean {
  if (!userAgent) return false
  return BOT_UA_PATTERNS.some((re) => re.test(userAgent))
}

export function isMeaningfulSecurityAlert(
  reason: SecurityReason,
  context: Record<string, unknown> | null,
): boolean {
  if (reason === 'api_call') return false
  if (reason === 'rate_spike' && context?.originalReason === 'api_call') return false
  return true
}

export function isRateSpikeCandidate(category: SecurityCategory, reason: SecurityReason): boolean {
  return category === 'bot' || RATE_SPIKE_REASONS.includes(reason)
}

export type TrafficClassification = {
  category: SecurityCategory
  reason: SecurityReason
  threatLevel: SecurityThreatLevel
}

export function classifyTraffic(input: {
  userAgent: string | null
  path: string
  statusCode: number
}): TrafficClassification | null {
  const ua = input.userAgent ?? ''
  const path = normalizeSecurityPath(input.path)
  const { statusCode } = input

  if (isInternalPollPath(path)) return null

  if (isApiPath(path)) {
    if (statusCode === 401 || statusCode === 403) {
      return { category: 'api', reason: 'api_auth_fail', threatLevel: 'warn' }
    }
    if (statusCode === 429) {
      return { category: 'api', reason: 'api_rate_limited', threatLevel: 'warn' }
    }
    if (statusCode >= 500) {
      return { category: 'api', reason: 'api_server_error', threatLevel: 'warn' }
    }
    return null
  }

  const suspiciousPath = isSuspiciousPath(path)
  const scannerUa = isScannerUserAgent(ua)
  const botByUa = isBotUserAgent(ua)

  if (!botByUa && !suspiciousPath && !scannerUa) return null

  let reason: SecurityReason = 'isbot'
  if (suspiciousPath && /wp|wlwmanifest|xmlrpc/i.test(path)) {
    reason = 'wp_probe'
  } else if (suspiciousPath) {
    reason = 'path_probe'
  } else if (scannerUa) {
    reason = 'scanner_ua'
  }

  const threatLevel: SecurityThreatLevel =
    reason === 'wp_probe' || reason === 'path_probe' || scannerUa ? 'warn' : 'info'

  return { category: 'bot', reason, threatLevel }
}
