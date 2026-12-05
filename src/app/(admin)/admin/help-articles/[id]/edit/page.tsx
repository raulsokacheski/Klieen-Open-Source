import { redirect, notFound } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/db-client/server'
import { getAdminUser } from '@/lib/admin-auth'
import { getAdminArticleById, updateArticle } from '@/lib/actions/help-articles'
import { ArticleEditorForm } from '../../ArticleEditorForm'
import { ArrowLeft, BookOpen } from 'lucide-react'

interface Props {
  params: Promise<{ id: string }>
}

export const metadata = { title: 'Editar Artigo — Admin' }

export default async function EditHelpArticlePage({ params }: Props) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const admin = await getAdminUser(user.id)
  if (!admin) redirect('/p/dashboard')

  const { id } = await params
  const article = await getAdminArticleById(id)
  if (!article) notFound()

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
          <h1 className="text-xl font-bold text-on-surface">Editar Artigo</h1>
          <p className="text-xs text-outline font-mono">/ajuda/{article.slug}</p>
        </div>
      </div>

      <ArticleEditorForm
        article={article}
        action={updateArticle}
        redirectPath="/admin/help-articles"
      />
    </div>
  )
}
