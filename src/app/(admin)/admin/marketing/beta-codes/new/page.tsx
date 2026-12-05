import { redirect } from 'next/navigation'
import { createClient } from '@/lib/db-client/server'
import { getAdminUser } from '@/lib/admin-auth'
import { createBetaAccessCode } from '@/lib/actions/admin-beta-codes'
import { BetaCodeEditorForm } from '../BetaCodeEditorForm'
import { MarketingSubNav } from '../../MarketingSubNav'

export const metadata = { title: 'Novo código beta — Marketing' }

export default async function NewBetaCodePage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const admin = await getAdminUser(user.id)
  if (!admin || admin.role !== 'full_access') redirect('/admin/dashboard')

  return (
    <div className="mx-auto max-w-5xl">
      <MarketingSubNav />
      <h2 className="mb-6 text-lg font-bold text-on-surface">Novo código beta</h2>
      <BetaCodeEditorForm
        action={createBetaAccessCode}
        redirectPath="/admin/marketing/beta-codes"
      />
    </div>
  )
}
