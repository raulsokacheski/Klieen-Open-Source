/** Normaliza `practice_areas` vindos do Postgres (text[]) ou JSON. */
export function normalizePracticeAreas(raw: unknown): string[] {
  if (raw == null) return []
  if (Array.isArray(raw)) {
    return [...new Set(raw.map((a) => String(a).trim()).filter(Boolean))]
  }
  return []
}

/**
 * Uma linha para subtítulo / busca legada: profissão · área1 · área2 · registro.
 * Usa `legacySpecialty` só quando não há profession nem áreas (dados antigos).
 */
export function professionalOneLineLabel(
  profession: string | null | undefined,
  practiceAreas: string[] | null | undefined,
  legacySpecialty: string | null | undefined,
  professionalRegistry?: string | null | undefined,
): string | null {
  const p = (profession ?? '').trim()
  const areas = normalizePracticeAreas(practiceAreas)
  const reg = (professionalRegistry ?? '').trim()
  let line: string | null = null
  if (p || areas.length > 0) {
    line = [p, ...areas].filter(Boolean).join(' · ') || null
  } else {
    const leg = (legacySpecialty ?? '').trim()
    line = leg || null
  }
  if (reg) {
    line = line ? `${line} · ${reg}` : reg
  }
  return line
}
