import 'server-only'

// Agregações dos relatórios do /p em SQL direto (pool do dono, ignora RLS).
// Segurança: o escopo (business_id, profissionais, unidades) vem SÓ de `ReportScope`,
// montado no servidor a partir da sessão (report-context). Filtros do usuário são validados
// e cruzados com as opções do escopo antes de chegar aqui. Todos os valores vão como parâmetros.

import { queryAdmin } from '@/lib/db/client'
import {
  BILLING_PAYMENT_METHOD_LABELS,
  parseBillingPaymentSplits,
  type BillingPaymentMethod,
} from '@/lib/consultation-billing'
import type { ReportScope } from '@/lib/reports/report-context'
import {
  bucketStarts,
  comparisonRange,
  granularityFor,
  type ReportFilters,
  type ReportGranularity,
  type ReportRange,
} from '@/lib/reports/report-filters'

export type BookingStatus = 'pending' | 'contacted' | 'scheduled' | 'cancelled' | 'done' | 'late'

export type ReportSummary = {
  total: number
  done: number
  late: number
  cancelled: number
  pending: number
  contacted: number
  scheduledPast: number
  scheduledUpcoming: number
  patients: number
  newPatients: number
  returningPatients: number
  minutesDone: number
  avgLeadDays: number | null
  convenioDone: number
  particularDone: number
  /** null quando o usuário não pode ver valores. */
  chargedCents: number | null
  chargedCount: number | null
  notChargedCount: number | null
  billingPendingCount: number | null
  upcomingPriceCents: number | null
}

export type ReportSeriesPoint = {
  bucket: string
  total: number
  done: number
  late: number
  cancelled: number
  chargedCents: number | null
  /** Mesmo índice no período de comparação (quando houver). */
  prevTotal: number | null
  prevDone: number | null
  prevChargedCents: number | null
  prevBucket: string | null
}

export type ReportBreakdownRow = {
  key: string
  label: string
  total: number
  done: number
  late: number
  cancelled: number
  chargedCents: number | null
  chargedCount: number | null
  minutesDone: number
}

export type ReportHeatCell = { dow: number; hour: number; count: number }

export type ReportPaymentRow = {
  method: BillingPaymentMethod
  label: string
  count: number
  cents: number
}

export type ReportPatientRow = {
  key: string
  name: string
  total: number
  done: number
  late: number
  cancelled: number
  chargedCents: number | null
  lastDate: string | null
  isNew: boolean
}

export type ReportDetailRow = {
  id: string
  date: string | null
  time: string | null
  patientName: string
  patientPhone: string
  service: string
  professional: string
  location: string
  status: BookingStatus
  source: string | null
  convenio: string | null
  billingCharged: boolean | null
  amountCents: number | null
  createdAt: string | null
}

export type ReportData = {
  range: ReportRange
  compareRange: ReportRange | null
  granularity: ReportGranularity
  summary: ReportSummary
  prevSummary: ReportSummary | null
  series: ReportSeriesPoint[]
  byService: ReportBreakdownRow[]
  byProfessional: ReportBreakdownRow[]
  byLocation: ReportBreakdownRow[]
  bySource: ReportBreakdownRow[]
  byConvenio: ReportBreakdownRow[]
  heatmap: ReportHeatCell[]
  payments: ReportPaymentRow[]
  topPatients: ReportPatientRow[]
  details: ReportDetailRow[]
  detailsTruncated: boolean
}

export const REPORT_DETAIL_LIMIT = 500
export const REPORT_EXPORT_LIMIT = 20_000

/** Chave de paciente: vínculo do cadastro ou telefone+nome normalizados. */
const PATIENT_KEY_SQL = `coalesce(br.business_patient_id::text,
  'p:' || regexp_replace(coalesce(br.patient_phone, ''), '\\D', '', 'g') || ':' || lower(btrim(coalesce(br.patient_name, ''))))`

const HAS_CONVENIO_SQL = `(nullif(btrim(coalesce(br.patient_convenio, '')), '') is not null)`

class Params {
  readonly values: unknown[] = []
  add(v: unknown): string {
    this.values.push(v)
    return `$${this.values.length}`
  }
}

/** Cláusulas de escopo (sessão) — valem também para o histórico de primeira visita. */
function scopeClauses(p: Params, scope: ReportScope): string[] {
  const c = [`br.business_id = ${p.add(scope.businessId)}::uuid`]
  if (scope.professionalIds) c.push(`br.professional_id = any(${p.add(scope.professionalIds)}::uuid[])`)
  if (scope.locationIds) c.push(`br.location_id = any(${p.add(scope.locationIds)}::uuid[])`)
  return c
}

function filterClauses(p: Params, f: ReportFilters): string[] {
  const c: string[] = []
  if (f.professionalId) c.push(`br.professional_id = ${p.add(f.professionalId)}::uuid`)
  if (f.locationId) c.push(`br.location_id = ${p.add(f.locationId)}::uuid`)
  if (f.serviceId) c.push(`br.service_id = ${p.add(f.serviceId)}::uuid`)
  if (f.source === 'legacy') c.push(`br.booking_source is null`)
  else if (f.source) c.push(`br.booking_source = ${p.add(f.source)}`)
  if (f.payer === 'convenio') c.push(HAS_CONVENIO_SQL)
  else if (f.payer === 'particular') c.push(`not ${HAS_CONVENIO_SQL}`)
  return c
}

function buildWhere(p: Params, scope: ReportScope, f: ReportFilters, range: ReportRange): string {
  const clauses = [
    ...scopeClauses(p, scope),
    `br.preferred_date between ${p.add(range.from)}::date and ${p.add(range.to)}::date`,
    ...filterClauses(p, f),
  ]
  return clauses.join(' and ')
}

function num(v: unknown): number {
  if (v == null) return 0
  const n = typeof v === 'number' ? v : Number(v)
  return Number.isFinite(n) ? n : 0
}

const STATUS_AGG_SQL = `
  count(*)::int as total,
  count(*) filter (where br.status = 'done')::int as done,
  count(*) filter (where br.status = 'late')::int as late,
  count(*) filter (where br.status = 'cancelled')::int as cancelled,
  coalesce(sum(br.billing_amount_cents) filter (where br.status = 'done' and br.billing_was_charged), 0)::bigint as charged_cents,
  count(*) filter (where br.status = 'done' and br.billing_was_charged)::int as charged_count,
  coalesce(sum(br.service_duration_min) filter (where br.status = 'done'), 0)::int as minutes_done`

async function loadSummary(
  scope: ReportScope,
  f: ReportFilters,
  range: ReportRange,
  today: string,
): Promise<ReportSummary> {
  const p = new Params()
  const where = buildWhere(p, scope, f, range)
  const historyWhere = scopeClauses(p, scope).join(' and ')
  const todayP = p.add(today)
  const fromP = p.add(range.from)
  const toP = p.add(range.to)

  const sql = `
    with f as (
      select br.*, ${PATIENT_KEY_SQL} as pkey, ${HAS_CONVENIO_SQL} as has_convenio, s.price_cents
        from booking_requests br
        left join business_services s on s.id = br.service_id
       where ${where}
    ),
    first_visit as (
      select ${PATIENT_KEY_SQL} as pkey, min(br.preferred_date) as first_date
        from booking_requests br
       where ${historyWhere}
         and br.status in ('done', 'scheduled', 'late')
         and br.preferred_date is not null
       group by 1
    ),
    attended as (
      select distinct f.pkey from f where f.status in ('done', 'scheduled', 'late')
    )
    select
      count(*)::int as total,
      count(*) filter (where status = 'done')::int as done,
      count(*) filter (where status = 'late')::int as late,
      count(*) filter (where status = 'cancelled')::int as cancelled,
      count(*) filter (where status = 'pending')::int as pending,
      count(*) filter (where status = 'contacted')::int as contacted,
      count(*) filter (where status = 'scheduled' and preferred_date < ${todayP}::date)::int as scheduled_past,
      count(*) filter (where status = 'scheduled' and preferred_date >= ${todayP}::date)::int as scheduled_upcoming,
      (select count(*) from attended)::int as patients,
      (select count(*) from attended a join first_visit fv using (pkey)
        where fv.first_date between ${fromP}::date and ${toP}::date)::int as new_patients,
      coalesce(sum(service_duration_min) filter (where status = 'done'), 0)::int as minutes_done,
      avg((preferred_date - (created_at at time zone 'America/Sao_Paulo')::date))
        filter (where status in ('done', 'scheduled', 'late') and created_at is not null
                and preferred_date >= (created_at at time zone 'America/Sao_Paulo')::date) as avg_lead_days,
      count(*) filter (where status = 'done' and has_convenio)::int as convenio_done,
      count(*) filter (where status = 'done' and not has_convenio)::int as particular_done,
      coalesce(sum(billing_amount_cents) filter (where status = 'done' and billing_was_charged), 0)::bigint as charged_cents,
      count(*) filter (where status = 'done' and billing_was_charged)::int as charged_count,
      count(*) filter (where status = 'done' and billing_was_charged is false)::int as not_charged_count,
      count(*) filter (where status = 'done' and billing_was_charged is null)::int as billing_pending_count,
      coalesce(sum(price_cents) filter (where status = 'scheduled' and preferred_date >= ${todayP}::date and not has_convenio), 0)::bigint as upcoming_price_cents
    from f`

  const [r] = await queryAdmin<Record<string, unknown>>(sql, p.values)
  const rev = scope.showRevenue
  const patients = num(r?.patients)
  const newPatients = num(r?.new_patients)
  const lead = r?.avg_lead_days
  return {
    total: num(r?.total),
    done: num(r?.done),
    late: num(r?.late),
    cancelled: num(r?.cancelled),
    pending: num(r?.pending),
    contacted: num(r?.contacted),
    scheduledPast: num(r?.scheduled_past),
    scheduledUpcoming: num(r?.scheduled_upcoming),
    patients,
    newPatients,
    returningPatients: Math.max(0, patients - newPatients),
    minutesDone: num(r?.minutes_done),
    avgLeadDays: lead == null ? null : Math.round(num(lead) * 10) / 10,
    convenioDone: num(r?.convenio_done),
    particularDone: num(r?.particular_done),
    chargedCents: rev ? num(r?.charged_cents) : null,
    chargedCount: rev ? num(r?.charged_count) : null,
    notChargedCount: rev ? num(r?.not_charged_count) : null,
    billingPendingCount: rev ? num(r?.billing_pending_count) : null,
    upcomingPriceCents: rev ? num(r?.upcoming_price_cents) : null,
  }
}

type SeriesRow = { bucket: string; total: number; done: number; late: number; cancelled: number; charged: number }

async function loadSeriesRaw(
  scope: ReportScope,
  f: ReportFilters,
  range: ReportRange,
  g: ReportGranularity,
): Promise<Map<string, SeriesRow>> {
  const p = new Params()
  const where = buildWhere(p, scope, f, range)
  const trunc = p.add(g)
  const rows = await queryAdmin<Record<string, unknown>>(
    `select to_char(date_trunc(${trunc}, br.preferred_date::timestamp), 'YYYY-MM-DD') as bucket,
            ${STATUS_AGG_SQL}
       from booking_requests br
      where ${where}
      group by 1`,
    p.values,
  )
  const map = new Map<string, SeriesRow>()
  for (const r of rows) {
    map.set(String(r.bucket), {
      bucket: String(r.bucket),
      total: num(r.total),
      done: num(r.done),
      late: num(r.late),
      cancelled: num(r.cancelled),
      charged: num(r.charged_cents),
    })
  }
  return map
}

async function loadSeries(
  scope: ReportScope,
  f: ReportFilters,
  range: ReportRange,
  cmp: ReportRange | null,
  g: ReportGranularity,
): Promise<ReportSeriesPoint[]> {
  const [cur, prev] = await Promise.all([
    loadSeriesRaw(scope, f, range, g),
    cmp ? loadSeriesRaw(scope, f, cmp, g) : Promise.resolve(null),
  ])
  const curBuckets = bucketStarts(range, g)
  const prevBuckets = cmp ? bucketStarts(cmp, g) : []
  const rev = scope.showRevenue

  return curBuckets.map((bucket, i) => {
    const c = cur.get(bucket)
    const pb = prevBuckets[i] ?? null
    const pr = pb && prev ? prev.get(pb) : undefined
    return {
      bucket,
      total: c?.total ?? 0,
      done: c?.done ?? 0,
      late: c?.late ?? 0,
      cancelled: c?.cancelled ?? 0,
      chargedCents: rev ? (c?.charged ?? 0) : null,
      prevBucket: pb,
      prevTotal: pb && prev ? (pr?.total ?? 0) : null,
      prevDone: pb && prev ? (pr?.done ?? 0) : null,
      prevChargedCents: rev && pb && prev ? (pr?.charged ?? 0) : null,
    }
  })
}

async function loadBreakdown(
  scope: ReportScope,
  f: ReportFilters,
  range: ReportRange,
  keySql: string,
  labelSql: string,
  opts: { extraWhere?: string; join?: string; limit?: number } = {},
): Promise<ReportBreakdownRow[]> {
  const p = new Params()
  const where = buildWhere(p, scope, f, range)
  const limit = p.add(opts.limit ?? 50)
  const rows = await queryAdmin<Record<string, unknown>>(
    `select ${keySql} as key, mode() within group (order by ${labelSql}) as label, ${STATUS_AGG_SQL}
       from booking_requests br
       ${opts.join ?? ''}
      where ${where} ${opts.extraWhere ? `and ${opts.extraWhere}` : ''}
      group by 1
      order by done desc, total desc, label
      limit ${limit}`,
    p.values,
  )
  const rev = scope.showRevenue
  return rows.map((r) => ({
    key: String(r.key ?? ''),
    label: String(r.label ?? '—'),
    total: num(r.total),
    done: num(r.done),
    late: num(r.late),
    cancelled: num(r.cancelled),
    chargedCents: rev ? num(r.charged_cents) : null,
    chargedCount: rev ? num(r.charged_count) : null,
    minutesDone: num(r.minutes_done),
  }))
}

async function loadHeatmap(
  scope: ReportScope,
  f: ReportFilters,
  range: ReportRange,
): Promise<ReportHeatCell[]> {
  const p = new Params()
  const where = buildWhere(p, scope, f, range)
  const rows = await queryAdmin<Record<string, unknown>>(
    `select extract(isodow from br.preferred_date)::int as dow,
            extract(hour from br.preferred_time)::int as hour,
            count(*)::int as count
       from booking_requests br
      where ${where}
        and br.status in ('done', 'scheduled', 'late')
        and br.preferred_time is not null
      group by 1, 2`,
    p.values,
  )
  return rows.map((r) => ({ dow: num(r.dow), hour: num(r.hour), count: num(r.count) }))
}

async function loadPayments(
  scope: ReportScope,
  f: ReportFilters,
  range: ReportRange,
): Promise<ReportPaymentRow[]> {
  if (!scope.showRevenue) return []
  const p = new Params()
  const where = buildWhere(p, scope, f, range)
  const rows = await queryAdmin<{
    billing_amount_cents: number | null
    billing_payment_method: string | null
    billing_card_installments: number | null
    billing_payment_splits: unknown
  }>(
    `select br.billing_amount_cents::int as billing_amount_cents, br.billing_payment_method,
            br.billing_card_installments::int as billing_card_installments, br.billing_payment_splits
       from booking_requests br
      where ${where} and br.status = 'done' and br.billing_was_charged`,
    p.values,
  )
  const acc = new Map<BillingPaymentMethod, { count: number; cents: number }>()
  for (const row of rows) {
    const splits = parseBillingPaymentSplits({
      billing_was_charged: true,
      billing_amount_cents: row.billing_amount_cents,
      billing_payment_method: row.billing_payment_method,
      billing_card_installments: row.billing_card_installments,
      billing_payment_splits: row.billing_payment_splits,
      billing_notes: null,
      billing_updated_at: null,
    })
    for (const s of splits) {
      const prev = acc.get(s.method) ?? { count: 0, cents: 0 }
      acc.set(s.method, { count: prev.count + 1, cents: prev.cents + s.amountCents })
    }
  }
  return [...acc.entries()]
    .map(([method, v]) => ({ method, label: BILLING_PAYMENT_METHOD_LABELS[method], ...v }))
    .sort((a, b) => b.cents - a.cents)
}

async function loadTopPatients(
  scope: ReportScope,
  f: ReportFilters,
  range: ReportRange,
): Promise<ReportPatientRow[]> {
  const p = new Params()
  const where = buildWhere(p, scope, f, range)
  const historyWhere = scopeClauses(p, scope).join(' and ')
  const fromP = p.add(range.from)
  const rows = await queryAdmin<Record<string, unknown>>(
    `with f as (
       select br.*, ${PATIENT_KEY_SQL} as pkey from booking_requests br where ${where}
     ),
     first_visit as (
       select ${PATIENT_KEY_SQL} as pkey, min(br.preferred_date) as first_date
         from booking_requests br
        where ${historyWhere} and br.status in ('done', 'scheduled', 'late')
        group by 1
     )
     select f.pkey as key,
            (array_agg(f.patient_name order by f.preferred_date desc))[1] as name,
            count(*)::int as total,
            count(*) filter (where f.status = 'done')::int as done,
            count(*) filter (where f.status = 'late')::int as late,
            count(*) filter (where f.status = 'cancelled')::int as cancelled,
            coalesce(sum(f.billing_amount_cents) filter (where f.status = 'done' and f.billing_was_charged), 0)::bigint as charged_cents,
            to_char(max(f.preferred_date) filter (where f.status = 'done'), 'YYYY-MM-DD') as last_date,
            bool_or(fv.first_date >= ${fromP}::date) as is_new
       from f
       left join first_visit fv on fv.pkey = f.pkey
      group by f.pkey
      order by done desc, charged_cents desc, total desc
      limit 12`,
    p.values,
  )
  const rev = scope.showRevenue
  return rows.map((r) => ({
    key: String(r.key),
    name: String(r.name ?? 'Paciente'),
    total: num(r.total),
    done: num(r.done),
    late: num(r.late),
    cancelled: num(r.cancelled),
    chargedCents: rev ? num(r.charged_cents) : null,
    lastDate: r.last_date ? String(r.last_date) : null,
    isNew: r.is_new === true,
  }))
}

export async function loadReportDetails(
  scope: ReportScope,
  f: ReportFilters,
  range: ReportRange,
  limit: number,
): Promise<ReportDetailRow[]> {
  const p = new Params()
  const where = buildWhere(p, scope, f, range)
  const lim = p.add(limit)
  const rows = await queryAdmin<Record<string, unknown>>(
    `select br.id::text as id,
            to_char(br.preferred_date, 'YYYY-MM-DD') as date,
            to_char(br.preferred_time, 'HH24:MI') as time,
            br.patient_name, br.patient_phone,
            coalesce(s.name, br.service_name, '') as service,
            coalesce(br.professional_name, '') as professional,
            coalesce(br.location_name, '') as location,
            br.status, br.booking_source, nullif(btrim(coalesce(br.patient_convenio, '')), '') as convenio,
            br.billing_was_charged, br.billing_amount_cents,
            to_char(br.created_at at time zone 'America/Sao_Paulo', 'YYYY-MM-DD"T"HH24:MI') as created_at
       from booking_requests br
       left join business_services s on s.id = br.service_id
      where ${where}
      order by br.preferred_date desc, br.preferred_time desc nulls last, br.created_at desc
      limit ${lim}`,
    p.values,
  )
  const rev = scope.showRevenue
  return rows.map((r) => ({
    id: String(r.id),
    date: r.date ? String(r.date) : null,
    time: r.time ? String(r.time) : null,
    patientName: String(r.patient_name ?? ''),
    patientPhone: String(r.patient_phone ?? ''),
    service: String(r.service ?? ''),
    professional: String(r.professional ?? ''),
    location: String(r.location ?? ''),
    status: String(r.status ?? 'pending') as BookingStatus,
    source: r.booking_source ? String(r.booking_source) : null,
    convenio: r.convenio ? String(r.convenio) : null,
    billingCharged: rev ? ((r.billing_was_charged as boolean | null) ?? null) : null,
    amountCents: rev && r.billing_amount_cents != null ? num(r.billing_amount_cents) : null,
    createdAt: r.created_at ? String(r.created_at) : null,
  }))
}

export async function loadReportData(
  scope: ReportScope,
  filters: ReportFilters,
  today: string,
): Promise<ReportData> {
  const range: ReportRange = { from: filters.from, to: filters.to }
  const cmp = comparisonRange(range, filters.compare)
  const g = granularityFor(range)

  const [
    summary,
    prevSummary,
    series,
    byService,
    byProfessional,
    byLocation,
    bySource,
    byConvenio,
    heatmap,
    payments,
    topPatients,
    details,
  ] = await Promise.all([
    loadSummary(scope, filters, range, today),
    cmp ? loadSummary(scope, filters, cmp, today) : Promise.resolve(null),
    loadSeries(scope, filters, range, cmp, g),
    loadBreakdown(
      scope,
      filters,
      range,
      `coalesce(br.service_id::text, 'n:' || lower(btrim(coalesce(br.service_name, ''))))`,
      `coalesce(s.name, nullif(btrim(br.service_name), ''), 'Sem serviço')`,
      { join: 'left join business_services s on s.id = br.service_id' },
    ),
    loadBreakdown(
      scope,
      filters,
      range,
      `coalesce(br.professional_id::text, '-')`,
      `coalesce(bp.name, nullif(btrim(br.professional_name), ''), 'Sem profissional')`,
      { join: 'left join business_professionals bp on bp.id = br.professional_id' },
    ),
    loadBreakdown(
      scope,
      { ...filters, locationId: null },
      range,
      `coalesce(br.location_id::text, '-')`,
      `coalesce(bl.name, nullif(btrim(br.location_name), ''), 'Sem unidade')`,
      { join: 'left join business_locations bl on bl.id = br.location_id' },
    ),
    loadBreakdown(scope, filters, range, `coalesce(br.booking_source, 'legacy')`, `coalesce(br.booking_source, 'legacy')`),
    loadBreakdown(
      scope,
      filters,
      range,
      `lower(regexp_replace(btrim(br.patient_convenio), '\\s+', ' ', 'g'))`,
      `btrim(br.patient_convenio)`,
      { extraWhere: HAS_CONVENIO_SQL, limit: 15 },
    ),
    loadHeatmap(scope, filters, range),
    loadPayments(scope, filters, range),
    loadTopPatients(scope, filters, range),
    loadReportDetails(scope, filters, range, REPORT_DETAIL_LIMIT + 1),
  ])

  return {
    range,
    compareRange: cmp,
    granularity: g,
    summary,
    prevSummary,
    series,
    byService,
    byProfessional,
    byLocation,
    bySource,
    byConvenio,
    heatmap,
    payments,
    topPatients,
    details: details.slice(0, REPORT_DETAIL_LIMIT),
    detailsTruncated: details.length > REPORT_DETAIL_LIMIT,
  }
}
