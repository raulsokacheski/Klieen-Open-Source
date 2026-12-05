'use client'

import Link from 'next/link'
import { KlieenLogoLink } from '@/components/brand/KlieenLogo'
import type { PlanCatalogEntry } from '@/lib/plans/types'

type Props = {
  plan: PlanCatalogEntry
  businessId: string
  businessName: string | null
  currentPlanName: string
  scheduledPlanName: string
}

export function CheckoutDowngradeConflict({
  plan,
  businessId,
  businessName,
  currentPlanName,
  scheduledPlanName,
}: Props) {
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
          <p
            style={{
              margin: '0 0 8px',
              fontSize: 12,
              fontWeight: 700,
              letterSpacing: '0.06em',
              textTransform: 'uppercase',
              color: '#b45309',
            }}
          >
            Alteração pendente
          </p>
          <h1 style={{ margin: '0 0 12px', fontSize: 26, fontWeight: 800, color: '#191c1f', lineHeight: 1.2 }}>
            Já existe um downgrade agendado
          </h1>
          {businessName ? (
            <p style={{ margin: '0 0 20px', fontSize: 14, color: '#72787e' }}>
              Negócio: <strong style={{ color: '#191c1f' }}>{businessName}</strong>
            </p>
          ) : null}

          <p style={{ margin: '0 0 16px', fontSize: 14, lineHeight: 1.6, color: '#41484f' }}>
            Você está no plano <strong>{currentPlanName}</strong> e já agendou redução para{' '}
            <strong>{scheduledPlanName}</strong>. Para reduzir para <strong>{plan.name}</strong>, primeiro
            cancele ou conclua a alteração pendente em Configurações → Plano.
          </p>

          <Link
            href="/settings/plano"
            style={{
              display: 'block',
              width: '100%',
              padding: '14px 20px',
              borderRadius: 12,
              border: 'none',
              background: '#005061',
              color: '#fff',
              fontSize: 15,
              fontWeight: 700,
              textAlign: 'center',
              textDecoration: 'none',
              marginBottom: 12,
            }}
          >
            Gerenciar em Configurações → Plano
          </Link>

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
