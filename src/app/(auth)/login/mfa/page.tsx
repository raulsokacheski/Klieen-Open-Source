import { redirect } from 'next/navigation'
import { createClient } from '@/lib/db-client/server'
import { isMfaGateActive } from '@/lib/auth/mfa-fallback'
import { getAccountMfaStatus } from '@/lib/auth/mfa-status'
import { MfaLoginForm } from './MfaLoginForm'

type PageProps = {
  searchParams: Promise<{ next?: string }>
}

export default async function LoginMfaPage({ searchParams }: PageProps) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) redirect('/login')

  const mfaStatus = await getAccountMfaStatus(supabase, user.id)
  if (!mfaStatus.enrolled) redirect('/home')

  if (!(await isMfaGateActive(supabase, user.id))) {
    redirect('/home')
  }

  const { next } = await searchParams

  return (
    <MfaLoginForm
      totpEnabled={mfaStatus.totpEnabled}
      emailEnabled={mfaStatus.emailEnabled}
      loginEmail={user.email ?? ''}
      next={next ?? null}
    />
  )
}
