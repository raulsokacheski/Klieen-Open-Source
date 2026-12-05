/** URL do bucket público Supabase (storage object/public). */
export function isSupabasePublicStorageImageUrl(src: string): boolean {
  try {
    const u = new URL(src.trim())
    return (
      u.protocol === 'https:' &&
      u.hostname.endsWith('.supabase.co') &&
      u.pathname.includes('/storage/v1/object/public/')
    )
  } catch {
    return false
  }
}

/**
 * Sempre desativa o otimizador do next/image para mídia pública.
 * URLs do bucket Supabase respondem 200 direto; `/_next/image` retorna 400 em produção (Coolify/Cloudflare).
 */
export function publicMediaImageUnoptimized(_src: string): boolean {
  return true
}
