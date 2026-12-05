'use client'

import Link from 'next/link'
import { useTransition } from 'react'
import { KlieenLogoLink } from '@/components/brand/KlieenLogo'
import { formatPlanPrice } from '@/lib/plans/catalog'
import type { PlanCatalogEntry } from '@/lib/plans/types'
import { schedulePlanDowngradeAction } from '@/lib/billing/asaas/schedule-downgrade'

type Props = {
  plan: PlanCatalogEntry
  businessId: string
  businessName: string | null
  currentPlanName: string
  accessUntil: string
}

function formatAccessUntil(iso: string): string {
  return new Date(iso).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  })
}

export function CheckoutDowngradeConfirm({
  plan,
  businessId,
  businessName,
  currentPlanName,
  accessUntil,
}: Props) {
  const [isPending, startTransition] = useTransition()
  const untilLabel = formatAccessUntil(accessUntil)

  function handleConfirm() {
    const formData = new FormData()
    formData.set('business_id', businessId)
    formData.set('plan_slug', plan.slug)
    startTransition(async () => {
      await schedulePlanDowngradeAction(formData)
    })
  }

  return (
    <div style={{ minHeight: '100vh', background: '#f5f5f7' }}>
      <header
        style={{
          padding: '16px 24px',
          borderBottom: '1px solid #e8eaed',
          background: '#fff',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <KlieenLogoLink
          href="/settings/plano"
          variant="wordmark"
          className="h-11 w-auto max-h-12 sm:h-12 sm:max-h-14 max-w-[min(100%,280px)]"
          linkClassName="cursor-pointer"
          priority
        />
        <Link
          href="/settings/plano"
          style={{ fontSize: 13, fontWeight: 600, color: '#005061', textDecoration: 'none' }}
        >
          Voltar ao plano
        </Link>
      </header>

      <main style={{ maxWidth: 520, margin: '0 auto', padding: '32px 20px 48px' }}>
        <div
          style={{
            background: '#fff',
            borderRadius: 24,
            padding: '32px 28px',
            boxShadow: '0 20px 60px rgba(0,0,0,0.06)',
          }}
        >
          <p style={{ margin: '0 0 8px', fontSize: 12, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: '#005061' }}>
            Reduzir plano
          </p>
          <h1 style={{ margin: '0 0 12px', fontSize: 26, fontWeight: 800, color: '#191c1f', lineHeight: 1.2 }}>
            Confirmar downgrade para {plan.name}
          </h1>
          {businessName ? (
            <p style={{ margin: '0 0 20px', fontSize: 14, color: '#72787e' }}>
              Negócio: <strong style={{ color: '#191c1f' }}>{businessName}</strong>
            </p>
          ) : null}

          <div
            style={{
              borderRadius: 16,
              border: '1px solid #dbeafe',
              background: '#eff6ff',
              padding: '16px 18px',
              marginBottom: 20,
            }}
          >
            <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6, color: '#1e3a5f' }}>
              Seu plano <strong>{currentPlanName}</strong> continua ativo até{' '}
              <strong>{untilLabel}</strong>.
            </p>
            <p style={{ margin: '12px 0 0', fontSize: 14, lineHeight: 1.6, color: '#1e3a5f' }}>
              A partir daí, sua assinatura passa para o plano <strong>{plan.name}</strong> (
              {formatPlanPrice(plan.priceCents)}/mês).
            </p>
          </div>

          <p style={{ margin: '0 0 24px', fontSize: 13, lineHeight: 1.5, color: '#72787e' }}>
            Sem cobrança agora. A primeira cobrança do plano {plan.name} ocorre na data da renovação.
            Nada do que você já criou será apagado — recursos acima do limite do novo plano ficam em modo
            somente leitura.
          </p>

          <button
            type="button"
            onClick={handleConfirm}
            disabled={isPending}
            style={{
              width: '100%',
              padding: '14px 20px',
              borderRadius: 12,
              border: 'none',
              background: isPending ? '#94a3b8' : '#005061',
              color: '#fff',
              fontSize: 15,
              fontWeight: 700,
              cursor: isPending ? 'wait' : 'pointer',
              marginBottom: 12,
            }}
          >
            {isPending ? 'Agendando…' : `Confirmar downgrade para ${plan.name}`}
          </button>

          <Link
            href={`/planos?businessId=${encodeURIComponent(businessId)}`}
            style={{
              display: 'block',
              textAlign: 'center',
              fontSize: 13,
              fontWeight: 600,
              color: '#72787e',
              textDecoration: 'none',
            }}
          >
            Comparar planos
          </Link>
        </div>
      </main>
    </div>
  )
}
