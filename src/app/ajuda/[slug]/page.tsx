import { notFound } from 'next/navigation'
import Link from 'next/link'
import { CalendarDays, ChevronRight, Clock } from 'lucide-react'
import type { Metadata } from 'next'
import { createClient } from '@/lib/db-client/server'
import { getPublishedArticleBySlug } from '@/lib/actions/help-articles'
import { NavActions } from '@/components/NavActions'

interface Props {
  params: Promise<{ slug: string }>
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const article = await getPublishedArticleBySlug(slug)
  if (!article) return { title: 'Artigo não encontrado — KLIEEN' }
  return {
    title: `${article.title} — Central de Ajuda — KLIEEN`,
    description: article.excerpt ?? undefined,
  }
}

// Very minimal markdown → HTML converter (no external deps)
function renderMarkdown(text: string): string {
  return text
    // Escape HTML entities first
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    // Headings
    .replace(/^### (.+)$/gm, '<h3>$1</h3>')
    .replace(/^## (.+)$/gm, '<h2>$1</h2>')
    .replace(/^# (.+)$/gm, '<h1>$1</h1>')
    // Bold & italic
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>')
    // Inline code
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    // Unordered lists (basic single-level)
    .replace(/^\- (.+)$/gm, '<li>$1</li>')
    .replace(/(<li>.*<\/li>\n?)+/g, (m) => `<ul>${m}</ul>`)
    // Ordered lists
    .replace(/^\d+\. (.+)$/gm, '<li>$1</li>')
    // Horizontal rule
    .replace(/^---+$/gm, '<hr>')
    // Paragraphs: blank line separates paragraphs
    .split(/\n{2,}/)
    .map((block) => {
      const trimmed = block.trim()
      if (/^<(h[1-3]|ul|ol|li|hr|blockquote)/.test(trimmed)) return trimmed
      return `<p>${trimmed.replace(/\n/g, '<br>')}</p>`
    })
    .join('\n')
}

export default async function ArticlePage({ params }: Props) {
  const { slug } = await params
  const article = await getPublishedArticleBySlug(slug)
  if (!article) notFound()

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  const navUser = user
    ? {
        email: user.email ?? '',
        name: user.user_metadata?.full_name ?? user.email?.split('@')[0] ?? 'Profissional',
      }
    : null

  const htmlContent = renderMarkdown(article.content)

  return (
    <div className="h-full overflow-y-auto bg-background text-foreground">
      {/* Header */}
      <header className="sticky top-0 z-50 border-b border-outline-variant/40 bg-background/95 backdrop-blur">
        <div className="mx-auto flex h-20 w-full max-w-7xl items-center justify-between px-6">
          <Link href="/" className="flex items-center gap-3 cursor-pointer">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-on-primary">
              <CalendarDays className="h-5 w-5" />
            </div>
            <span className="text-xl font-extrabold tracking-tight">KLIEEN</span>
          </Link>
          <NavActions user={navUser} />
        </div>
      </header>

      {/* Breadcrumb */}
      <div className="border-b border-outline-variant/30 bg-surface-container-low">
        <div className="mx-auto flex max-w-4xl items-center gap-1.5 px-6 py-3 text-sm text-on-surface-variant">
          <Link href="/ajuda" className="cursor-pointer hover:text-primary transition-colors">
            Central de Ajuda
          </Link>
          <ChevronRight className="h-3.5 w-3.5" />
          <span className="text-on-surface-variant/60">{article.category}</span>
          <ChevronRight className="h-3.5 w-3.5" />
          <span className="text-on-surface truncate max-w-xs">{article.title}</span>
        </div>
      </div>

      {/* Article */}
      <main className="mx-auto max-w-4xl px-6 py-12">
        <div className="mb-8">
          <span className="mb-3 inline-block rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
            {article.category}
          </span>
          <h1 className="text-3xl font-extrabold tracking-tight text-on-surface sm:text-4xl">
            {article.title}
          </h1>
          {article.excerpt && (
            <p className="mt-3 text-lg text-on-surface-variant">{article.excerpt}</p>
          )}
          <div className="mt-4 flex items-center gap-2 text-xs text-outline">
            <Clock className="h-3.5 w-3.5" />
            <span>
              Atualizado em{' '}
              {new Date(article.updated_at).toLocaleDateString('pt-BR', {
                day: '2-digit',
                month: 'long',
                year: 'numeric',
              })}
            </span>
          </div>
        </div>

        <article
          className="prose prose-on-surface max-w-none
            [&_h1]:text-2xl [&_h1]:font-bold [&_h1]:mt-8 [&_h1]:mb-4 [&_h1]:text-on-surface
            [&_h2]:text-xl [&_h2]:font-bold [&_h2]:mt-7 [&_h2]:mb-3 [&_h2]:text-on-surface
            [&_h3]:text-lg [&_h3]:font-semibold [&_h3]:mt-6 [&_h3]:mb-2 [&_h3]:text-on-surface
            [&_p]:mb-4 [&_p]:text-on-surface-variant [&_p]:leading-7
            [&_ul]:mb-4 [&_ul]:space-y-1 [&_ul]:pl-6 [&_ul]:list-disc [&_ul]:text-on-surface-variant
            [&_ol]:mb-4 [&_ol]:space-y-1 [&_ol]:pl-6 [&_ol]:list-decimal [&_ol]:text-on-surface-variant
            [&_li]:leading-7
            [&_strong]:font-semibold [&_strong]:text-on-surface
            [&_em]:italic
            [&_code]:rounded-md [&_code]:bg-surface-container-high [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:text-sm [&_code]:font-mono [&_code]:text-on-surface
            [&_hr]:my-8 [&_hr]:border-outline-variant/40"
          dangerouslySetInnerHTML={{ __html: htmlContent }}
        />

        {/* Back link */}
        <div className="mt-12 border-t border-outline-variant/40 pt-8">
          <Link
            href="/ajuda"
            className="cursor-pointer inline-flex items-center gap-2 text-sm text-primary hover:underline"
          >
            ← Voltar para a Central de Ajuda
          </Link>
        </div>
      </main>
    </div>
  )
}
