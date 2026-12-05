import { redirect } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/db-client/server'
import { getAdminUser } from '@/lib/admin-auth'
import { getAdminBetaAccessCodes } from '@/lib/actions/admin-beta-codes'
import { PLAN_CATALOG } from '@/lib/plans/catalog'
import { BetaCodeActionsClient } from './BetaCodeActionsClient'
import { MarketingSubNav } from '../MarketingSubNav'
import { KeyRound, Plus } from 'lucide-react'

interface Props {
  searchParams: Promise<{ page?: string; q?: string }>
}

export const metadata = { title: 'Códigos beta — Marketing' }

function betaCodesPageHref(pageNum: number, q: string) {
  const sp = new URLSearchParams()
  if (pageNum > 1) sp.set('page', String(pageNum))
  if (q.trim()) sp.set('q', q.trim())
  const s = sp.toString()
  return s ? `/admin/marketing/beta-codes?${s}` : '/admin/marketing/beta-codes'
}

function formatDate(iso: string | null) {
  if (!iso) return '—'
  return new Date(iso).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

const STATUS_LABEL: Record<string, { label: string; cls: string }> = {
  available: { label: 'Disponível', cls: 'bg-tertiary/15 text-tertiary' },
  used: { label: 'Usado', cls: 'bg-outline/15 text-outline' },
  expired: { label: 'Expirado', cls: 'bg-warning-container/40 text-warning' },
  inactive: { label: 'Inativo', cls: 'bg-error-container/30 text-error' },
}

export default async function AdminBetaCodesPage({ searchParams }: Props) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const admin = await getAdminUser(user.id)
  if (!admin || admin.role !== 'full_access') redirect('/admin/dashboard')

  const params = await searchParams
  const page = Math.max(1, Number(params.page ?? 1))
  const search = params.q ?? ''

  const { items, total } = await getAdminBetaAccessCodes(page, search)
  const totalPages = Math.ceil(total / 20)

  return (
    <div className="mx-auto min-w-0 max-w-5xl space-y-4">
      <MarketingSubNav />
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <KeyRound className="h-6 w-6 shrink-0 text-primary" />
          <div className="min-w-0">
            <h2 className="truncate text-lg font-bold text-on-surface sm:text-xl">Códigos beta</h2>
            <p className="text-xs text-outline">
              {total.toLocaleString('pt-BR')} código{total !== 1 ? 's' : ''} · uso único
            </p>
          </div>
        </div>
        <Link
          href="/admin/marketing/beta-codes/new"
          className="inline-flex h-10 w-full shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary transition-opacity hover:opacity-90 sm:h-auto sm:w-auto"
        >
          <Plus className="h-4 w-4 shrink-0" />
          Novo código
        </Link>
      </div>

      <form method="get" className="flex gap-2">
        <input
          type="search"
          name="q"
          defaultValue={search}
          placeholder="Buscar por código ou observação…"
          className="h-10 min-w-0 flex-1 rounded-xl border border-outline-variant/40 bg-surface-container-low px-4 text-sm text-on-surface placeholder:text-outline focus:outline-none focus:ring-2 focus:ring-primary/40"
        />
        <button
          type="submit"
          className="h-10 shrink-0 cursor-pointer rounded-xl border border-outline-variant/40 px-4 text-sm font-semibold text-on-surface hover:bg-surface-container-low"
        >
          Buscar
        </button>
      </form>

      <div className="overflow-hidden rounded-2xl border border-outline-variant/30 bg-surface-container-lowest">
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full min-w-[800px] text-left text-sm">
            <thead>
              <tr className="border-b border-outline-variant/30 bg-surface-container-low/80 text-xs uppercase tracking-wide text-outline">
                <th className="px-4 py-3 font-semibold">Código</th>
                <th className="px-4 py-3 font-semibold">Plano</th>
                <th className="px-4 py-3 font-semibold">Validades</th>
                <th className="px-4 py-3 font-semibold">Observação</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold">Usado por</th>
                <th className="px-4 py-3 text-right font-semibold">Ações</th>
              </tr>
            </thead>
            <tbody>
              {items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-outline">
                    Nenhum código encontrado.
                  </td>
                </tr>
              ) : (
                items.map((item) => {
                  const st = STATUS_LABEL[item.status] ?? STATUS_LABEL.inactive
                  return (
                    <tr key={item.id} className="border-b border-outline-variant/20 last:border-0">
                      <td className="px-4 py-3 font-mono font-semibold text-on-surface">{item.code}</td>
                      <td className="px-4 py-3 text-on-surface">
                        {PLAN_CATALOG[item.plan_slug]?.name ?? item.plan_slug}
                      </td>
                      <td className="px-4 py-3 text-xs text-outline">
                        <div>Plano: {formatDate(item.plan_expires_at)}</div>
                        <div>Código: {formatDate(item.code_expires_at)}</div>
                      </td>
                      <td className="max-w-[160px] truncate px-4 py-3 text-xs text-outline" title={item.admin_notes ?? ''}>
                        {item.admin_notes ?? '—'}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${st.cls}`}>
                          {st.label}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-on-surface">
                        {item.redeemedUserName || item.redeemedUserEmail ? (
                          <div>
                            <div className="font-medium">{item.redeemedUserName ?? '—'}</div>
                            <div className="text-outline">{item.redeemedUserEmail ?? ''}</div>
                            {item.redeemedBusinessName && (
                              <div className="mt-0.5 text-outline">{item.redeemedBusinessName}</div>
                            )}
                          </div>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <BetaCodeActionsClient codeId={item.id} status={item.status} />
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="divide-y divide-outline-variant/20 md:hidden">
          {items.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-outline">Nenhum código encontrado.</p>
          ) : (
            items.map((item) => {
              const st = STATUS_LABEL[item.status] ?? STATUS_LABEL.inactive
              return (
                <div key={item.id} className="space-y-2 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-mono text-base font-bold text-on-surface">{item.code}</span>
                    <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${st.cls}`}>
                      {st.label}
                    </span>
                  </div>
                  <p className="text-sm text-on-surface">
                    Plano: {PLAN_CATALOG[item.plan_slug]?.name ?? item.plan_slug}
                  </p>
                  {item.admin_notes && <p className="text-xs text-outline">{item.admin_notes}</p>}
                  {(item.redeemedUserEmail || item.redeemedUserName) && (
                    <p className="text-xs text-outline">
                      Usado por {item.redeemedUserName ?? item.redeemedUserEmail}
                      {item.redeemedBusinessName ? ` · ${item.redeemedBusinessName}` : ''}
                    </p>
                  )}
                  <BetaCodeActionsClient codeId={item.id} status={item.status} />
                </div>
              )
            })
          )}
        </div>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between gap-3 text-sm">
          {page > 1 ? (
            <Link href={betaCodesPageHref(page - 1, search)} className="cursor-pointer text-primary hover:underline">
              ← Anterior
            </Link>
          ) : (
            <span />
          )}
          <span className="text-outline">
            Página {page} de {totalPages}
          </span>
          {page < totalPages ? (
            <Link href={betaCodesPageHref(page + 1, search)} className="cursor-pointer text-primary hover:underline">
              Próxima →
            </Link>
          ) : (
            <span />
          )}
        </div>
      )}
    </div>
  )
}
