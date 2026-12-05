const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

/** Valida `conta` da URL (UUID do negócio). */
export function parseNativeLogsContaFilter(value: string | undefined | null): string | null {
  const raw = String(value ?? '').trim()
  if (!raw || !UUID_RE.test(raw)) return null
  return raw
}

/** Monta query string da página de logs (paginação + filtro por conta). */
export function buildNativeLogsPageQuery(params: {
  page?: number
  conta?: string | null
}): string {
  const search = new URLSearchParams()
  if (params.page != null && params.page > 1) {
    search.set('page', String(params.page))
  }
  const conta = String(params.conta ?? '').trim()
  if (conta) {
    search.set('conta', conta)
  }
  const q = search.toString()
  return q ? `?${q}` : ''
}
