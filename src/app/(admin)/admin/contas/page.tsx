import { getAdminUsers, getAdminUserFilterCounts } from '@/lib/actions/admin'
import {
  countBusinessesByPlanSlug,
  getAdminUsersBusinessPlanSummaries,
  getSubscriptionPlansForAdmin,
} from '@/lib/actions/admin-plans'
import { isWithinNewWindow, relativeTimeLabel } from '@/lib/admin-growth'
import { AdminFilterChips } from '@/app/(admin)/components/AdminFilterChips'
import { createClient } from '@/lib/db-client/server'
import { getAdminUser, isFullAccess } from '@/lib/admin-auth'
import { AdminSetPasswordForm } from '@/app/(admin)/admin/users/AdminSetPasswordForm'
import { AdminBusinessPlanCell } from '@/app/(admin)/admin/users/AdminBusinessPlanCell'
import { AdminBusinessStatusForm } from '@/app/(admin)/admin/businesses/AdminBusinessStatusForm'
import { AdminBusinessVerificationSection } from '@/app/(admin)/admin/businesses/AdminBusinessVerificationSection'
import { AdminAccountCard } from '@/app/(admin)/admin/contas/AdminAccountCard'
import { AdminAccountBusinessBlock } from '@/app/(admin)/admin/contas/AdminAccountBusinessBlock'
import { PLAN_CATALOG } from '@/lib/plans/catalog'
import type { AdminSinceFilter } from '@/lib/admin-growth'
import { Building2, ChevronLeft, ChevronRight, Search, Users } from 'lucide-react'
import Link from 'next/link'

export const metadata = { title: 'Contas' }

interface Props {
  searchParams: Promise<{
    page?: string
    q?: string
    since?: string
    never_signed_in?: string
    email_verified?: string
    account_type?: string
    plan?: string
  }>
}

function contasListPath(opts: {
  since: string
  q: string
  neverSignedIn: boolean
  emailVerified: string
  accountType: string
  plan: string
  page?: number
}) {
  const sp = new URLSearchParams()
  if (opts.since !== 'all') sp.set('since', opts.since)
  if (opts.q.trim()) sp.set('q', opts.q.trim())
  if (opts.neverSignedIn) sp.set('never_signed_in', '1')
  if (opts.emailVerified !== 'all') sp.set('email_verified', opts.emailVerified)
  if (opts.accountType !== 'all') sp.set('account_type', opts.accountType)
  if (opts.plan !== 'all') sp.set('plan', opts.plan)
  if (opts.page && opts.page > 1) sp.set('page', String(opts.page))
  const qs = sp.toString()
  return qs ? `/admin/contas?${qs}` : '/admin/contas'
}

function createdLabel(createdAt: string) {
  if (isWithinNewWindow(createdAt)) return relativeTimeLabel(createdAt)
  return new Date(createdAt).toLocaleDateString('pt-BR', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
}

function lastSignInLabel(last: string | null) {
  if (!last) return null
  return new Date(last).toLocaleDateString('pt-BR', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

export default async function AdminContasPage({ searchParams }: Props) {
  const params = await searchParams
  const page = Math.max(1, Number(params.page ?? 1))
  const search = params.q ?? ''
  const since = (params.since as AdminSinceFilter) || 'all'
  const neverSignedIn = params.never_signed_in === '1'
  const emailVerified = params.email_verified || 'all'
  const accountType = params.account_type || 'all'
  const plan = params.plan || 'all'

  const pathOpts = { since, q: search, neverSignedIn, emailVerified, accountType, plan }

  const supabase = await createClient()
  const {
    data: { user: sessionUser },
  } = await supabase.auth.getUser()
  const currentAdmin = sessionUser ? await getAdminUser(sessionUser.id) : null
  const canManagePlans = currentAdmin ? isFullAccess(currentAdmin) : false
  const canSetUserPassword = canManagePlans

  const [{ users, total }, counts, planCounts, assignablePlans] = await Promise.all([
    getAdminUsers(page, {
      search,
      since,
      neverSignedIn,
      emailVerified: emailVerified as 'true' | 'false' | 'all',
      accountType: accountType as 'business' | 'personal' | 'all',
      plan,
    }),
    getAdminUserFilterCounts(),
    countBusinessesByPlanSlug(),
    canManagePlans ? getSubscriptionPlansForAdmin() : Promise.resolve([]),
  ])

  const businessPlanSummaries = await getAdminUsersBusinessPlanSummaries(users.map((u) => u.id))

  const totalPages = Math.ceil(total / 20)
  const showingFrom = total === 0 ? 0 : (page - 1) * 20 + 1
  const showingTo = Math.min(page * 20, total)

  const sinceChips = [
    { value: 'all', label: 'Todos', count: counts.all, href: contasListPath({ ...pathOpts, since: 'all' }) },
    { value: '7d', label: '7 dias', count: counts['7d'], href: contasListPath({ ...pathOpts, since: '7d' }) },
    { value: '30d', label: '30 dias', count: counts['30d'], href: contasListPath({ ...pathOpts, since: '30d' }) },
  ]

  const extraChips = [
    {
      value: 'never_signed_in',
      label: 'Nunca logou',
      count: counts.never_signed_in,
      href: contasListPath({ ...pathOpts, neverSignedIn: !neverSignedIn, since: '7d' }),
    },
    {
      value: 'unverified',
      label: 'E-mail pendente',
      count: counts.unverified,
      href: contasListPath({
        ...pathOpts,
        emailVerified: emailVerified === 'false' ? 'all' : 'false',
        since: '7d',
      }),
    },
    {
      value: 'business',
      label: 'Conta empresa',
      count: counts.business,
      href: contasListPath({ ...pathOpts, accountType: accountType === 'business' ? 'all' : 'business' }),
    },
  ]

  const planChips = Object.values(PLAN_CATALOG).map((p) => ({
    value: p.slug,
    label: p.name,
    count: planCounts[p.slug] ?? 0,
    href: contasListPath({ ...pathOpts, plan: plan === p.slug ? 'all' : p.slug }),
  }))

  const activeExtra =
    neverSignedIn
      ? 'never_signed_in'
      : emailVerified === 'false'
        ? 'unverified'
        : accountType === 'business'
          ? 'business'
          : plan !== 'all'
            ? plan
            : ''

  return (
    <div className="mx-auto max-w-6xl pb-8">
      <div className="sticky top-0 z-20 border-b border-outline-variant/15 bg-surface/95 px-4 py-4 backdrop-blur-md sm:px-6">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-secondary/10">
            <Users className="h-5 w-5 text-secondary" aria-hidden />
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="text-lg font-bold text-on-surface sm:text-xl">Contas</h1>
            <p className="text-xs text-outline">
              {total === 0
                ? 'Nenhum resultado'
                : `${showingFrom}–${showingTo} de ${total.toLocaleString()} conta${total !== 1 ? 's' : ''}`}
              {' · '}
              negócio e plano no mesmo lugar
            </p>
          </div>
        </div>

        <div className="mt-4 space-y-3">
          <div className="grid min-w-0 gap-3 sm:grid-cols-2">
            <AdminFilterChips title="Período" chips={sinceChips} activeValue={since} />
            <AdminFilterChips title="Destaques" chips={extraChips} activeValue={activeExtra} />
          </div>
          <AdminFilterChips title="Plano (por negócio)" chips={planChips} activeValue={plan} />

          <form method="GET" className="relative">
            {since !== 'all' ? <input type="hidden" name="since" value={since} /> : null}
            {neverSignedIn ? <input type="hidden" name="never_signed_in" value="1" /> : null}
            {emailVerified !== 'all' ? (
              <input type="hidden" name="email_verified" value={emailVerified} />
            ) : null}
            {accountType !== 'all' ? <input type="hidden" name="account_type" value={accountType} /> : null}
            {plan !== 'all' ? <input type="hidden" name="plan" value={plan} /> : null}
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-outline"
              aria-hidden
            />
            <input
              name="q"
              defaultValue={search}
              placeholder="Buscar por e-mail, nome, negócio ou slug…"
              className="min-h-11 w-full rounded-2xl border border-outline-variant/40 bg-surface-container-low py-2.5 pl-10 pr-24 text-sm text-on-surface placeholder:text-outline focus:outline-none focus:ring-2 focus:ring-primary/40"
            />
            <button
              type="submit"
              className="absolute right-1.5 top-1/2 inline-flex min-h-9 -translate-y-1/2 cursor-pointer items-center rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary transition hover:opacity-90"
            >
              Buscar
            </button>
          </form>
        </div>
      </div>

      <div className="space-y-4 px-4 pt-4 sm:space-y-5 sm:px-6 sm:pt-6">
        {users.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-outline-variant/30 bg-surface-container-low py-16 text-center dark:bg-surface-container">
            <Users className="mx-auto h-8 w-8 text-outline/50" aria-hidden />
            <p className="mt-3 text-sm font-medium text-on-surface">Nenhuma conta encontrada</p>
            <p className="mt-1 text-xs text-outline">Tente outro termo ou remova os filtros.</p>
            {(search || since !== 'all' || neverSignedIn || emailVerified !== 'all' || accountType !== 'all' || plan !== 'all') && (
              <Link
                href="/admin/contas"
                className="mt-4 inline-flex cursor-pointer items-center rounded-xl bg-primary/10 px-4 py-2 text-xs font-semibold text-primary hover:bg-primary/15"
              >
                Limpar filtros
              </Link>
            )}
          </div>
        ) : (
          <ul className="space-y-5">
            {users.map((u) => {
              const businesses = businessPlanSummaries[u.id] ?? []
              const ownerLabel = u.full_name || u.email || 'Sem nome'
              return (
                <li key={u.id}>
                  <AdminAccountCard
                    fullName={u.full_name}
                    email={u.email}
                    emailConfirmed={u.email_confirmed}
                    createdLabel={createdLabel(u.created_at)}
                    lastSignInLabel={lastSignInLabel(u.last_sign_in_at)}
                    isNew={isWithinNewWindow(u.created_at)}
                    isBusinessAccount={u.is_business_account}
                    passwordControl={
                      canSetUserPassword ? (
                        <AdminSetPasswordForm userId={u.id} userLabel={ownerLabel} />
                      ) : null
                    }
                  >
                    {businesses.length === 0 ? (
                      <div className="rounded-2xl border border-dashed border-outline-variant/30 bg-surface-container-high/30 px-4 py-8 text-center">
                        <Building2 className="mx-auto h-6 w-6 text-outline/50" aria-hidden />
                        <p className="mt-2 text-sm font-medium text-on-surface">Sem negócio</p>
                        <p className="mt-1 text-xs text-outline">
                          Esta conta ainda não criou um negócio na plataforma.
                        </p>
                      </div>
                    ) : (
                      businesses.map((biz) => (
                        <AdminAccountBusinessBlock
                          key={biz.businessId}
                          name={biz.businessName}
                          businessSlug={biz.businessSlug}
                          email={biz.email}
                          phone={biz.phone}
                          city={biz.city}
                          state={biz.state}
                          createdLabel={createdLabel(biz.createdAt)}
                          accountStatus={biz.accountStatus}
                          ownerName={ownerLabel}
                          planControl={
                            <AdminBusinessPlanCell
                              businessId={biz.businessId}
                              businessName={biz.businessName}
                              currentSlug={biz.slug}
                              planName={biz.planName}
                              currentExpiresAt={biz.expiresAt}
                              plans={assignablePlans}
                              canManage={canManagePlans}
                              showBusinessName={false}
                            />
                          }
                        >
                          <div className="space-y-3">
                            <AdminBusinessStatusForm
                              key={`${biz.businessId}:${biz.accountStatus ?? 'active'}:${biz.suspensionReason ?? 'none'}`}
                              businessId={biz.businessId}
                              accountStatus={biz.accountStatus}
                              verificationNote={biz.verificationNote}
                              suspensionReason={biz.suspensionReason}
                            />
                            <AdminBusinessVerificationSection
                              businessId={biz.businessId}
                              accountStatus={biz.accountStatus}
                            />
                          </div>
                        </AdminAccountBusinessBlock>
                      ))
                    )}
                  </AdminAccountCard>
                </li>
              )
            })}
          </ul>
        )}

        {totalPages > 1 && (
          <nav
            className="flex flex-col gap-3 rounded-2xl border border-outline-variant/20 bg-surface-container-low px-4 py-3 dark:bg-surface-container sm:flex-row sm:items-center sm:justify-between"
            aria-label="Paginação"
          >
            <p className="text-center text-xs text-outline sm:text-left">
              Página {page} de {totalPages}
            </p>
            <div className="flex gap-2">
              {page > 1 ? (
                <a
                  href={contasListPath({ ...pathOpts, page: page - 1 })}
                  className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1 rounded-xl border border-outline-variant/30 bg-surface-container px-4 py-2.5 text-sm font-medium text-on-surface-variant transition hover:bg-surface-container-highest/50 sm:flex-initial"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden />
                  Anterior
                </a>
              ) : null}
              {page < totalPages ? (
                <a
                  href={contasListPath({ ...pathOpts, page: page + 1 })}
                  className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-on-primary transition hover:opacity-90 sm:flex-initial"
                >
                  Próxima
                  <ChevronRight className="h-4 w-4" aria-hidden />
                </a>
              ) : null}
            </div>
          </nav>
        )}
      </div>
    </div>
  )
}
