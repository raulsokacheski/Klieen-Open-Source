'use server'

import type { SupabaseClient } from '@supabase/supabase-js'

import { createAdminClient } from '@/lib/db-client/admin'
import { createClient } from '@/lib/db-client/server'
import type { BillingPaymentMethod } from '@/lib/consultation-billing'
import { parseBillingPaymentSplits } from '@/lib/consultation-billing'
import type { BookingRequest } from '@/lib/actions/booking-request'
import { effectiveServiceDateBr } from '@/lib/billing/effective-service-date-br'
import {
  applyBookingRequestsListScope,
  type BookingRequestsListScopeOpts,
} from '@/lib/dashboard/operational-booking-scope'

export type BillingMonthSummary = {
  monthYm: string
  doneCount: number
  /** Concluídas sem decisão de cobrança registrada (legado ou pendente). */
  billingPendingCount: number
  notChargedCount: number
  chargedCount: number
  totalChargedCents: number
  averageTicketCents: number
  byMethod: Partial<Record<BillingPaymentMethod, { count: number; cents: number }>>
  /** Comparativo mês anterior (mesmas métricas resumidas). */
  prevDoneCount: number
  prevTotalChargedCents: number
}

function emptyMonthSummary(ym: string): BillingMonthSummary {
  return {
    monthYm: ym,
    doneCount: 0,
    billingPendingCount: 0,
    notChargedCount: 0,
    chargedCount: 0,
    totalChargedCents: 0,
    averageTicketCents: 0,
    byMethod: {},
    prevDoneCount: 0,
    prevTotalChargedCents: 0,
  }
}

function isPaymentMethod(s: string | null): s is BillingPaymentMethod {
  return (
    s === 'credit_card' ||
    s === 'debit_card' ||
    s === 'pix' ||
    s === 'cash' ||
    s === 'cheque' ||
    s === 'bank_transfer'
  )
}

function prevMonthYm(ym: string): string {
  const y = parseInt(ym.slice(0, 4), 10)
  const m = parseInt(ym.slice(5, 7), 10)
  const d = new Date(y, m - 2, 1)
  const py = d.getFullYear()
  const pm = d.getMonth() + 1
  return `${py}-${String(pm).padStart(2, '0')}`
}

function aggregatePaymentMethods(
  row: {
    billing_amount_cents: number | null
    billing_payment_method: string | null
    billing_card_installments?: number | null
    billing_payment_splits?: unknown
    billing_was_charged?: boolean | null
  },
  byMethod: BillingMonthSummary['byMethod'],
): void {
  const splits = parseBillingPaymentSplits({
    billing_was_charged: row.billing_was_charged ?? true,
    billing_amount_cents: row.billing_amount_cents,
    billing_payment_method: row.billing_payment_method,
    billing_card_installments: row.billing_card_installments ?? null,
    billing_payment_splits: row.billing_payment_splits ?? null,
    billing_notes: null,
    billing_updated_at: null,
  })

  if (splits.length > 0) {
    for (const split of splits) {
      const prev = byMethod[split.method] ?? { count: 0, cents: 0 }
      byMethod[split.method] = { count: prev.count + 1, cents: prev.cents + split.amountCents }
    }
    return
  }

  const meth = row.billing_payment_method
  const cents = row.billing_amount_cents ?? 0
  if (meth && isPaymentMethod(meth)) {
    const prev = byMethod[meth] ?? { count: 0, cents: 0 }
    byMethod[meth] = { count: prev.count + 1, cents: prev.cents + cents }
  }
}

function aggregateForMonth(
  rows: Array<{
    session_ended_at: string | null
    preferred_date: string | null
    billing_was_charged: boolean | null
    billing_amount_cents: number | null
    billing_payment_method: string | null
    billing_card_installments?: number | null
    billing_payment_splits?: unknown
  }>,
  monthYm: string,
): Omit<BillingMonthSummary, 'monthYm' | 'prevDoneCount' | 'prevTotalChargedCents'> {
  const byMethod: BillingMonthSummary['byMethod'] = {}
  let doneCount = 0
  let billingPendingCount = 0
  let notChargedCount = 0
  let chargedCount = 0
  let totalChargedCents = 0

  for (const row of rows) {
    const eff = effectiveServiceDateBr(row as BookingRequest)
    if (!eff || !eff.startsWith(monthYm)) continue
    doneCount += 1

    if (row.billing_was_charged === null) {
      billingPendingCount += 1
    } else if (row.billing_was_charged === false) {
      notChargedCount += 1
    } else {
      chargedCount += 1
      const cents = row.billing_amount_cents ?? 0
      totalChargedCents += cents
      aggregatePaymentMethods(row, byMethod)
    }
  }

  const averageTicketCents =
    chargedCount > 0 ? Math.round(totalChargedCents / chargedCount) : 0

  return {
    doneCount,
    billingPendingCount,
    notChargedCount,
    chargedCount,
    totalChargedCents,
    averageTicketCents,
    byMethod,
  }
}

type BillingMonthSummaryQueryOpts = {
  businessId: string
  listScope?: BookingRequestsListScopeOpts
  monthYm: string
}

async function getBillingMonthSummaryWithClient(
  supabase: SupabaseClient,
  opts: BillingMonthSummaryQueryOpts,
): Promise<BillingMonthSummary> {
  if (!/^\d{4}-\d{2}$/.test(opts.monthYm)) return emptyMonthSummary(opts.monthYm)

  const year = parseInt(opts.monthYm.slice(0, 4), 10)
  const yearStart = `${year}-01-01`

  const q = applyBookingRequestsListScope(
    supabase
      .from('booking_requests')
      .select(
        'session_ended_at, preferred_date, billing_was_charged, billing_amount_cents, billing_payment_method, billing_card_installments, billing_payment_splits',
      )
      .eq('business_id', opts.businessId)
      .eq('status', 'done')
      .gte('preferred_date', yearStart),
    opts.listScope ?? {},
  )

  const { data, error } = await q
  if (error || !data) return emptyMonthSummary(opts.monthYm)

  const cur = aggregateForMonth(data, opts.monthYm)
  const prevYm = prevMonthYm(opts.monthYm)
  const prev = aggregateForMonth(data, prevYm)

  return {
    monthYm: opts.monthYm,
    ...cur,
    prevDoneCount: prev.doneCount,
    prevTotalChargedCents: prev.totalChargedCents,
  }
}

export type PublicBillingMonthOpts = {
  /** Ignorado — businessId vem da sessão. */
  businessId?: string
  professionalId?: string | null
  professionalIds?: string[]
  locationIds?: string[]
  monthYm: string
}

/**
 * Agregados de consultas concluídas com bilhetagem para um mês (`YYYY-MM`).
 * Busca desde 1º jan do ano do mês alvo para não perder encerramentos tardios.
 * businessId só da sessão; profissional/unidade autorizados pelo papel.
 */
export async function getBillingMonthSummary(
  opts: PublicBillingMonthOpts,
): Promise<BillingMonthSummary> {
  const { resolveBookingListAuth } = await import('@/lib/dashboard/caller-scope')
  const auth = await resolveBookingListAuth({
    professionalId: opts.professionalId ?? undefined,
    professionalIds: opts.professionalIds,
    locationIds: opts.locationIds,
  })
  if (!auth) return emptyMonthSummary(opts.monthYm)

  return getBillingMonthSummaryWithClient(await createClient(), {
    businessId: auth.businessId,
    listScope: auth.listScope,
    monthYm: opts.monthYm,
  })
}

/** Variante admin — para unstable_cache após validar escopo do dono fora do cache. */
export async function getBillingMonthSummaryWithAdminClient(opts: {
  businessId: string
  professionalId?: string | null
  monthYm: string
}): Promise<BillingMonthSummary> {
  return getBillingMonthSummaryWithClient(createAdminClient(), {
    businessId: opts.businessId,
    listScope: opts.professionalId ? { professionalId: opts.professionalId } : {},
    monthYm: opts.monthYm,
  })
}

export type BillingScopeBreakdownRow = {
  key: string
  label: string
  doneCount: number
  billingPendingCount: number
  notChargedCount: number
  chargedCount: number
  totalChargedCents: number
}

export type BillingMonthBreakdowns = {
  monthYm: string
  byLocation: BillingScopeBreakdownRow[]
  byProfessional: BillingScopeBreakdownRow[]
}

type BillingDoneRow = {
  session_ended_at: string | null
  preferred_date: string | null
  location_name: string | null
  professional_id: string | null
  professional_name: string | null
  billing_was_charged: boolean | null
  billing_amount_cents: number | null
}

const BILLING_DONE_BREAKDOWN_SELECT =
  'session_ended_at, preferred_date, location_name, professional_id, professional_name, billing_was_charged, billing_amount_cents'

function locationGroup(locationName: string | null): { key: string; label: string } {
  const trimmed = locationName?.trim()
  if (!trimmed) return { key: '__no_location__', label: 'Sem unidade informada' }
  return { key: trimmed.toLowerCase(), label: trimmed }
}

function professionalGroup(
  professionalId: string | null,
  professionalName: string | null,
): { key: string; label: string } {
  if (professionalId) {
    return {
      key: professionalId,
      label: professionalName?.trim() || 'Profissional',
    }
  }
  const name = professionalName?.trim()
  if (name) return { key: `name:${name.toLowerCase()}`, label: name }
  return { key: '__no_professional__', label: 'Sem profissional' }
}

function emptyScopeRow(key: string, label: string): BillingScopeBreakdownRow {
  return {
    key,
    label,
    doneCount: 0,
    billingPendingCount: 0,
    notChargedCount: 0,
    chargedCount: 0,
    totalChargedCents: 0,
  }
}

function accumulateScopeRow(
  map: Map<string, BillingScopeBreakdownRow>,
  group: { key: string; label: string },
  row: BillingDoneRow,
): void {
  const cur = map.get(group.key) ?? emptyScopeRow(group.key, group.label)
  cur.doneCount += 1

  if (row.billing_was_charged === null) {
    cur.billingPendingCount += 1
  } else if (row.billing_was_charged === false) {
    cur.notChargedCount += 1
  } else {
    cur.chargedCount += 1
    cur.totalChargedCents += row.billing_amount_cents ?? 0
  }

  map.set(group.key, cur)
}

function sortScopeRows(rows: BillingScopeBreakdownRow[]): BillingScopeBreakdownRow[] {
  return [...rows].sort((a, b) => {
    if (b.totalChargedCents !== a.totalChargedCents) {
      return b.totalChargedCents - a.totalChargedCents
    }
    return b.doneCount - a.doneCount
  })
}

function breakdownsFromRows(rows: BillingDoneRow[], monthYm: string): Omit<BillingMonthBreakdowns, 'monthYm'> {
  const byLocationMap = new Map<string, BillingScopeBreakdownRow>()
  const byProfessionalMap = new Map<string, BillingScopeBreakdownRow>()

  for (const row of rows) {
    const eff = effectiveServiceDateBr(row as BookingRequest)
    if (!eff || !eff.startsWith(monthYm)) continue

    accumulateScopeRow(byLocationMap, locationGroup(row.location_name), row)
    accumulateScopeRow(
      byProfessionalMap,
      professionalGroup(row.professional_id, row.professional_name),
      row,
    )
  }

  return {
    byLocation: sortScopeRows([...byLocationMap.values()]),
    byProfessional: sortScopeRows([...byProfessionalMap.values()]),
  }
}

type BillingMonthBreakdownsQueryOpts = {
  businessId: string
  listScope?: BookingRequestsListScopeOpts
  monthYm: string
}

async function getBillingMonthBreakdownsWithClient(
  supabase: SupabaseClient,
  opts: BillingMonthBreakdownsQueryOpts,
): Promise<BillingMonthBreakdowns> {
  const empty: BillingMonthBreakdowns = {
    monthYm: opts.monthYm,
    byLocation: [],
    byProfessional: [],
  }
  if (!/^\d{4}-\d{2}$/.test(opts.monthYm)) return empty

  const year = parseInt(opts.monthYm.slice(0, 4), 10)
  const yearStart = `${year}-01-01`

  const q = applyBookingRequestsListScope(
    supabase
      .from('booking_requests')
      .select(BILLING_DONE_BREAKDOWN_SELECT)
      .eq('business_id', opts.businessId)
      .eq('status', 'done')
      .gte('preferred_date', yearStart),
    opts.listScope ?? {},
  )

  const { data, error } = await q
  if (error || !data) return empty

  const parts = breakdownsFromRows(data as BillingDoneRow[], opts.monthYm)
  return { monthYm: opts.monthYm, ...parts }
}

/**
 * Consultas concluídas no mês agrupadas por unidade e por profissional (cobrança inclusa).
 * businessId só da sessão.
 */
export async function getBillingMonthBreakdowns(
  opts: PublicBillingMonthOpts,
): Promise<BillingMonthBreakdowns> {
  const empty: BillingMonthBreakdowns = {
    monthYm: opts.monthYm,
    byLocation: [],
    byProfessional: [],
  }
  const { resolveBookingListAuth } = await import('@/lib/dashboard/caller-scope')
  const auth = await resolveBookingListAuth({
    professionalId: opts.professionalId ?? undefined,
    professionalIds: opts.professionalIds,
    locationIds: opts.locationIds,
  })
  if (!auth) return empty

  return getBillingMonthBreakdownsWithClient(await createClient(), {
    businessId: auth.businessId,
    listScope: auth.listScope,
    monthYm: opts.monthYm,
  })
}

/** Variante admin — após validar escopo do dono fora do cache. */
export async function getBillingMonthBreakdownsWithAdminClient(opts: {
  businessId: string
  professionalId?: string | null
  monthYm: string
}): Promise<BillingMonthBreakdowns> {
  return getBillingMonthBreakdownsWithClient(createAdminClient(), {
    businessId: opts.businessId,
    listScope: opts.professionalId ? { professionalId: opts.professionalId } : {},
    monthYm: opts.monthYm,
  })
}

export type HomeBillingKpis = {
  monthYm: string
  doneCount: number
  billedRevenueCents: number
  billingPendingCount: number
  notChargedCount: number
  /** Variação percentual de consultas concluídas vs mês anterior (inteiro). */
  doneDeltaPct: number | null
  /** Variação percentual da receita cobrada vs mês anterior. */
  revenueDeltaPct: number | null
}

export async function getHomeBillingKpis(opts?: {
  /** Ignorado — businessId vem da sessão. */
  businessId?: string
  professionalId?: string | null
}): Promise<HomeBillingKpis> {
  const today = new Date()
  const ym = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`

  const s = await getBillingMonthSummary({
    professionalId: opts?.professionalId ?? null,
    monthYm: ym,
  })

  const doneDeltaPct =
    s.prevDoneCount > 0
      ? Math.round(((s.doneCount - s.prevDoneCount) / s.prevDoneCount) * 100)
      : s.doneCount > 0
        ? 100
        : null

  const revenueDeltaPct =
    s.prevTotalChargedCents > 0
      ? Math.round(
          ((s.totalChargedCents - s.prevTotalChargedCents) / s.prevTotalChargedCents) * 100,
        )
      : s.totalChargedCents > 0
        ? 100
        : null

  return {
    monthYm: ym,
    doneCount: s.doneCount,
    billedRevenueCents: s.totalChargedCents,
    billingPendingCount: s.billingPendingCount,
    notChargedCount: s.notChargedCount,
    doneDeltaPct,
    revenueDeltaPct,
  }
}
