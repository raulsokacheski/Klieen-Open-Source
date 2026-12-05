import type { BillingMonthSummary } from '@/lib/actions/billing-analytics'

export function formatMoneyCents(cents: number): string {
  return (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

export function currentMonthYm(): string {
  const today = new Date()
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`
}

export function monthYmLabel(ym: string): string {
  const [y, m] = ym.split('-')
  if (!y || !m) return ym
  const d = new Date(parseInt(y, 10), parseInt(m, 10) - 1, 1)
  const label = d.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })
  return label.charAt(0).toUpperCase() + label.slice(1)
}

export function revenueDeltaPct(summary: Pick<
  BillingMonthSummary,
  'totalChargedCents' | 'prevTotalChargedCents'
>): number | null {
  if (summary.prevTotalChargedCents > 0) {
    return Math.round(
      ((summary.totalChargedCents - summary.prevTotalChargedCents) /
        summary.prevTotalChargedCents) *
        100,
    )
  }
  return summary.totalChargedCents > 0 ? 100 : null
}

export function formatDeltaPctLabel(pct: number | null): string {
  if (pct === null) return 'Sem base no mês anterior'
  return `${pct >= 0 ? '+' : ''}${pct}% vs mês anterior`
}

export function billingMethodEntries(
  byMethod: BillingMonthSummary['byMethod'],
): Array<[string, { count: number; cents: number }]> {
  return Object.entries(byMethod).sort((a, b) => b[1].cents - a[1].cents)
}
