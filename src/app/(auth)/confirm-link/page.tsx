import { redirect } from 'next/navigation'
import { ConfirmLinkClient } from './ConfirmLinkClient'
import type { AuthConfirmLinkType } from '@/lib/actions/auth-confirm-link'

type PageProps = {
  searchParams: Promise<{ token_hash?: string; type?: string }>
}

function parseType(raw: string | undefined): AuthConfirmLinkType | null {
  const value = raw?.trim() ?? ''
  if (value === 'recovery' || value === 'signup' || value === 'email_change') return value
  return null
}

export default async function ConfirmLinkPage({ searchParams }: PageProps) {
  const params = await searchParams
  const tokenHash = params.token_hash?.trim() ?? ''
  const type = parseType(params.type)

  if (!tokenHash || !type) {
    redirect(
      `/login?message=${encodeURIComponent('Link inválido ou expirado. Solicite um novo e-mail.')}`,
    )
  }

  return <ConfirmLinkClient tokenHash={tokenHash} type={type} />
}
