import type { ProfessionalSummary } from '@/lib/actions/professionals'

export const SELECTED_PROFESSIONAL_COOKIE = 'selected_professional_id'
export const SELECTED_PROFESSIONAL_STORAGE_KEY = 'selected_professional_id'

const COOKIE_MAX_AGE_SEC = 60 * 60 * 24 * 365

export function isValidSelectedProfessionalId(
  id: string | null | undefined,
  professionals: Pick<ProfessionalSummary, 'id'>[],
): id is string {
  return Boolean(id && professionals.some((p) => p.id === id))
}

/** Profissional ativo no seletor: cookie/localStorage válido ou primeiro da lista. */
export function resolveSelectedProfessionalId(
  professionals: Pick<ProfessionalSummary, 'id'>[],
  preferredId?: string | null,
): string | null {
  if (isValidSelectedProfessionalId(preferredId, professionals)) return preferredId
  return professionals[0]?.id ?? null
}

export function syncSelectedProfessionalCookie(id: string | null): void {
  if (typeof document === 'undefined') return
  if (id) {
    document.cookie = `${SELECTED_PROFESSIONAL_COOKIE}=${encodeURIComponent(id)}; path=/; max-age=${COOKIE_MAX_AGE_SEC}; SameSite=Lax`
  } else {
    document.cookie = `${SELECTED_PROFESSIONAL_COOKIE}=; path=/; max-age=0; SameSite=Lax`
  }
}
