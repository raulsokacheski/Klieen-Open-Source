import { redirect } from 'next/navigation'
import { createClient } from '@/lib/db-client/server'
import { InviteAcceptClient } from './InviteAcceptClient'

type PageProps = {
  searchParams: Promise<{ token_hash?: string }>
}

export default async function InviteAcceptPage({ searchParams }: PageProps) {
  const { token_hash: tokenHash } = await searchParams
  const trimmed = tokenHash?.trim() ?? ''
  if (!trimmed) {
    redirect(
      `/login?message=${encodeURIComponent('Link inválido ou expirado. Peça um novo convite ao responsável.')}`,
    )
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  return <InviteAcceptClient tokenHash={trimmed} currentEmail={user?.email ?? null} />
}
