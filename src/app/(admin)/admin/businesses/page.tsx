import { redirect } from 'next/navigation'

interface Props {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

/** Legado: Negócios unificados em Contas (busca por q/since preservada). */
export default async function AdminBusinessesRedirectPage({ searchParams }: Props) {
  const params = await searchParams
  const sp = new URLSearchParams()
  for (const key of ['q', 'since', 'page'] as const) {
    const value = params[key]
    if (value == null) continue
    if (Array.isArray(value)) {
      for (const v of value) sp.append(key, v)
    } else {
      sp.set(key, value)
    }
  }
  const qs = sp.toString()
  redirect(qs ? `/admin/contas?${qs}` : '/admin/contas')
}
