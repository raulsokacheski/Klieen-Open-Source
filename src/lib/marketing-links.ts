/**
 * Links públicos da cópia aberta.
 * Canal e repositório só aparecem quando o ambiente define a URL.
 * Não há grupo de WhatsApp nem e-mail de vendas embutidos.
 */

function readUrl(name: string): string {
  return process.env[name]?.trim() ?? ''
}

export function getMarketingCommunityUrl(): string {
  return readUrl('NEXT_PUBLIC_KLIEEN_COMMUNITY_URL') || readUrl('NEXT_PUBLIC_KLIEEN_REPO_URL')
}

export function getMarketingRepoUrl(): string {
  return readUrl('NEXT_PUBLIC_KLIEEN_REPO_URL')
}

/** Props para `<a>`. `null` quando não há URL configurada. */
export function getMarketingCommunityAnchorProps(): {
  href: string
  target?: '_blank'
  rel?: 'noopener noreferrer'
} | null {
  const href = getMarketingCommunityUrl()
  if (!href) return null
  if (href.startsWith('http://') || href.startsWith('https://')) {
    return { href, target: '_blank', rel: 'noopener noreferrer' }
  }
  return { href }
}

/** Mantido para CTAs antigos: aponta para o repositório ou para o canal, nunca para vendas. */
export function getMarketingZoomInterestUrl(): string {
  return getMarketingRepoUrl() || getMarketingCommunityUrl()
}
