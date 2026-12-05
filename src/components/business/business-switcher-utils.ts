import type { BusinessOption } from '@/components/AccountSelector'

/** Acima deste total, o dropdown mostra prévia + link para a página completa. */
export const BUSINESS_DROPDOWN_FULL_LIST_LIMIT = 4

/** Máximo de itens por seção no dropdown quando há muitos negócios. */
export const BUSINESS_DROPDOWN_SECTION_PREVIEW = 3

export function getBusinessPreviewList(
  businesses: BusinessOption[],
  currentBusinessId: string | undefined,
  limit: number,
): { preview: BusinessOption[]; hiddenCount: number } {
  if (businesses.length <= limit) {
    return { preview: businesses, hiddenCount: 0 }
  }

  const current = businesses.find((b) => b.id === currentBusinessId)
  const others = businesses.filter((b) => b.id !== currentBusinessId)
  const preview = current
    ? [current, ...others.slice(0, limit - 1)]
    : others.slice(0, limit)

  return {
    preview,
    hiddenCount: businesses.length - preview.length,
  }
}

export function filterBusinessesByQuery(
  businesses: BusinessOption[],
  query: string,
): BusinessOption[] {
  const q = query.trim().toLowerCase()
  if (!q) return businesses

  return businesses.filter((b) => {
    const haystack = [b.name, b.city, b.state].join(' ').toLowerCase()
    return haystack.includes(q)
  })
}
