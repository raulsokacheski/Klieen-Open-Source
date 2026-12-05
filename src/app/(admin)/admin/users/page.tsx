import { redirect } from 'next/navigation'

interface Props {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

/** Legado: Usuários unificados em Contas. */
export default async function AdminUsersRedirectPage({ searchParams }: Props) {
  const params = await searchParams
  const sp = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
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
