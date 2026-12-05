/**
 * Filtros dos relatórios do /p — parsing e validação de searchParams (puro, sem DB).
 * Datas são civis (YYYY-MM-DD, fuso de São Paulo) e se referem a `booking_requests.preferred_date`.
 */

export const REPORT_PRESETS = [
  'today',
  '7d',
  '30d',
  '90d',
  'month',
  'last_month',
  'year',
  'last_year',
  'custom',
] as const

export type ReportPreset = (typeof REPORT_PRESETS)[number]

export const REPORT_PRESET_LABELS: Record<ReportPreset, string> = {
  today: 'Hoje',
  '7d': 'Últimos 7 dias',
  '30d': 'Últimos 30 dias',
  '90d': 'Últimos 90 dias',
  month: 'Este mês',
  last_month: 'Mês passado',
  year: 'Este ano',
  last_year: 'Ano passado',
  custom: 'Personalizado',
}

export type ReportCompare = 'previous' | 'year' | 'none'

export const REPORT_COMPARE_LABELS: Record<ReportCompare, string> = {
  previous: 'Período anterior',
  year: 'Mesmo período do ano passado',
  none: 'Sem comparação',
}

export type ReportSource = 'public' | 'dashboard_scheduled' | 'walk_in' | 'legacy'

export const REPORT_SOURCE_LABELS: Record<ReportSource, string> = {
  public: 'Página pública',
  dashboard_scheduled: 'Agendado pela equipe',
  walk_in: 'Atendimento avulso',
  legacy: 'Sem origem registrada',
}

export type ReportPayer = 'convenio' | 'particular'

export const REPORT_PAYER_LABELS: Record<ReportPayer, string> = {
  convenio: 'Convênio',
  particular: 'Particular',
}

export type ReportGranularity = 'day' | 'week' | 'month'

export type ReportFilters = {
  preset: ReportPreset
  from: string
  to: string
  compare: ReportCompare
  professionalId: string | null
  locationId: string | null
  serviceId: string | null
  source: ReportSource | null
  payer: ReportPayer | null
}

export type ReportRange = { from: string; to: string }

/** Teto do intervalo (inclusive) para manter as agregações leves. */
export const REPORT_MAX_SPAN_DAYS = 731

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export type ReportSearchParams = Record<string, string | string[] | undefined>

function first(v: string | string[] | undefined): string | undefined {
  if (Array.isArray(v)) return v[0]
  return v
}

export function isValidIsoDate(s: string | undefined | null): s is string {
  if (!s || !ISO_DATE_RE.test(s)) return false
  const [y, m, d] = s.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d))
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d
}

export function isUuid(s: string | undefined | null): s is string {
  return Boolean(s && UUID_RE.test(s))
}

function toUtc(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d))
}

function fromUtc(d: Date): string {
  return d.toISOString().slice(0, 10)
}

export function addDays(iso: string, days: number): string {
  const d = toUtc(iso)
  d.setUTCDate(d.getUTCDate() + days)
  return fromUtc(d)
}

export function addYears(iso: string, years: number): string {
  const [y, m, d] = iso.split('-').map(Number)
  // 29/02 → 28/02 em ano não bissexto
  const target = new Date(Date.UTC(y + years, m - 1, 1))
  const lastDay = new Date(Date.UTC(y + years, m, 0)).getUTCDate()
  target.setUTCDate(Math.min(d, lastDay))
  return fromUtc(target)
}

export function spanDays(range: ReportRange): number {
  return Math.round((toUtc(range.to).getTime() - toUtc(range.from).getTime()) / 86_400_000) + 1
}

function monthStart(iso: string): string {
  return `${iso.slice(0, 7)}-01`
}

function monthEnd(iso: string): string {
  const [y, m] = iso.split('-').map(Number)
  return fromUtc(new Date(Date.UTC(y, m, 0)))
}

export function presetRange(preset: Exclude<ReportPreset, 'custom'>, today: string): ReportRange {
  switch (preset) {
    case 'today':
      return { from: today, to: today }
    case '7d':
      return { from: addDays(today, -6), to: today }
    case '30d':
      return { from: addDays(today, -29), to: today }
    case '90d':
      return { from: addDays(today, -89), to: today }
    case 'month':
      return { from: monthStart(today), to: monthEnd(today) }
    case 'last_month': {
      const prev = addDays(monthStart(today), -1)
      return { from: monthStart(prev), to: monthEnd(prev) }
    }
    case 'year':
      return { from: `${today.slice(0, 4)}-01-01`, to: `${today.slice(0, 4)}-12-31` }
    case 'last_year': {
      const y = Number(today.slice(0, 4)) - 1
      return { from: `${y}-01-01`, to: `${y}-12-31` }
    }
  }
}

function isFullMonths(range: ReportRange): boolean {
  return range.from === monthStart(range.from) && range.to === monthEnd(range.to)
}

/** Período de comparação: anterior de mesmo tamanho (meses cheios → meses anteriores) ou ano anterior. */
export function comparisonRange(range: ReportRange, compare: ReportCompare): ReportRange | null {
  if (compare === 'none') return null
  if (compare === 'year') return { from: addYears(range.from, -1), to: addYears(range.to, -1) }

  if (isFullMonths(range)) {
    const [fy, fm] = range.from.split('-').map(Number)
    const [ty, tm] = range.to.split('-').map(Number)
    const months = (ty - fy) * 12 + (tm - fm) + 1
    const start = fromUtc(new Date(Date.UTC(fy, fm - 1 - months, 1)))
    return { from: start, to: addDays(range.from, -1) }
  }

  const len = spanDays(range)
  return { from: addDays(range.from, -len), to: addDays(range.from, -1) }
}

export function granularityFor(range: ReportRange): ReportGranularity {
  const len = spanDays(range)
  if (len <= 45) return 'day'
  if (len <= 200) return 'week'
  return 'month'
}

/** Lista de inícios de bucket (mesma lógica do `date_trunc` do Postgres; semana começa na segunda). */
export function bucketStarts(range: ReportRange, g: ReportGranularity): string[] {
  const out: string[] = []
  let cur: string
  if (g === 'day') cur = range.from
  else if (g === 'month') cur = monthStart(range.from)
  else {
    const d = toUtc(range.from)
    const dow = (d.getUTCDay() + 6) % 7 // 0 = segunda
    cur = addDays(range.from, -dow)
  }
  let guard = 0
  while (cur <= range.to && guard < 800) {
    out.push(cur)
    if (g === 'day') cur = addDays(cur, 1)
    else if (g === 'week') cur = addDays(cur, 7)
    else {
      const [y, m] = cur.split('-').map(Number)
      cur = fromUtc(new Date(Date.UTC(y, m, 1)))
    }
    guard++
  }
  return out
}

const PT_MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

export function formatShortDate(iso: string): string {
  const [, m, d] = iso.split('-')
  return `${d}/${m}`
}

export function formatLongDate(iso: string): string {
  const [y, m, d] = iso.split('-')
  return `${d}/${m}/${y}`
}

export function bucketLabel(iso: string, g: ReportGranularity): string {
  if (g === 'month') {
    const [y, m] = iso.split('-').map(Number)
    return `${PT_MONTHS[m - 1]}/${String(y).slice(2)}`
  }
  if (g === 'week') return `sem. ${formatShortDate(iso)}`
  return formatShortDate(iso)
}

export function rangeLabel(range: ReportRange): string {
  if (range.from === range.to) return formatLongDate(range.from)
  if (isFullMonths(range) && range.from.slice(0, 7) === range.to.slice(0, 7)) {
    const [y, m] = range.from.split('-').map(Number)
    const name = new Intl.DateTimeFormat('pt-BR', { month: 'long', timeZone: 'UTC' }).format(
      new Date(Date.UTC(y, m - 1, 1)),
    )
    return `${name.charAt(0).toUpperCase()}${name.slice(1)} de ${y}`
  }
  return `${formatLongDate(range.from)} a ${formatLongDate(range.to)}`
}

/**
 * Lê e valida searchParams. IDs só são formatados aqui; a pertença ao escopo do usuário
 * é conferida no servidor (`report-context`) contra as listas do negócio.
 */
export function parseReportFilters(sp: ReportSearchParams, today: string): ReportFilters {
  const rawPreset = first(sp.periodo)
  let preset: ReportPreset = REPORT_PRESETS.includes(rawPreset as ReportPreset)
    ? (rawPreset as ReportPreset)
    : 'month'

  let range: ReportRange
  if (preset === 'custom') {
    const de = first(sp.de)
    const ate = first(sp.ate)
    if (isValidIsoDate(de) && isValidIsoDate(ate)) {
      range = de <= ate ? { from: de, to: ate } : { from: ate, to: de }
      if (spanDays(range) > REPORT_MAX_SPAN_DAYS) {
        range = { from: addDays(range.to, -(REPORT_MAX_SPAN_DAYS - 1)), to: range.to }
      }
    } else {
      preset = 'month'
      range = presetRange('month', today)
    }
  } else {
    range = presetRange(preset, today)
  }

  const rawCompare = first(sp.comparar)
  const compare: ReportCompare =
    rawCompare === 'year' || rawCompare === 'none' ? rawCompare : 'previous'

  const rawSource = first(sp.origem)
  const source: ReportSource | null =
    rawSource === 'public' ||
    rawSource === 'dashboard_scheduled' ||
    rawSource === 'walk_in' ||
    rawSource === 'legacy'
      ? rawSource
      : null

  const rawPayer = first(sp.pagamento)
  const payer: ReportPayer | null =
    rawPayer === 'convenio' || rawPayer === 'particular' ? rawPayer : null

  const prof = first(sp.profissional)
  const loc = first(sp.unidade)
  const svc = first(sp.servico)

  return {
    preset,
    from: range.from,
    to: range.to,
    compare,
    professionalId: isUuid(prof) ? prof.toLowerCase() : null,
    locationId: isUuid(loc) ? loc.toLowerCase() : null,
    serviceId: isUuid(svc) ? svc.toLowerCase() : null,
    source,
    payer,
  }
}

/** Serializa filtros para query string (só o que difere do padrão). */
export function reportFiltersToQuery(f: ReportFilters): URLSearchParams {
  const q = new URLSearchParams()
  if (f.preset !== 'month') q.set('periodo', f.preset)
  if (f.preset === 'custom') {
    q.set('de', f.from)
    q.set('ate', f.to)
  }
  if (f.compare !== 'previous') q.set('comparar', f.compare)
  if (f.professionalId) q.set('profissional', f.professionalId)
  if (f.locationId) q.set('unidade', f.locationId)
  if (f.serviceId) q.set('servico', f.serviceId)
  if (f.source) q.set('origem', f.source)
  if (f.payer) q.set('pagamento', f.payer)
  return q
}

export function activeDimensionFilterCount(f: ReportFilters): number {
  return [f.professionalId, f.locationId, f.serviceId, f.source, f.payer].filter(Boolean).length
}
