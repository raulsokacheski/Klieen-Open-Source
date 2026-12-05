'use client'

import { useState, useTransition } from 'react'
import { formatPlanPrice } from '@/lib/plans/catalog'
import {
  validatePromoCouponForCheckout,
  type PromoCouponPreview,
} from '@/lib/actions/promo-coupons'

export type AppliedCouponState = PromoCouponPreview | null

type Props = {
  planSlug: string
  businessId: string | null
  isLoggedIn: boolean
  applied: AppliedCouponState
  onApplied: (preview: AppliedCouponState) => void
  compact?: boolean
}

export function CheckoutCouponField({
  planSlug,
  businessId,
  isLoggedIn,
  applied,
  onApplied,
  compact = false,
}: Props) {
  const [code, setCode] = useState(applied?.code ?? '')
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  function handleApply() {
    const trimmed = code.trim()
    if (!trimmed) {
      setError('Informe o código do cupom.')
      return
    }

    startTransition(async () => {
      setError(null)
      const result = await validatePromoCouponForCheckout({
        code: trimmed,
        planSlug,
        businessId,
      })

      if (!result.valid) {
        setError(result.error)
        onApplied(null)
        return
      }

      onApplied(result)
    })
  }

  function handleRemove() {
    setCode('')
    setError(null)
    onApplied(null)
  }

  return (
    <div style={{ marginTop: compact ? 10 : 16 }}>
      {applied ? (
        <div
          style={{
            marginBottom: 10,
            padding: '10px 12px',
            borderRadius: 12,
            background: '#f0fdf4',
            border: '1px solid #bbf7d0',
          }}
        >
          <p style={{ margin: 0, fontSize: 12, fontWeight: 700, color: '#166534' }}>
            {applied.benefitLabel}
          </p>
          {applied.freeUntilLabel && !applied.requiresPayment ? (
            <p style={{ margin: '4px 0 0', fontSize: 11, color: '#15803d' }}>
              Plano ativo até {applied.freeUntilLabel} — sem pagamento agora
            </p>
          ) : applied.freeUntilLabel ? (
            <p style={{ margin: '4px 0 0', fontSize: 11, color: '#15803d' }}>
              Primeira cobrança em {applied.freeUntilLabel}
            </p>
          ) : null}
          {applied.checkoutMessage ? (
            <p style={{ margin: '4px 0 0', fontSize: 11, color: '#41484f', lineHeight: 1.4 }}>
              {applied.checkoutMessage}
            </p>
          ) : null}
          <button
            type="button"
            onClick={handleRemove}
            className="cursor-pointer"
            style={{
              marginTop: 8,
              background: 'none',
              border: 'none',
              padding: 0,
              fontSize: 11,
              fontWeight: 700,
              color: '#005061',
            }}
          >
            Remover cupom
          </button>
        </div>
      ) : (
        <div style={{ display: 'flex', gap: 8, marginBottom: 6 }}>
          <input
            type="text"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder="Cupom de desconto"
            disabled={!isLoggedIn || isPending}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                handleApply()
              }
            }}
            className="text-sm"
            style={{
              flex: 1,
              minWidth: 0,
              padding: '10px 12px',
              borderRadius: 10,
              border: '1.5px solid #c1c7ce',
              fontSize: 16,
              background: '#fafafa',
              outline: 'none',
            }}
          />
          <button
            type="button"
            onClick={handleApply}
            disabled={!isLoggedIn || isPending}
            className="cursor-pointer"
            style={{
              flexShrink: 0,
              padding: '10px 14px',
              borderRadius: 10,
              border: 'none',
              background: isLoggedIn ? '#005061' : '#c1c7ce',
              color: '#fff',
              fontWeight: 700,
              fontSize: 13,
            }}
          >
            {isPending ? '…' : 'Aplicar'}
          </button>
        </div>
      )}

      {!isLoggedIn ? (
        <p style={{ margin: 0, fontSize: 11, color: '#72787e' }}>Faça login para aplicar cupom.</p>
      ) : null}

      {error ? (
        <p style={{ margin: '6px 0 0', fontSize: 11, fontWeight: 600, color: '#ba1a1a' }}>{error}</p>
      ) : null}
    </div>
  )
}

export type CheckoutUpgradeProrationDisplay = {
  amountBrl: number
  fromPlanName: string
  daysRemaining: number
  cycleEndLabel: string
  fullMonthlyCents: number
}

function formatBrl(value: number): string {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

export function CheckoutPriceDisplay({
  planPriceCents,
  applied,
  upgradeProration,
  size = 'large',
}: {
  planPriceCents: number
  applied: AppliedCouponState
  upgradeProration?: CheckoutUpgradeProrationDisplay | null
  size?: 'large' | 'compact'
}) {
  if (upgradeProration) {
    return (
      <div>
        <p
          style={{
            margin: 0,
            fontSize: size === 'large' ? 11 : 10,
            fontWeight: 700,
            letterSpacing: '0.06em',
            textTransform: 'uppercase',
            color: '#005061',
          }}
        >
          Pagar hoje
        </p>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 4, flexWrap: 'wrap', marginTop: 4 }}>
          <span
            style={{
              fontSize: size === 'large' ? 32 : 17,
              fontWeight: 800,
              color: '#005061',
              letterSpacing: size === 'large' ? '-1px' : undefined,
            }}
          >
            {formatBrl(upgradeProration.amountBrl)}
          </span>
          <span style={{ fontSize: size === 'large' ? 14 : 11, color: '#72787e' }}>proporcional</span>
        </div>
        <div
          style={{
            marginTop: size === 'large' ? 14 : 10,
            padding: size === 'large' ? '12px 14px' : '10px 12px',
            borderRadius: 12,
            background: '#f0fafb',
            border: '1px solid #b2ebff',
          }}
        >
          <p
            style={{
              margin: 0,
              fontSize: size === 'large' ? 11 : 10,
              fontWeight: 700,
              letterSpacing: '0.04em',
              textTransform: 'uppercase',
              color: '#41484f',
            }}
          >
            Próxima renovação
          </p>
          <p
            style={{
              margin: '4px 0 0',
              fontSize: size === 'large' ? 15 : 13,
              fontWeight: 700,
              color: '#191c1f',
            }}
          >
            {formatPlanPrice(upgradeProration.fullMonthlyCents)}/mês em {upgradeProration.cycleEndLabel}
          </p>
        </div>
        <p
          style={{
            margin: '8px 0 0',
            fontSize: size === 'large' ? 12 : 11,
            lineHeight: 1.45,
            color: '#41484f',
          }}
        >
          Upgrade de {upgradeProration.fromPlanName}: diferença proporcional pelos{' '}
          {upgradeProration.daysRemaining} dia{upgradeProration.daysRemaining === 1 ? '' : 's'} restantes
          do ciclo atual. A mensalidade cheia só entra na data acima — não é cobrada hoje.
        </p>
      </div>
    )
  }

  if (applied && applied.effectivePriceCents < planPriceCents) {
    return (
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, flexWrap: 'wrap' }}>
        <span
          style={{
            fontSize: size === 'large' ? 16 : 13,
            color: '#72787e',
            textDecoration: 'line-through',
            fontWeight: 600,
          }}
        >
          {formatPlanPrice(planPriceCents)}
        </span>
        <span
          style={{
            fontSize: size === 'large' ? 32 : 17,
            fontWeight: 800,
            color: '#166534',
            letterSpacing: size === 'large' ? '-1px' : undefined,
          }}
        >
          {formatPlanPrice(applied.effectivePriceCents)}
        </span>
        <span style={{ fontSize: size === 'large' ? 14 : 11, color: '#72787e' }}>/mês</span>
      </div>
    )
  }

  return (
    <div style={{ display: 'flex', alignItems: 'baseline', gap: 4 }}>
      <span
        style={{
          fontSize: size === 'large' ? 32 : 17,
          fontWeight: 800,
          color: '#191c1f',
          letterSpacing: size === 'large' ? '-1px' : undefined,
        }}
      >
        {formatPlanPrice(planPriceCents)}
      </span>
      <span style={{ fontSize: size === 'large' ? 14 : 11, color: '#72787e' }}>/mês</span>
    </div>
  )
}
