/**
 * Extrai URL de embed a partir de links públicos do YouTube.
 */

export function getYoutubeEmbedSrc(videoPageUrl: string): string | null {
  const trimmed = videoPageUrl.trim()
  let u: URL
  try {
    u = new URL(trimmed)
  } catch {
    return null
  }
  if (u.protocol !== 'https:') return null

  const h = u.hostname.replace(/^www\./, '').toLowerCase()

  if (h === 'youtu.be') {
    const id = u.pathname.replace(/^\//, '').split('/')[0]
    if (!id || !/^[a-zA-Z0-9_-]{6,}$/.test(id)) return null
    return `https://www.youtube.com/embed/${encodeURIComponent(id)}`
  }

  if (h === 'youtube.com' || h === 'm.youtube.com') {
    if (u.pathname === '/watch') {
      const id = u.searchParams.get('v')
      if (!id || !/^[a-zA-Z0-9_-]{6,}$/.test(id)) return null
      return `https://www.youtube.com/embed/${encodeURIComponent(id)}`
    }
    if (u.pathname.startsWith('/embed/')) {
      const id = u.pathname.slice('/embed/'.length).split('/')[0]
      if (!id || !/^[a-zA-Z0-9_-]{6,}$/.test(id)) return null
      return `https://www.youtube.com/embed/${encodeURIComponent(id)}`
    }
    if (u.pathname.startsWith('/shorts/')) {
      const id = u.pathname.slice('/shorts/'.length).split('/')[0]
      if (!id || !/^[a-zA-Z0-9_-]{6,}$/.test(id)) return null
      return `https://www.youtube.com/embed/${encodeURIComponent(id)}`
    }
  }

  return null
}

export function isYoutubeUrl(videoPageUrl: string): boolean {
  return getYoutubeEmbedSrc(videoPageUrl) !== null
}
