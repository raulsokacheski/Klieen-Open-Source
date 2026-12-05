/** Mesma lógica do modal «Ver perfil» na agenda pública. */
export function publicDescriptionToParagraphs(raw: string): string[] {
  const t = raw.trim()
  if (!t) return []
  const byBlank = t.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean)
  if (byBlank.length > 1) return byBlank
  return t.split(/\n/).map((p) => p.trim()).filter(Boolean)
}

export const PUBLIC_DESCRIPTION_MAX_LENGTH = 4000
