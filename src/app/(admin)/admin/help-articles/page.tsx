import { redirect } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/db-client/server'
import { getAdminUser } from '@/lib/admin-auth'
import { getAdminArticles } from '@/lib/actions/help-articles'
import { ArticleActionsClient } from './ArticleActionsClient'
import { BookOpen, ExternalLink, Plus } from 'lucide-react'

interface Props {
  searchParams: Promise<{ page?: string; q?: string }>
}

export const metadata = { title: 'Artigos de ajuda' }

function articlesPageHref(pageNum: number, q: string) {
  const sp = new URLSearchParams()
  if (pageNum > 1) sp.set('page', String(pageNum))
  if (q.trim()) sp.set('q', q.trim())
  const s = sp.toString()
  return s ? `/admin/help-articles?${s}` : '/admin/help-articles'
}

function updatedLabel(iso: string) {
  return new Date(iso).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

function publishBadge(published: boolean) {
  return (
    <span
      className={`inline-flex text-xs px-2 py-0.5 rounded-full font-medium ${
        published ? 'bg-primary/10 text-primary' : 'bg-outline/10 text-outline'
      }`}
    >
      {published ? 'Publicado' : 'Rascunho'}
    </span>
  )
}

export default async function AdminHelpArticlesPage({ searchParams }: Props) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const admin = await getAdminUser(user.id)
  if (!admin) redirect('/p/dashboard')

  const params = await searchParams
  const page = Math.max(1, Number(params.page ?? 1))
  const search = params.q ?? ''

  const { items, total } = await getAdminArticles(page, search)
  const totalPages = Math.ceil(total / 20)

  return (
    <div className="mx-auto min-w-0 max-w-5xl space-y-4 px-4 py-4 sm:space-y-6 sm:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <BookOpen className="h-6 w-6 shrink-0 text-primary" />
          <div className="min-w-0">
            <h1 className="truncate text-lg font-bold text-on-surface sm:text-xl">Artigos de ajuda</h1>
            <p className="text-xs text-outline">
              {total.toLocaleString('pt-BR')} artigo{total !== 1 ? 's' : ''}
            </p>
          </div>
        </div>
        <Link
          href="/admin/help-articles/new"
          className="inline-flex h-10 w-full shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary transition-opacity hover:opacity-90 sm:h-auto sm:w-auto sm:self-center"
        >
          <Plus className="h-4 w-4 shrink-0" />
          Novo artigo
        </Link>
      </div>

      <form
        method="GET"
        className="flex flex-col gap-2 rounded-3xl border border-outline-variant/25 bg-surface-container-low/80 p-3 dark:bg-surface-container/80 sm:flex-row sm:items-stretch sm:p-4"
      >
        <input type="hidden" name="page" value="1" />
        <input
          name="q"
          defaultValue={search}
          placeholder="Pesquisar por título ou categoria…"
          className="min-h-10 w-full min-w-0 flex-1 rounded-xl border border-outline-variant/40 bg-surface px-4 text-sm text-on-surface placeholder:text-outline focus:outline-none focus:ring-2 focus:ring-primary/40 dark:bg-surface-container-high"
        />
        <button
          type="submit"
          className="h-10 w-full shrink-0 cursor-pointer rounded-xl bg-primary px-4 text-sm font-medium text-on-primary transition-opacity hover:opacity-90 sm:w-auto"
        >
          Buscar
        </button>
      </form>

      {items.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-outline-variant/40 bg-surface-container-low py-12 text-center text-sm text-outline dark:bg-surface-container">
          {search ? 'Nenhum artigo encontrado.' : 'Nenhum artigo ainda. Crie o primeiro!'}
        </div>
      ) : (
        <>
          <ul className="space-y-3 md:hidden">
            {items.map((article) => (
              <li
                key={article.id}
                className="rounded-3xl border border-outline-variant/20 bg-surface-container-low p-4 shadow-sm dark:bg-surface-container"
              >
                <div className="flex flex-col gap-3">
                  <div className="min-w-0">
                    <p className="break-words font-medium leading-tight text-on-surface">{article.title}</p>
                    <p className="mt-1 font-mono text-[11px] text-outline break-all">/ajuda/{article.slug}</p>
                    {article.is_published ? (
                      <a
                        href={`/ajuda/${article.slug}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-2 inline-flex max-w-full cursor-pointer items-center gap-1 text-xs text-primary hover:underline"
                      >
                        <span className="truncate">Abrir página pública</span>
                        <ExternalLink className="h-3 w-3 shrink-0" />
                      </a>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 border-t border-outline-variant/15 pt-3">
                    <span className="rounded-lg bg-surface-container-high px-2 py-1 text-xs font-medium text-on-surface-variant dark:bg-surface-container-high/60">
                      {article.category}
                    </span>
                    {publishBadge(article.is_published)}
                  </div>

                  <div className="border-t border-outline-variant/15 pt-3 text-xs text-on-surface-variant">
                    Atualizado em <span className="font-medium text-on-surface">{updatedLabel(article.updated_at)}</span>
                  </div>

                  <div className="border-t border-outline-variant/15 pt-3">
                    <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-outline">Ações</p>
                    <ArticleActionsClient article={article} variant="comfortable" />
                  </div>
                </div>
              </li>
            ))}
          </ul>

          <div className="hidden overflow-hidden rounded-3xl border border-outline-variant/20 bg-surface-container-low dark:bg-surface-container md:block">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-outline-variant/30">
                    <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-widest text-outline">
                      Título
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-widest text-outline">
                      Categoria
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-widest text-outline">
                      Status
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-widest text-outline">
                      Atualizado
                    </th>
                    <th className="px-4 py-3 text-right text-xs font-bold uppercase tracking-widest text-outline">
                      Ações
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((article) => (
                    <tr
                      key={article.id}
                      className="border-b border-outline-variant/15 transition-colors hover:bg-surface-container-highest/30"
                    >
                      <td className="px-4 py-3">
                        <p className="font-medium leading-tight text-on-surface">{article.title}</p>
                        <span className="mt-0.5 font-mono text-xs text-outline">/ajuda/{article.slug}</span>
                      </td>
                      <td className="px-4 py-3 text-sm text-on-surface-variant">{article.category}</td>
                      <td className="px-4 py-3">{publishBadge(article.is_published)}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-on-surface-variant">
                        {updatedLabel(article.updated_at)}
                      </td>
                      <td className="px-4 py-3">
                        <ArticleActionsClient article={article} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {totalPages > 1 && (
        <nav
          className="flex flex-col gap-3 rounded-3xl border border-outline-variant/20 bg-surface-container-low px-4 py-3 dark:bg-surface-container sm:flex-row sm:items-center sm:justify-between"
          aria-label="Paginação"
        >
          <p className="text-center text-xs text-outline sm:text-left">
            Página {page} de {totalPages}
          </p>
          <div className="flex gap-2 sm:justify-end">
            {page > 1 && (
              <a
                href={articlesPageHref(page - 1, search)}
                className="inline-flex flex-1 cursor-pointer items-center justify-center rounded-2xl bg-surface-container px-3 py-2.5 text-center text-xs font-semibold text-on-surface-variant transition-colors hover:bg-surface-container-highest/50 sm:flex-initial"
              >
                Anterior
              </a>
            )}
            {page < totalPages && (
              <a
                href={articlesPageHref(page + 1, search)}
                className="inline-flex flex-1 cursor-pointer items-center justify-center rounded-2xl bg-primary/10 px-3 py-2.5 text-center text-xs font-semibold text-primary transition-colors hover:bg-primary/20 sm:flex-initial"
              >
                Próxima
              </a>
            )}
          </div>
        </nav>
      )}
    </div>
  )
}
