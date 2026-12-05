import { redirect } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/db-client/server'
import { getAdminUser } from '@/lib/admin-auth'
import { getAdminReleases } from '@/lib/actions/product-changelog'
import { ChangelogActionsClient } from './ChangelogActionsClient'
import { Sparkles, Plus } from 'lucide-react'

interface Props {
  searchParams: Promise<{ page?: string; q?: string }>
}

export const metadata = { title: 'Changelog — Admin' }

function changelogPageHref(pageNum: number, q: string) {
  const sp = new URLSearchParams()
  if (pageNum > 1) sp.set('page', String(pageNum))
  if (q.trim()) sp.set('q', q.trim())
  const s = sp.toString()
  return s ? `/admin/changelog?${s}` : '/admin/changelog'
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
      className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
        published ? 'bg-primary/10 text-primary' : 'bg-outline/10 text-outline'
      }`}
    >
      {published ? 'Publicado' : 'Rascunho'}
    </span>
  )
}

export default async function AdminChangelogPage({ searchParams }: Props) {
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

  const { items, total } = await getAdminReleases(page, search)
  const totalPages = Math.ceil(total / 20)

  return (
    <div className="mx-auto min-w-0 max-w-5xl space-y-4 px-4 py-4 sm:space-y-6 sm:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <Sparkles className="h-6 w-6 shrink-0 text-primary" />
          <div className="min-w-0">
            <h1 className="truncate text-lg font-bold text-on-surface sm:text-xl">Changelog</h1>
            <p className="text-xs text-outline">
              {total.toLocaleString('pt-BR')} release{total !== 1 ? 's' : ''} · publicação manual
            </p>
          </div>
        </div>
        <Link
          href="/admin/changelog/new"
          className="inline-flex h-10 w-full shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary transition-opacity hover:opacity-90 sm:h-auto sm:w-auto sm:self-center"
        >
          <Plus className="h-4 w-4 shrink-0" />
          Nova release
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
          placeholder="Pesquisar por título, versão ou tagline…"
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
          {search ? 'Nenhuma release encontrada.' : 'Nenhuma release ainda. Crie a primeira!'}
        </div>
      ) : (
        <>
          <ul className="space-y-3 md:hidden">
            {items.map((release) => (
              <li
                key={release.id}
                className="rounded-3xl border border-outline-variant/20 bg-surface-container-low p-4 shadow-sm dark:bg-surface-container"
              >
                <div className="flex flex-col gap-3">
                  <div className="min-w-0">
                    <p className="break-words font-medium leading-tight text-on-surface">{release.title}</p>
                    {release.version_label ? (
                      <p className="mt-1 font-mono text-[11px] text-outline">{release.version_label}</p>
                    ) : null}
                    {release.tagline ? (
                      <p className="mt-1 text-xs text-on-surface-variant">{release.tagline}</p>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 border-t border-outline-variant/15 pt-3">
                    {publishBadge(release.is_published)}
                    <span className="text-xs text-on-surface-variant">
                      {release.items.length} item{release.items.length !== 1 ? 's' : ''}
                    </span>
                  </div>
                  <div className="border-t border-outline-variant/15 pt-3 text-xs text-on-surface-variant">
                    Atualizado em{' '}
                    <span className="font-medium text-on-surface">{updatedLabel(release.updated_at)}</span>
                  </div>
                  <div className="border-t border-outline-variant/15 pt-3">
                    <ChangelogActionsClient release={release} variant="comfortable" />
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
                      Release
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-widest text-outline">
                      Status
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-widest text-outline">
                      Itens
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
                  {items.map((release) => (
                    <tr
                      key={release.id}
                      className="border-b border-outline-variant/15 transition-colors hover:bg-surface-container-highest/30"
                    >
                      <td className="px-4 py-3">
                        <p className="font-medium leading-tight text-on-surface">{release.title}</p>
                        {release.version_label ? (
                          <span className="mt-0.5 font-mono text-xs text-outline">{release.version_label}</span>
                        ) : null}
                      </td>
                      <td className="px-4 py-3">{publishBadge(release.is_published)}</td>
                      <td className="px-4 py-3 text-sm text-on-surface-variant">{release.items.length}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-on-surface-variant">
                        {updatedLabel(release.updated_at)}
                      </td>
                      <td className="px-4 py-3">
                        <ChangelogActionsClient release={release} />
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
                href={changelogPageHref(page - 1, search)}
                className="inline-flex flex-1 cursor-pointer items-center justify-center rounded-2xl bg-surface-container px-3 py-2.5 text-center text-xs font-semibold text-on-surface-variant transition-colors hover:bg-surface-container-highest/50 sm:flex-initial"
              >
                Anterior
              </a>
            )}
            {page < totalPages && (
              <a
                href={changelogPageHref(page + 1, search)}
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
