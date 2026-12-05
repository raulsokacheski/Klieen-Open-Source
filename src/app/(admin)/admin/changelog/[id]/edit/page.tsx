import { notFound, redirect } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/db-client/server'
import { getAdminUser } from '@/lib/admin-auth'
import { getAdminReleaseById, updateRelease } from '@/lib/actions/product-changelog'
import { ChangelogEditorForm } from '../../ChangelogEditorForm'
import { ArrowLeft, Sparkles } from 'lucide-react'

interface Props {
  params: Promise<{ id: string }>
}

export const metadata = { title: 'Editar Release — Admin' }

export default async function EditChangelogPage({ params }: Props) {
  const { id } = await params

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const admin = await getAdminUser(user.id)
  if (!admin) redirect('/p/dashboard')

  const release = await getAdminReleaseById(id)
  if (!release) notFound()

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
          <h1 className="text-xl font-bold text-on-surface">Editar Release</h1>
          <p className="text-xs text-outline">{release.title}</p>
        </div>
      </div>

      <ChangelogEditorForm
        release={release}
        action={updateRelease}
        redirectPath="/admin/changelog"
      />
    </div>
  )
}
