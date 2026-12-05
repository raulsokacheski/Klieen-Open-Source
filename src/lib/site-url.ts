/**
 * URL canônica do site para metadados (Open Graph, Twitter, ícones absolutos).
 * Defina NEXT_PUBLIC_SITE_URL em produção (ex.: https://agenda.exemplo.com).
 * No Coolify, COOLIFY_URL / COOLIFY_FQDN também são aceitos (build e runtime).
 */

function isLocalHost(hostname: string): boolean {
  const host = hostname.toLowerCase()
  return host === 'localhost' || host === '127.0.0.1'
}

/** Aceita URL completa ou FQDN; valores separados por vírgula (ex. COOLIFY_URL). */
export function parsePublicHttpsOrigin(raw: string | undefined): string | null {
  if (!raw?.trim()) return null

  const parts = raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)

  for (const part of parts) {
    try {
      const normalized = part.includes('://') ? part : `https://${part}`
      const url = new URL(normalized.endsWith('/') ? normalized.slice(0, -1) : normalized)
      if (url.protocol === 'https:' && !isLocalHost(url.hostname)) {
        return url.origin
      }
    } catch {
      // try next candidate
    }
  }

  return null
}

/**
 * Origem canônica do app (auth, metadados, links públicos).
 * Não inclui ASAAS_CHECKOUT_CALLBACK_BASE_URL — isso fica só em billing/asaas.
 */
export function resolvePublicSiteOrigin(): string {
  const candidates = [
    process.env.NEXT_PUBLIC_APP_URL,
    process.env.NEXT_PUBLIC_SITE_URL,
    process.env.COOLIFY_URL,
    process.env.COOLIFY_FQDN,
  ]

  for (const raw of candidates) {
    const origin = parsePublicHttpsOrigin(raw)
    if (origin) return origin
  }

  const vercel = process.env.VERCEL_URL?.trim()
  if (vercel) {
    const origin = parsePublicHttpsOrigin(vercel.startsWith('http') ? vercel : `https://${vercel}`)
    if (origin) return origin
  }

  if (process.env.NODE_ENV === 'production') {
    console.error(
      '[site-url] Produção sem URL pública: defina NEXT_PUBLIC_APP_URL ou NEXT_PUBLIC_SITE_URL (ex.: https://agenda.exemplo.com).',
    )
  }

  return 'http://localhost:3000'
}

export function getMetadataBase(): URL {
  return new URL(resolvePublicSiteOrigin())
}
