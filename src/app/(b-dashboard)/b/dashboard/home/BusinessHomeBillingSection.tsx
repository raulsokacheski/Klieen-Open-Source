import type { BillingMonthSummary } from '@/lib/actions/billing-analytics'
import { BillingReportsTeaser } from '@/components/dashboard/billing/BillingReportsTeaser'

export function BusinessHomeBillingSection({ summary }: { summary: BillingMonthSummary }) {
  return (
    <BillingReportsTeaser
      summary={summary}
      financeiroHref={`/b/dashboard/financeiro?ym=${encodeURIComponent(summary.monthYm)}`}
    />
  )
}
