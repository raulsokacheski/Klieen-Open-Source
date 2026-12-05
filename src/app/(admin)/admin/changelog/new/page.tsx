import { redirect } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/db-client/server'
import { getAdminUser } from '@/lib/admin-auth'
import { createRelease } from '@/lib/actions/product-changelog'
import { ChangelogEditorForm } from '../ChangelogEditorForm'
import { ArrowLeft, Sparkles } from 'lucide-react'

export const metadata = { title: 'Nova Release — Admin' }

export default async function NewChangelogPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const admin = await getAdminUser(user.id)
  if (!admin) redirect('/p/dashboard')

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-6">
      <div className="flex items-center gap-3">
        <Link
          href="/admin/changelog"
          className="cursor-pointer rounded-xl p-2 text-on-surface-variant transition-colors hover:bg-surface-container-highest"
        >
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <Sparkles className="h-5 w-5 text-primary" />
        <div>
          <h1 className="text-xl font-bold text-on-surface">Nova Release</h1>
          <p className="text-xs text-outline">Patch notes para os usuários do KLIEEN</p>
        </div>
      </div>

      <ChangelogEditorForm action={createRelease} redirectPath="/admin/changelog" />
    </div>
  )
}
