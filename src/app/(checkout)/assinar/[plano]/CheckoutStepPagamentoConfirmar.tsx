'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import type { PlanCatalogEntry } from '@/lib/plans/types'
import { formatPlanPrice, PLAN_CATALOG } from '@/lib/plans/catalog'
import type { PendingCheckoutPreview } from '@/lib/billing/asaas/checkout-guard'
import { KLIEEN_BILLING_INVOICE_NOTICE } from '@/lib/billing/klieen-billing-disclosure'
import { validateCardExpiry } from '@/lib/billing/card-expiry'
import type { AppliedCouponState } from './CheckoutCouponField'
import {
  CreditCardVisual,
  formatEnderecoResumo,
  maskCardExpiry,
  maskCardNumber,
  type DadosForm,
  type EnderecoForm,
  type PagamentoForm,
} from './checkout-shared'

type Props = {
  plan: PlanCatalogEntry
  businessName: string | null
  dados: DadosForm
  endereco: EnderecoForm
  form: PagamentoForm
  accountEmail: string | null
  pendingCheckout: PendingCheckoutPreview | null
  pendingIsUpgrade: boolean
  confirmReplacePending: boolean
  onConfirmReplaceChange: (value: boolean) => void
  onChange: (f: Partial<PagamentoForm>) => void
  onBack: () => void
  onSubmit: () => void
  submitting: boolean
  isLoggedIn: boolean
  appliedCoupon: AppliedCouponState
  isFreeActivation: boolean
}

export function CheckoutStepPagamentoConfirmar({
  plan,
  businessName,
  dados,
  endereco,
  form,
  accountEmail,
  pendingCheckout,
  pendingIsUpgrade,
  confirmReplacePending,
  onConfirmReplaceChange,
  onChange,
  onBack,
  onSubmit,
  submitting,
  isLoggedIn,
  appliedCoupon,
  isFreeActivation,
}: Props) {
  const [cvvFocused, setCvvFocused] = useState(false)
  const [errors, setErrors] = useState<Partial<Record<string, string>>>({})
  const [termos, setTermos] = useState(true)
  const [detailsOpen, setDetailsOpen] = useState(false)
  const cardFieldsRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (form.method !== 'CREDIT_CARD' || isFreeActivation) return
    const id = window.requestAnimationFrame(() => {
      cardFieldsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    })
    return () => window.cancelAnimationFrame(id)
  }, [form.method, isFreeActivation])

  const rowStyle: React.CSSProperties = {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    padding: '10px 0',
    borderBottom: '1px solid #eee',
    gap: 12,
  }
  const summaryLabelStyle: React.CSSProperties = { fontSize: 13, color: '#72787e', flexShrink: 0 }
  const summaryValueStyle: React.CSSProperties = {
    fontSize: 13,
    fontWeight: 600,
    color: '#191c1f',
    textAlign: 'right',
  }
  const paymentLabel =
    form.method === 'PIX'
      ? 'Pix (mensal)'
      : `Cartão •••• ${form.cardNumber.replace(/\D/g, '').slice(-4) || '****'}`

  function validateAndSubmit() {
    const e: typeof errors = {}
    if (!isFreeActivation && form.method === 'CREDIT_CARD') {
      if (form.cardNumber.replace(/\D/g, '').length < 16) e.cardNumber = 'Número inválido'
      if (!form.cardName.trim()) e.cardName = 'Informe o nome do titular'
      const expiryCheck = validateCardExpiry(form.cardExpiry)
      if ('error' in expiryCheck) e.cardExpiry = expiryCheck.error
      if (form.cardCvv.length < 3) e.cardCvv = 'CVV inválido'
    }
    setErrors(e)
    if (Object.keys(e).length === 0) onSubmit()
  }

  const inputStyle: React.CSSProperties = {
    width: '100%',
    padding: '12px 14px',
    border: '1.5px solid #c1c7ce',
    borderRadius: 10,
    fontSize: 16,
    color: '#191c1f',
    background: '#fafafa',
    boxSizing: 'border-box',
    outline: 'none',
  }
  const labelStyle: React.CSSProperties = {
    display: 'block',
    marginBottom: 5,
    fontSize: 13,
    fontWeight: 600,
    color: '#41484f',
  }

  return (
    <div
      style={{
        background: '#fff',
        borderRadius: 24,
        padding: 30,
        border: '1px solid #eee',
        boxShadow: '0 10px 40px rgba(0,0,0,0.02)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 24 }}>
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="#005061"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <rect x="1" y="4" width="22" height="16" rx="2" ry="2" />
          <line x1="1" y1="10" x2="23" y2="10" />
        </svg>
        <div>
          <p
            style={{
              margin: 0,
              fontSize: 11,
              fontWeight: 700,
              letterSpacing: 0.6,
              textTransform: 'uppercase',
              color: '#72787e',
            }}
          >
            Etapa 3
          </p>
          <h2 style={{ fontSize: 18, fontWeight: 700, color: '#191c1f', margin: 0 }}>
            {isFreeActivation ? 'Confirmar ativação' : 'Pagamento e confirmação'}
          </h2>
        </div>
      </div>

      {!isFreeActivation ? (
        <>
          <div
            onClick={() => onChange({ method: 'PIX' })}
            style={{
              border: `2px solid ${form.method === 'PIX' ? '#005061' : '#eee'}`,
              borderRadius: 14,
              padding: '16px 18px',
              marginBottom: 12,
              cursor: 'pointer',
              background: form.method === 'PIX' ? '#f0fafb' : '#fff',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div
                  style={{
                    width: 20,
                    height: 20,
                    borderRadius: '50%',
                    border: `2px solid ${form.method === 'PIX' ? '#005061' : '#c1c7ce'}`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {form.method === 'PIX' ? (
                    <div style={{ width: 10, height: 10, borderRadius: '50%', background: '#005061' }} />
                  ) : null}
                </div>
                <div>
                  <span style={{ fontWeight: 700, fontSize: 15, color: '#191c1f' }}>Pix</span>
                  <p style={{ margin: '2px 0 0', fontSize: 13, color: '#72787e' }}>
                    Pague com Pix no vencimento mensal
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div
            style={{
              border: `2px solid ${form.method === 'CREDIT_CARD' ? '#005061' : '#eee'}`,
              borderRadius: 14,
              background: form.method === 'CREDIT_CARD' ? '#f0fafb' : '#fff',
              marginBottom: 20,
            }}
          >
            <div
              onClick={() => onChange({ method: 'CREDIT_CARD' })}
              style={{ padding: '16px 18px', display: 'flex', alignItems: 'center', gap: 12, cursor: 'pointer' }}
            >
              <div
                style={{
                  width: 20,
                  height: 20,
                  borderRadius: '50%',
                  border: `2px solid ${form.method === 'CREDIT_CARD' ? '#005061' : '#c1c7ce'}`,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {form.method === 'CREDIT_CARD' ? (
                  <div style={{ width: 10, height: 10, borderRadius: '50%', background: '#005061' }} />
                ) : null}
              </div>
              <div>
                <span style={{ fontWeight: 700, fontSize: 15, color: '#191c1f' }}>Cartão de crédito</span>
                <p style={{ margin: '2px 0 0', fontSize: 13, color: '#72787e' }}>
                  Visa, Mastercard · cobrança automática mensal
                </p>
              </div>
            </div>

            {form.method === 'CREDIT_CARD' ? (
              <div ref={cardFieldsRef} style={{ padding: '0 18px 20px', borderTop: '1px solid #e8e8ed' }}>
                <div style={{ paddingTop: 20 }}>
                  <CreditCardVisual
                    number={form.cardNumber}
                    name={form.cardName}
                    expiry={form.cardExpiry}
                    cvv={form.cardCvv}
                    flipped={cvvFocused}
                  />
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    <div>
                      <label style={labelStyle}>Número do cartão</label>
                      <input
                        style={{ ...inputStyle, ...(errors.cardNumber ? { borderColor: '#ba1a1a' } : {}) }}
                        placeholder="0000 0000 0000 0000"
                        value={form.cardNumber}
                        inputMode="numeric"
                        onChange={(e) => onChange({ cardNumber: maskCardNumber(e.target.value) })}
                      />
                      {errors.cardNumber ? (
                        <p style={{ marginTop: 4, fontSize: 12, color: '#ba1a1a' }}>{errors.cardNumber}</p>
                      ) : null}
                    </div>
                    <div>
                      <label style={labelStyle}>Nome do titular</label>
                      <input
                        style={{ ...inputStyle, ...(errors.cardName ? { borderColor: '#ba1a1a' } : {}) }}
                        placeholder="Como está no cartão"
                        value={form.cardName}
                        onChange={(e) => onChange({ cardName: e.target.value.toUpperCase() })}
                      />
                      {errors.cardName ? (
                        <p style={{ marginTop: 4, fontSize: 12, color: '#ba1a1a' }}>{errors.cardName}</p>
                      ) : null}
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                      <div>
                        <label style={labelStyle}>Validade</label>
                        <input
                          style={{ ...inputStyle, ...(errors.cardExpiry ? { borderColor: '#ba1a1a' } : {}) }}
                          placeholder="MM/AA"
                          value={form.cardExpiry}
                          inputMode="numeric"
                          onChange={(e) => onChange({ cardExpiry: maskCardExpiry(e.target.value) })}
                        />
                        {errors.cardExpiry ? (
                          <p style={{ marginTop: 4, fontSize: 12, color: '#ba1a1a' }}>{errors.cardExpiry}</p>
                        ) : null}
                      </div>
                      <div>
                        <label style={labelStyle}>CVV</label>
                        <input
                          style={{ ...inputStyle, ...(errors.cardCvv ? { borderColor: '#ba1a1a' } : {}) }}
                          placeholder="•••"
                          value={form.cardCvv}
                          inputMode="numeric"
                          maxLength={4}
                          onChange={(e) =>
                            onChange({ cardCvv: e.target.value.replace(/\D/g, '').slice(0, 4) })
                          }
                          onFocus={() => setCvvFocused(true)}
                          onBlur={() => setCvvFocused(false)}
                        />
                        {errors.cardCvv ? (
                          <p style={{ marginTop: 4, fontSize: 12, color: '#ba1a1a' }}>{errors.cardCvv}</p>
                        ) : null}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        </>
      ) : null}

      <details
        open={detailsOpen}
        onToggle={(e) => setDetailsOpen(e.currentTarget.open)}
        style={{
          marginBottom: 20,
          borderRadius: 14,
          border: '1px solid #e8e8ed',
          background: '#fafafa',
          overflow: 'hidden',
        }}
      >
        <summary
          style={{
            padding: '14px 16px',
            cursor: 'pointer',
            fontSize: 14,
            fontWeight: 700,
            color: '#191c1f',
            listStyle: 'none',
          }}
        >
          Ver detalhes do pedido
        </summary>
        <div style={{ padding: '0 16px 16px', borderTop: '1px solid #e8e8ed' }}>
          <p style={{ margin: '14px 0 12px', fontSize: 13, color: '#41484f', lineHeight: 1.55 }}>
            {KLIEEN_BILLING_INVOICE_NOTICE}
          </p>
          <div style={{ background: '#fff', borderRadius: 12, padding: '4px 14px', marginBottom: 12 }}>
            {businessName ? (
              <div style={rowStyle}>
                <span style={summaryLabelStyle}>Negócio</span>
                <span style={summaryValueStyle}>{businessName}</span>
              </div>
            ) : null}
            <div style={rowStyle}>
              <span style={summaryLabelStyle}>Plano</span>
              <span style={summaryValueStyle}>{plan.name}</span>
            </div>
            <div style={{ ...rowStyle, borderBottom: 'none' }}>
              <span style={summaryLabelStyle}>Cobrança</span>
              <span style={summaryValueStyle}>
                {appliedCoupon && appliedCoupon.effectivePriceCents < plan.priceCents
                  ? formatPlanPrice(appliedCoupon.effectivePriceCents)
                  : formatPlanPrice(plan.priceCents)}
                /mês
              </span>
            </div>
          </div>
          <div style={{ background: '#fff', borderRadius: 12, padding: '4px 14px', marginBottom: 12 }}>
            <div style={rowStyle}>
              <span style={summaryLabelStyle}>Nome</span>
              <span style={summaryValueStyle}>{dados.nome}</span>
            </div>
            <div style={rowStyle}>
              <span style={summaryLabelStyle}>CPF</span>
              <span style={summaryValueStyle}>{dados.cpf}</span>
            </div>
            <div style={rowStyle}>
              <span style={summaryLabelStyle}>E-mail</span>
              <span style={{ ...summaryValueStyle, wordBreak: 'break-all' }}>{accountEmail || '—'}</span>
            </div>
            <div style={{ ...rowStyle, borderBottom: 'none' }}>
              <span style={summaryLabelStyle}>Celular</span>
              <span style={summaryValueStyle}>{dados.telefone}</span>
            </div>
          </div>
          <div style={{ background: '#fff', borderRadius: 12, padding: '4px 14px', marginBottom: isFreeActivation ? 0 : 12 }}>
            <div style={{ ...rowStyle, borderBottom: 'none', flexDirection: 'column', alignItems: 'stretch' }}>
              <span style={summaryLabelStyle}>Endereço de cobrança</span>
              <span style={{ ...summaryValueStyle, textAlign: 'left', fontWeight: 500, lineHeight: 1.5 }}>
                {formatEnderecoResumo(endereco)}
              </span>
            </div>
          </div>
          {!isFreeActivation ? (
            <div style={{ background: '#fff', borderRadius: 12, padding: '4px 14px' }}>
              <div style={{ ...rowStyle, borderBottom: 'none' }}>
                <span style={summaryLabelStyle}>Pagamento</span>
                <span style={summaryValueStyle}>{paymentLabel}</span>
              </div>
            </div>
          ) : null}
        </div>
      </details>

      {isFreeActivation ? (
        <div
          style={{
            background: '#f0fdf4',
            borderRadius: 16,
            padding: '14px 16px',
            marginBottom: 20,
            border: '1px solid #bbf7d0',
          }}
        >
          <p style={{ margin: 0, fontSize: 13, fontWeight: 700, color: '#166534' }}>{appliedCoupon?.benefitLabel}</p>
          <p style={{ margin: '6px 0 0', fontSize: 12, color: '#15803d', lineHeight: 1.5 }}>
            Nenhum pagamento será feito agora. Ao confirmar, o plano é liberado na hora.
          </p>
        </div>
      ) : null}

      {!isFreeActivation &&
      pendingCheckout &&
      (pendingCheckout.pendingPlanSlug !== plan.slug || pendingCheckout.paymentMethod !== form.method) ? (
        pendingIsUpgrade ? (
          <div
            style={{
              marginBottom: 20,
              padding: '12px 14px',
              borderRadius: 14,
              background: '#f0fafb',
              border: '1px solid #b2ebff',
            }}
          >
            <p style={{ margin: 0, fontSize: 13, color: '#41484f', lineHeight: 1.5 }}>
              Ao confirmar, o pagamento pendente do plano{' '}
              <strong>{PLAN_CATALOG[pendingCheckout.pendingPlanSlug].name}</strong> será cancelado automaticamente.
            </p>
          </div>
        ) : (
          <div
            style={{
              marginBottom: 20,
              padding: '12px 14px',
              borderRadius: 14,
              background: '#fff8e6',
              border: '1px solid #fde68a',
            }}
          >
            <p style={{ margin: 0, fontSize: 13, color: '#6d3d00', lineHeight: 1.5 }}>
              Você já tem um pagamento pendente. Ao confirmar, a cobrança anterior será cancelada.
            </p>
            <label
              onClick={(e) => {
                e.preventDefault()
                onConfirmReplaceChange(!confirmReplacePending)
              }}
              style={{ display: 'flex', alignItems: 'flex-start', gap: 10, cursor: 'pointer', marginTop: 12 }}
            >
              <div
                style={{
                  width: 20,
                  height: 20,
                  borderRadius: 6,
                  border: `2px solid ${confirmReplacePending ? '#005061' : '#c1c7ce'}`,
                  background: confirmReplacePending ? '#005061' : '#fff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                  marginTop: 1,
                }}
              >
                {confirmReplacePending ? (
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3">
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                ) : null}
              </div>
              <span style={{ fontSize: 13, color: '#41484f', lineHeight: 1.5 }}>
                Confirmo o cancelamento da cobrança pendente anterior e a criação de uma nova cobrança.
              </span>
            </label>
          </div>
        )
      ) : null}

      <label
        onClick={(e) => {
          e.preventDefault()
          setTermos((t) => !t)
        }}
        style={{ display: 'flex', alignItems: 'flex-start', gap: 10, cursor: 'pointer', marginBottom: 24 }}
      >
        <div
          style={{
            width: 20,
            height: 20,
            borderRadius: 6,
            border: `2px solid ${termos ? '#005061' : '#c1c7ce'}`,
            background: termos ? '#005061' : '#fff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
            marginTop: 1,
          }}
        >
          {termos ? (
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3">
              <polyline points="20 6 9 17 4 12" />
            </svg>
          ) : null}
        </div>
        <span style={{ fontSize: 13, color: '#41484f', lineHeight: 1.5 }}>
          Li e concordo com os{' '}
          <Link href="/termos-de-uso" target="_blank" onClick={(e) => e.stopPropagation()} style={{ color: '#005061', fontWeight: 600 }}>
            Termos de Uso
          </Link>{' '}
          e a{' '}
          <Link href="/politica-de-privacidade" target="_blank" onClick={(e) => e.stopPropagation()} style={{ color: '#005061', fontWeight: 600 }}>
            Política de Privacidade
          </Link>{' '}
          do KLIEEN.
        </span>
      </label>

      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          gap: 12,
          paddingTop: 4,
          borderTop: '1px solid #e8e8ed',
        }}
      >
        <button
          type="button"
          onClick={onBack}
          disabled={submitting}
          style={{
            padding: '14px 20px',
            borderRadius: 12,
            border: '1px solid #c1c7ce',
            background: 'transparent',
            color: '#191c1f',
            fontSize: 15,
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          Voltar
        </button>
        <button
          type="button"
          onClick={validateAndSubmit}
          disabled={!termos || submitting || !isLoggedIn}
          style={{
            flex: 1,
            padding: '16px 20px',
            border: 'none',
            borderRadius: 14,
            fontSize: 15,
            fontWeight: 700,
            color: !termos || submitting || !isLoggedIn ? '#aaa' : '#fff',
            background:
              !termos || submitting || !isLoggedIn
                ? '#eee'
                : 'linear-gradient(135deg, #005061 0%, #18697d 60%, #3f665c 100%)',
            cursor: !termos || submitting || !isLoggedIn ? 'not-allowed' : 'pointer',
          }}
        >
          {submitting ? 'Processando…' : isFreeActivation ? 'Ativar período grátis' : 'Iniciar assinatura'}
        </button>
      </div>
    </div>
  )
}
