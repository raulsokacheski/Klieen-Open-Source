import { redirect } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/db-client/server'
import { getAdminUser } from '@/lib/admin-auth'
import { getAdminPromoCoupons } from '@/lib/actions/admin-promo-coupons'
import { formatCouponBenefitLabel } from '@/lib/billing/promo-coupons'
import { CouponActionsClient } from './CouponActionsClient'
import { Ticket, Plus } from 'lucide-react'

interface Props {
  searchParams: Promise<{ page?: string; q?: string }>
}

export const metadata = { title: 'Cupons — Marketing' }

function couponsPageHref(pageNum: number, q: string) {
  const sp = new URLSearchParams()
  if (pageNum > 1) sp.set('page', String(pageNum))
  if (q.trim()) sp.set('q', q.trim())
  const s = sp.toString()
  return s ? `/admin/marketing/coupons?${s}` : '/admin/marketing/coupons'
}

function formatValidity(starts: string | null, ends: string | null) {
  const fmt = (iso: string) =>
    new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' })
  if (!starts && !ends) return 'Sem limite'
  if (starts && ends) return `${fmt(starts)} – ${fmt(ends)}`
  if (starts) return `A partir de ${fmt(starts)}`
  return `Até ${fmt(ends!)}`
}

export default async function AdminMarketingCouponsPage({ searchParams }: Props) {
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

  const { items, total } = await getAdminPromoCoupons(page, search)
  const totalPages = Math.ceil(total / 20)

  return (
    <div className="mx-auto min-w-0 max-w-5xl space-y-4">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <Ticket className="h-6 w-6 shrink-0 text-primary" />
          <div className="min-w-0">
            <h2 className="truncate text-lg font-bold text-on-surface sm:text-xl">Cupons de desconto</h2>
            <p className="text-xs text-outline">
              {total.toLocaleString('pt-BR')} cupom{total !== 1 ? 's' : ''}
            </p>
          </div>
        </div>
        <Link
          href="/admin/marketing/coupons/new"
          className="inline-flex h-10 w-full shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary transition-opacity hover:opacity-90 sm:h-auto sm:w-auto"
        >
          <Plus className="h-4 w-4 shrink-0" />
          Novo cupom
        </Link>
      </div>

      <form method="get" className="flex gap-2">
        <input
          type="search"
          name="q"
          defaultValue={search}
          placeholder="Buscar por código ou nome…"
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
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead>
              <tr className="border-b border-outline-variant/30 bg-surface-container-low/80 text-xs uppercase tracking-wide text-outline">
                <th className="px-4 py-3 font-semibold">Código</th>
                <th className="px-4 py-3 font-semibold">Benefício</th>
                <th className="px-4 py-3 font-semibold">Planos</th>
                <th className="px-4 py-3 font-semibold">Usos</th>
                <th className="px-4 py-3 font-semibold">Validade</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 text-right font-semibold">Ações</th>
              </tr>
            </thead>
            <tbody>
              {items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-outline">
                    Nenhum cupom encontrado.
                  </td>
                </tr>
              ) : (
                items.map((coupon) => (
                  <tr key={coupon.id} className="border-b border-outline-variant/20 last:border-0">
                    <td className="px-4 py-3">
                      <p className="font-mono font-bold text-on-surface">{coupon.code}</p>
                      <p className="text-xs text-outline">{coupon.name}</p>
                    </td>
                    <td className="px-4 py-3 text-on-surface">{formatCouponBenefitLabel(coupon)}</td>
                    <td className="px-4 py-3 text-on-surface-variant">
                      {coupon.applicable_plan_slugs?.length
                        ? coupon.applicable_plan_slugs.join(', ')
                        : 'Todos'}
                    </td>
                    <td className="px-4 py-3 text-on-surface-variant">
                      {coupon.redemption_count}
                      {coupon.max_redemptions != null ? ` / ${coupon.max_redemptions}` : ''}
                    </td>
                    <td className="px-4 py-3 text-xs text-on-surface-variant">
                      {formatValidity(coupon.starts_at, coupon.ends_at)}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
                          coupon.is_active
                            ? 'bg-primary/10 text-primary'
                            : 'bg-outline/10 text-outline'
                        }`}
                      >
                        {coupon.is_active ? 'Ativo' : 'Inativo'}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <CouponActionsClient coupon={coupon} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="divide-y divide-outline-variant/20 md:hidden">
          {items.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-outline">Nenhum cupom encontrado.</p>
          ) : (
            items.map((coupon) => (
              <div key={coupon.id} className="space-y-3 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-mono font-bold text-on-surface">{coupon.code}</p>
                    <p className="text-sm text-on-surface-variant">{coupon.name}</p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${
                      coupon.is_active ? 'bg-primary/10 text-primary' : 'bg-outline/10 text-outline'
                    }`}
                  >
                    {coupon.is_active ? 'Ativo' : 'Inativo'}
                  </span>
                </div>
                <p className="text-sm text-on-surface">{formatCouponBenefitLabel(coupon)}</p>
                <p className="text-xs text-outline">
                  Usos: {coupon.redemption_count}
                  {coupon.max_redemptions != null ? ` / ${coupon.max_redemptions}` : ''} ·{' '}
                  {formatValidity(coupon.starts_at, coupon.ends_at)}
                </p>
                <CouponActionsClient coupon={coupon} />
              </div>
            ))
          )}
        </div>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2 pt-2">
          {page > 1 && (
            <Link
              href={couponsPageHref(page - 1, search)}
              className="cursor-pointer rounded-lg border border-outline-variant/40 px-3 py-1.5 text-sm text-on-surface hover:bg-surface-container-low"
            >
              Anterior
            </Link>
          )}
          <span className="text-sm text-outline">
            Página {page} de {totalPages}
          </span>
          {page < totalPages && (
            <Link
              href={couponsPageHref(page + 1, search)}
              className="cursor-pointer rounded-lg border border-outline-variant/40 px-3 py-1.5 text-sm text-on-surface hover:bg-surface-container-low"
            >
              Próxima
            </Link>
          )}
        </div>
      )}
    </div>
  )
}
