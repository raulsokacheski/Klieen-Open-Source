import Link from 'next/link'
import { AlertTriangle, ArrowRight } from 'lucide-react'
import type { PlanExpirationNotice } from '@/lib/plans/types'

function formatExpirationDate(iso: string): string {
  return new Date(iso).toLocaleDateString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  })
}

function expirationMessage(notice: PlanExpirationNotice): string {
  const dateLabel = formatExpirationDate(notice.expiresAt)

  if (notice.reason === 'asaas_overdue') {
    if (notice.daysLeft <= 0) {
      return `Pagamento do plano ${notice.planName} em atraso — hoje (${dateLabel}) é o último dia para regularizar antes do downgrade para Grátis.`
    }
    if (notice.daysLeft === 1) {
      return `Pagamento do plano ${notice.planName} em atraso. Regularize até amanhã (${dateLabel}) para manter ficha, WhatsApp e demais benefícios.`
    }
    return `Pagamento do plano ${notice.planName} em atraso. Você tem ${notice.daysLeft} dias (até ${dateLabel}) para regularizar antes de voltar ao Grátis.`
  }

  if (notice.reason === 'asaas_downgrade_scheduled') {
    const targetName = notice.scheduledPlanName ?? 'novo plano'
    if (notice.daysLeft <= 0) {
      return `Downgrade agendado — hoje (${dateLabel}) seu plano passa para ${targetName}.`
    }
    return `Downgrade agendado — o plano ${notice.planName} permanece até ${dateLabel} (${notice.daysLeft} dia${notice.daysLeft === 1 ? '' : 's'}); depois passa para ${targetName}.`
  }

  if (notice.reason === 'asaas_cancelled') {
    if (notice.daysLeft <= 0) {
      return `Assinatura do plano ${notice.planName} cancelada — hoje (${dateLabel}) encerra o acesso aos recursos pagos.`
    }
    return `Assinatura do plano ${notice.planName} cancelada. O acesso pago permanece até ${dateLabel} (${notice.daysLeft} dia${notice.daysLeft === 1 ? '' : 's'}).`
  }

  if (notice.daysLeft <= 0) {
    return `Seu plano ${notice.planName} expira hoje (${dateLabel}).`
  }
  if (notice.daysLeft === 1) {
    return `Seu plano ${notice.planName} expira amanhã (${dateLabel}).`
  }
  return `Seu plano ${notice.planName} expira em ${notice.daysLeft} dias (${dateLabel}). Renove para manter ficha, WhatsApp automático e demais benefícios.`
}

function bannerTitle(notice: PlanExpirationNotice): string {
  if (notice.reason === 'asaas_overdue') return 'Pagamento em atraso'
  if (notice.reason === 'asaas_cancelled') return 'Assinatura cancelada'
  if (notice.reason === 'asaas_downgrade_scheduled') return 'Downgrade agendado'
  return 'Renovação do plano'
}

function ctaLabel(notice: PlanExpirationNotice): string {
  if (notice.reason === 'asaas_overdue') return 'Regularizar pagamento'
  if (notice.reason === 'asaas_cancelled') return 'Assinar novamente'
  if (notice.reason === 'asaas_downgrade_scheduled') return 'Ver meu plano'
  return 'Renovar plano'
}

export function PlanExpirationBanner({ notice }: { notice: PlanExpirationNotice }) {
  const isBillingIssue =
    notice.reason === 'asaas_overdue' || notice.reason === 'asaas_cancelled'
  const isDowngradeScheduled = notice.reason === 'asaas_downgrade_scheduled'

  return (
    <div
      className={[
        'mb-4 flex flex-col gap-3 rounded-2xl border px-4 py-3 sm:flex-row sm:items-center sm:justify-between',
        isBillingIssue
          ? 'border-error/25 bg-error-container/10'
          : isDowngradeScheduled
            ? 'border-amber-500/25 bg-amber-500/8'
            : 'border-amber-500/25 bg-amber-500/8',
      ].join(' ')}
      role="status"
    >
      <div className="flex min-w-0 items-start gap-3">
        <span
          className={[
            'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl',
            isBillingIssue
              ? 'bg-error/15 text-error'
              : 'bg-amber-500/15 text-amber-800 dark:text-amber-300',
          ].join(' ')}
        >
          <AlertTriangle className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-on-surface">{bannerTitle(notice)}</p>
          <p className="text-xs text-on-surface-variant">{expirationMessage(notice)}</p>
        </div>
      </div>
      <Link
        href="/settings/plano"
        className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-primary px-3 py-2 text-xs font-bold text-on-primary transition-opacity hover:opacity-95"
      >
        {ctaLabel(notice)}
        <ArrowRight className="h-3.5 w-3.5" />
      </Link>
    </div>
  )
}
