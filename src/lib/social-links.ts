const HOST_LIKE_RE = /^[a-z0-9.-]+\.[a-z]{2,}(?:\/.*)?$/i

function normalizeUrl(rawValue: string | null | undefined): string | null {
  const raw = (rawValue ?? '').trim()
  if (!raw) return null

  const withScheme = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`

  try {
    const url = new URL(withScheme)
    if (!url.hostname.includes('.')) return null
    return url.toString().replace(/\/$/, '')
  } catch {
    return null
  }
}

function normalizeUrlWithFallbackDomain(
  rawValue: string | null | undefined,
  domain: string,
): string | null {
  const raw = (rawValue ?? '').trim()
  if (!raw) return null

  if (/^https?:\/\//i.test(raw) || HOST_LIKE_RE.test(raw)) {
    return normalizeUrl(raw)
  }

  const path = raw.replace(/^@+/, '').replace(/^\/+/, '').trim()
  if (!path) return null

  return normalizeUrl(`https://${domain}/${path}`)
}

export function normalizeInstagramHandle(rawValue: string | null | undefined): string | null {
  const raw = (rawValue ?? '').trim()
  if (!raw) return null

  const match = raw.match(/^https?:\/\/(?:www\.)?instagram\.com\/([^/?#]+)/i)
  const handle = (match ? match[1] : raw).replace(/^@+/, '').trim()

  if (!handle || !/^[A-Za-z0-9._]{1,30}$/.test(handle)) return null

  return handle
}

export function normalizeFacebookUrl(rawValue: string | null | undefined): string | null {
  return normalizeUrlWithFallbackDomain(rawValue, 'facebook.com')
}

export function normalizeLinkedinUrl(rawValue: string | null | undefined): string | null {
  const raw = (rawValue ?? '').trim()
  if (!raw) return null

  if (/^https?:\/\//i.test(raw) || HOST_LIKE_RE.test(raw)) {
    return normalizeUrl(raw)
  }

  const path = raw.replace(/^\/+/, '').trim()
  if (!/^(in|company|school|showcase)\//i.test(path)) return null

  return normalizeUrl(`https://linkedin.com/${path}`)
}

export function buildInstagramUrl(handle: string | null | undefined): string | null {
  const normalized = normalizeInstagramHandle(handle)
  if (!normalized) return null
  return `https://instagram.com/${normalized}`
}

export function buildFacebookUrl(rawValue: string | null | undefined): string | null {
  return normalizeFacebookUrl(rawValue)
}

export function buildLinkedinUrl(rawValue: string | null | undefined): string | null {
  return normalizeLinkedinUrl(rawValue)
}
