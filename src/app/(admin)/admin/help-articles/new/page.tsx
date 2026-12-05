import { redirect } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/db-client/server'
import { getAdminUser } from '@/lib/admin-auth'
import { createArticle } from '@/lib/actions/help-articles'
import { ArticleEditorForm } from '../ArticleEditorForm'
import { ArrowLeft, BookOpen } from 'lucide-react'

export const metadata = { title: 'Novo Artigo — Admin' }

export default async function NewHelpArticlePage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const admin = await getAdminUser(user.id)
  if (!admin) redirect('/p/dashboard')

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <Link
          href="/admin/help-articles"
          className="cursor-pointer p-2 rounded-xl text-on-surface-variant hover:bg-surface-container-highest transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
        </Link>
        <BookOpen className="w-5 h-5 text-primary" />
        <div>
          <h1 className="text-xl font-bold text-on-surface">Novo Artigo</h1>
          <p className="text-xs text-outline">Crie um novo artigo para a Central de Ajuda</p>
        </div>
      </div>

      <ArticleEditorForm
        action={createArticle}
        redirectPath="/admin/help-articles"
      />
    </div>
  )
}
