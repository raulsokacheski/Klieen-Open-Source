import Link from 'next/link'
import { AlertTriangle, CalendarClock, ChevronRight, Receipt, Wallet } from 'lucide-react'
import type { BusinessBillingOverview } from '@/lib/billing/asaas/billing-overview'
import { BillingPaymentHistoryTable } from '@/components/plans/BillingPaymentHistoryTable'
import { CancelPendingPaymentButton } from '@/components/plans/CancelPendingPaymentButton'
import { PlanCancelSubscriptionButton } from '@/components/plans/PlanCancelSubscriptionButton'
import { PlanRevertCancellationButton } from '@/components/plans/PlanRevertCancellationButton'
import { PlanRevertScheduledDowngradeButton } from '@/components/plans/PlanRevertScheduledDowngradeButton'

const SUBSCRIPTION_STATUS_LABELS: Record<string, string> = {
  ACTIVE: 'Ativa',
  INACTIVE: 'Inativa',
  EXPIRED: 'Expirada',
}

const PREVIEW_HISTORY_LIMIT = 3

function formatSubscriptionStatus(status: string | null): string {
  if (!status) return 'Sem assinatura recorrente'
  return SUBSCRIPTION_STATUS_LABELS[status] ?? status
}

type Props = {
  overview: BusinessBillingOverview
  businessId: string
  planName: string
  canCancel: boolean
  /** Se definido, exibe só os N últimos no histórico e link para página completa. */
  historyPreviewLimit?: number
  fullHistoryHref?: string
}

export function PlanBillingPanel({
  overview,
  businessId,
  planName,
  canCancel,
  historyPreviewLimit = PREVIEW_HISTORY_LIMIT,
  fullHistoryHref = `/settings/plano/historico?businessId=${businessId}`,
}: Props) {
  const hasBillingAccount = Boolean(overview.asaasCustomerId)
  const showHistory = hasBillingAccount || overview.payments.length > 0
  const previewPayments =
    historyPreviewLimit > 0
      ? overview.payments.slice(0, historyPreviewLimit)
      : overview.payments
  const hasMoreHistory =
    historyPreviewLimit > 0 && overview.payments.length > historyPreviewLimit
  const cancelablePendingPayment = overview.payments.find((payment) => payment.canCancel) ?? null

  return (
    <div className="mt-4 rounded-xl border border-outline-variant/30 bg-surface-container-lowest/60">
      <div className="flex items-center gap-2 border-b border-outline-variant/25 px-3 py-2.5 sm:px-4">
        <Wallet className="h-4 w-4 shrink-0 text-primary/80" />
        <h3 className="text-sm font-bold text-on-surface">Pagamentos</h3>
      </div>

      <div className="space-y-4 p-3 sm:p-4">
        {overview.overdueAt ? (
          <div className="flex gap-2 rounded-lg border border-error/25 bg-error-container/10 px-3 py-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-error" />
            <p className="text-xs leading-relaxed text-on-surface-variant">
              Pagamento em atraso desde{' '}
              <span className="font-semibold text-on-surface">{overview.overdueAtLabel}</span>.
              Regularize para evitar downgrade automático após o prazo de tolerância.
            </p>
          </div>
        ) : null}

        {overview.scheduledPlanSlug && overview.scheduledPlanName ? (
          <div className="flex flex-col gap-3 rounded-lg border border-amber-500/25 bg-amber-500/8 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex gap-2">
              <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400" />
              <p className="text-xs leading-relaxed text-on-surface-variant">
                Downgrade agendado
                {overview.scheduledPlanChangeLabel
                  ? ` em ${overview.scheduledPlanChangeLabel}`
                  : ''}
                . O plano <span className="font-semibold text-on-surface">{planName}</span> permanece
                ativo
                {overview.expiresAtLabel
                  ? ` até ${overview.expiresAtLabel}; depois passa para ${overview.scheduledPlanName}.`
                  : `; depois passa para ${overview.scheduledPlanName}.`}
              </p>
            </div>
            {overview.canRevertScheduledDowngrade ? (
              <PlanRevertScheduledDowngradeButton
                businessId={businessId}
                currentPlanName={planName}
                targetPlanName={overview.scheduledPlanName}
                expiresAtLabel={overview.expiresAtLabel}
              />
            ) : null}
            <p className="text-[11px] leading-relaxed text-outline sm:max-w-xs">
              Para cancelar a assinatura, primeiro use &quot;Manter plano atual&quot; e depois cancele no painel.
            </p>
          </div>
        ) : null}

        {overview.billingCancelledAt ? (
          <div className="flex flex-col gap-3 rounded-lg border border-amber-500/25 bg-amber-500/8 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex gap-2">
              <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400" />
              <p className="text-xs leading-relaxed text-on-surface-variant">
                Cancelamento solicitado em{' '}
                <span className="font-semibold text-on-surface">{overview.billingCancelledLabel}</span>.
                {overview.expiresAtLabel
                  ? ` Acesso ao plano pago até ${overview.expiresAtLabel}; depois volta ao Grátis.`
                  : ' Não haverá novas cobranças.'}
              </p>
            </div>
            {overview.canRevertCancellation ? (
              <PlanRevertCancellationButton
                businessId={businessId}
                planName={planName}
                expiresAtLabel={overview.expiresAtLabel}
              />
            ) : null}
          </div>
        ) : null}

        {overview.pendingPaymentContext === 'checkout' && overview.pendingResumePlanSlug ? (
          <div className="flex flex-col gap-2 rounded-lg border border-primary/20 bg-primary/[0.04] px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="text-xs text-on-surface-variant">
                Finalize o pagamento para ativar sua assinatura.
              </p>
              {overview.pendingCheckoutHoursLeft !== null ? (
                <p className="mt-1 text-[11px] font-semibold text-primary">
                  {overview.pendingCheckoutHoursLeft > 0
                    ? `Prazo: ${overview.pendingCheckoutHoursLeft} hora${overview.pendingCheckoutHoursLeft === 1 ? '' : 's'} para pagar — depois a cobrança é cancelada automaticamente.`
                    : 'Prazo de 24 horas encerrado — a cobrança será cancelada em instantes. Inicie o checkout novamente se ainda quiser assinar.'}
                </p>
              ) : null}
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {cancelablePendingPayment ? (
                <CancelPendingPaymentButton
                  businessId={businessId}
                  paymentId={cancelablePendingPayment.id}
                  paymentLabel={`${cancelablePendingPayment.valueLabel} — ${cancelablePendingPayment.description?.trim() || 'Assinatura KLIEEN'}`}
                  className="h-8 w-8 rounded-lg border border-outline-variant/30 bg-surface-container-lowest/80"
                />
              ) : null}
              <Link
                href={`/assinar/${overview.pendingResumePlanSlug}`}
                className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg gradient-primary px-3 py-1.5 text-xs font-bold text-on-primary transition hover:brightness-105"
              >
                Continuar pagamento
                <ChevronRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        ) : null}

        {overview.pendingPaymentContext === 'renewal' && overview.pendingResumePlanSlug ? (
          <div className="flex flex-col gap-2 rounded-lg border border-amber-500/25 bg-amber-500/8 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="text-xs text-on-surface-variant">
                Sua renovação está próxima do vencimento. Pague para manter o plano ativo.
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {cancelablePendingPayment ? (
                <CancelPendingPaymentButton
                  businessId={businessId}
                  paymentId={cancelablePendingPayment.id}
                  paymentLabel={`${cancelablePendingPayment.valueLabel} — ${cancelablePendingPayment.description?.trim() || 'Assinatura KLIEEN'}`}
                  className="h-8 w-8 rounded-lg border border-outline-variant/30 bg-surface-container-lowest/80"
                />
              ) : null}
              <Link
                href={`/assinar/${overview.pendingResumePlanSlug}`}
                className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-amber-600/30 bg-amber-500/10 px-3 py-1.5 text-xs font-bold text-amber-900 transition hover:bg-amber-500/15 dark:text-amber-200"
              >
                Pagar renovação
                <ChevronRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        ) : null}

        <div className="grid gap-2 sm:grid-cols-3">
          <div className="rounded-lg border border-outline-variant/25 bg-surface-container-high/30 px-3 py-2">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-outline">Assinatura</p>
            <p className="mt-0.5 text-sm font-semibold text-on-surface">
              {formatSubscriptionStatus(overview.subscriptionStatus)}
            </p>
          </div>
          <div className="rounded-lg border border-outline-variant/25 bg-surface-container-high/30 px-3 py-2">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-outline">Próxima cobrança</p>
            <p className="mt-0.5 text-sm font-semibold text-on-surface">
              {overview.billingCancelledAt
                ? 'Encerrada'
                : (overview.nextDueDateLabel ?? '—')}
            </p>
          </div>
          <div className="rounded-lg border border-outline-variant/25 bg-surface-container-high/30 px-3 py-2">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-outline">Valor mensal</p>
            <p className="mt-0.5 text-sm font-semibold text-on-surface">
              {overview.monthlyValueLabel ?? '—'}
            </p>
          </div>
        </div>

        {canCancel ? (
          <div className="border-t border-outline-variant/20 pt-3">
            <PlanCancelSubscriptionButton businessId={businessId} planName={planName} />
          </div>
        ) : null}

        {!hasBillingAccount ? (
          <div className="rounded-lg border border-dashed border-outline-variant/40 px-3 py-4 text-center">
            <Receipt className="mx-auto h-5 w-5 text-outline" />
            <p className="mt-2 text-xs text-on-surface-variant">
              Este negócio ainda não possui assinatura paga. Escolha um plano para ver cobranças aqui.
            </p>
            <Link
              href={`/planos?businessId=${businessId}`}
              className="mt-3 inline-flex cursor-pointer items-center gap-1 text-xs font-bold text-primary hover:underline"
            >
              Ver planos disponíveis
            </Link>
          </div>
        ) : null}

        {showHistory ? (
          <div>
            <div className="mb-2 flex items-center justify-between gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-outline">
                Histórico de cobranças
              </p>
              {hasMoreHistory ? (
                <Link
                  href={fullHistoryHref}
                  className="inline-flex cursor-pointer items-center gap-0.5 text-[11px] font-bold text-primary hover:underline"
                >
                  Ver tudo
                  <ChevronRight className="h-3.5 w-3.5" />
                </Link>
              ) : null}
            </div>
            <BillingPaymentHistoryTable
              businessId={businessId}
              payments={previewPayments}
              paymentsError={overview.paymentsError}
            />
          </div>
        ) : null}
      </div>
    </div>
  )
}
