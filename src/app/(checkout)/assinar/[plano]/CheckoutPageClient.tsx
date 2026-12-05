'use client'

import Link from 'next/link'
import { useState, useRef, useEffect } from 'react'
import { KlieenLogoLink } from '@/components/brand/KlieenLogo'
import type { PlanCatalogEntry } from '@/lib/plans/types'
import type { PlanMarketingContent } from '@/lib/plans/plan-marketing'
import { formatPlanPrice, isPlanUpgrade, PLAN_CATALOG } from '@/lib/plans/catalog'
import { submitTransparentPlanCheckout, continuePendingPlanCheckout, submitFreeMonthsCouponActivation } from '@/lib/billing/asaas/transparent-checkout'
import type { PendingCheckoutPreview } from '@/lib/billing/asaas/checkout-guard'
import { lookupCEP } from '@/lib/actions/business'
import {
  CheckoutCouponField,
  CheckoutPriceDisplay,
  type AppliedCouponState,
  type CheckoutUpgradeProrationDisplay,
} from './CheckoutCouponField'
import { validateAsaasBillingMobilePhone } from '@/lib/phone/validate-asaas-billing-phone'
import { CheckoutStepPagamentoConfirmar } from './CheckoutStepPagamentoConfirmar'
import { CheckoutSubmitErrorBanner, type CheckoutSubmitError } from './CheckoutSubmitErrorBanner'
import {
  paymentMethodLabel,
  type DadosForm,
  type EnderecoForm,
  type PagamentoForm,
  type Step,
} from './checkout-shared'

type CheckoutPixData = {
  encodedImage: string
  payload: string
  expirationDate: string | null
}

/* ─── Types ──────────────────────────────────────────────── */

interface Props {
  plan: PlanCatalogEntry
  marketing: PlanMarketingContent
  businessId: string | null
  pendingCheckout: PendingCheckoutPreview | null
  userEmail: string | null
  userName: string | null
  accountPhone: string | null
  isLoggedIn: boolean
  businessName: string | null
  addressPrefill: {
    cep: string
    rua: string
    numero: string
    complemento: string
    bairro: string
    cidade: string
    estado: string
  }
  loginNextPath: string
  upgradeProration?: CheckoutUpgradeProrationDisplay | null
  isDowngradeIntent?: boolean
}

/* ─── Helpers ─────────────────────────────────────────────── */

function maskCpf(raw: string) {
  const d = raw.replace(/\D/g, '').slice(0, 11)
  if (d.length <= 3) return d
  if (d.length <= 6) return `${d.slice(0, 3)}.${d.slice(3)}`
  if (d.length <= 9) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}`
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`
}

function maskPhone(raw: string) {
  const d = raw.replace(/\D/g, '').slice(0, 11)
  if (d.length <= 2) return d
  if (d.length <= 7) return `(${d.slice(0, 2)}) ${d.slice(2)}`
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`
}

function maskCep(raw: string) {
  const d = raw.replace(/\D/g, '').slice(0, 8)
  if (d.length <= 5) return d
  return `${d.slice(0, 5)}-${d.slice(5)}`
}

const UF_OPTIONS = [
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR',
  'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO',
] as const

const CHECKOUT_FIELD_STYLE: React.CSSProperties = {
  width: '100%', padding: '13px 14px', border: '1.5px solid #c1c7ce', borderRadius: 12,
  fontSize: 16, color: '#191c1f', background: '#fafafa', boxSizing: 'border-box',
  transition: 'border-color 0.2s, box-shadow 0.2s', outline: 'none',
}

const CHECKOUT_LABEL_STYLE: React.CSSProperties = {
  display: 'block', marginBottom: 6, fontSize: 13, fontWeight: 600, color: '#41484f',
}

function focusField(e: React.FocusEvent<HTMLInputElement | HTMLSelectElement>) {
  e.target.style.borderColor = '#005061'
  e.target.style.boxShadow = '0 0 0 3px rgba(0,80,97,0.1)'
  e.target.style.background = '#fff'
}

function blurField(e: React.FocusEvent<HTMLInputElement | HTMLSelectElement>, hasError: boolean) {
  e.target.style.borderColor = hasError ? '#ba1a1a' : '#c1c7ce'
  e.target.style.boxShadow = ''
  e.target.style.background = '#fafafa'
}

const PLAN_BADGE: Record<string, { label: string; color: string; bg: string }> = {
  pro: { label: 'RECOMENDADO', color: '#005061', bg: '#b2ebff' },
  clinica: { label: 'PARA CLÍNICAS', color: '#3f665c', bg: '#bee8dc' },
  apoiador: { label: 'APOIADOR', color: '#6d3d00', bg: '#fde68a' },
  basico: { label: 'BÁSICO', color: '#41484f', bg: '#eceef1' },
}

/* ─── Step Indicator ──────────────────────────────────────── */

const STEPS: { label: string; icon: (active: boolean, done: boolean) => React.ReactNode }[] = [
  {
    label: 'Seus dados',
    icon: (active, done) =>
      done ? (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#32bcad" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg>
      ) : (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={active ? '#fff' : '#888'} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
      ),
  },
  {
    label: 'Endereço',
    icon: (active, done) =>
      done ? (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#32bcad" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg>
      ) : (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={active ? '#fff' : '#888'} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>
      ),
  },
  {
    label: 'Pagamento',
    icon: (active, done) =>
      done ? (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#32bcad" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg>
      ) : (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={active ? '#fff' : '#888'} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="1" y="4" width="22" height="16" rx="2" ry="2"/><line x1="1" y1="10" x2="23" y2="10"/></svg>
      ),
  },
]

function StepIndicator({ current }: { current: Step }) {
  return (
    <>
      <style>{`
        .ks-step-label { display: none; }
        @media (min-width: 480px) { .ks-step-label { display: inline; } }
      `}</style>
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 6, margin: '20px auto', maxWidth: 720, padding: '0 16px' }}>
        {STEPS.map((s, i) => {
          const stepNum = (i + 1) as Step
          const active = stepNum === current
          const done = stepNum < current
          return (
            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 6, flex: i < STEPS.length - 1 ? '1' : 'none' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 7, color: done ? '#32bcad' : active ? '#191c1f' : '#aaa', fontWeight: 700, fontSize: 11, textTransform: 'uppercase', letterSpacing: 0.8, flexShrink: 0 }}>
                <div style={{
                  width: 32, height: 32, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
                  border: done ? '2px solid #32bcad' : active ? '2px solid #191c1f' : '2px solid #ddd',
                  background: active ? '#191c1f' : '#fff',
                  boxShadow: active ? '0 4px 10px rgba(0,0,0,0.1)' : 'none',
                  transition: 'all 0.25s', flexShrink: 0,
                }}>
                  {s.icon(active, done)}
                </div>
                <span className="ks-step-label">{s.label}</span>
              </div>
              {i < STEPS.length - 1 && (
                <div style={{ flex: 1, height: 2, background: done ? '#32bcad' : '#ddd', borderRadius: 2, transition: 'background 0.3s', minWidth: 16 }} />
              )}
            </div>
          )
        })}
      </div>
    </>
  )
}

/* ─── Plan Sidebar ────────────────────────────────────────── */

function PlanSidebar({
  plan,
  marketing,
  businessId,
  businessName,
  isLoggedIn,
  appliedCoupon,
  onCouponApplied,
  upgradeProration,
}: {
  plan: PlanCatalogEntry
  marketing: PlanMarketingContent
  businessId: string | null
  businessName: string | null
  isLoggedIn: boolean
  appliedCoupon: AppliedCouponState
  onCouponApplied: (preview: AppliedCouponState) => void
  upgradeProration?: CheckoutUpgradeProrationDisplay | null
}) {
  const badge = PLAN_BADGE[plan.slug]

  return (
    <aside style={{ background: '#fff', borderRadius: 24, padding: '28px 24px', border: '1px solid #eee', boxShadow: '0 10px 40px rgba(0,0,0,0.03)', position: 'sticky', top: 24 }}>
      <div style={{ marginBottom: 20 }}>
        {businessName ? (
          <p style={{ margin: '0 0 12px', padding: '10px 12px', borderRadius: 12, background: '#f0fafb', border: '1px solid #b2ebff', fontSize: 12, lineHeight: 1.5, color: '#41484f' }}>
            Assinatura para{' '}
            <strong style={{ color: '#005061' }}>{businessName}</strong>
          </p>
        ) : null}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
          <span style={{ fontSize: 20, fontWeight: 800, color: '#191c1f' }}>{plan.name}</span>
          {badge && (
            <span style={{ fontSize: 10, fontWeight: 700, background: badge.bg, color: badge.color, padding: '2px 8px', borderRadius: 20, letterSpacing: 0.5 }}>
              {badge.label}
            </span>
          )}
        </div>
        <CheckoutPriceDisplay
          planPriceCents={plan.priceCents}
          applied={appliedCoupon}
          upgradeProration={upgradeProration}
          size="large"
        />
        {!upgradeProration ? (
        <CheckoutCouponField
          planSlug={plan.slug}
          businessId={businessId}
          isLoggedIn={isLoggedIn}
          applied={appliedCoupon}
          onApplied={onCouponApplied}
        />
        ) : null}
        <p style={{ fontSize: 13, color: '#72787e', marginTop: 4, lineHeight: 1.4 }}>{plan.description}</p>
      </div>

      <div style={{ borderTop: '1px solid #eee', paddingTop: 16 }}>
        <p style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 1, color: '#72787e', marginBottom: 12 }}>Incluso</p>
        <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
          {marketing.includes.slice(0, 8).map((item, i) => (
            <li key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: 13, color: '#41484f' }}>
              <svg style={{ flexShrink: 0, marginTop: 2 }} width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#32bcad" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg>
              {item}
            </li>
          ))}
        </ul>
      </div>

      <div style={{ marginTop: 20, padding: '12px 14px', background: '#f0fdf4', borderRadius: 12, border: '1px solid #bbf7d0', display: 'flex', alignItems: 'flex-start', gap: 8 }}>
        <svg style={{ flexShrink: 0, marginTop: 1 }} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#166534" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
        <p style={{ fontSize: 12, color: '#166534', lineHeight: 1.4, margin: 0 }}>
          Assinatura mensal · cancele a qualquer momento pelo painel.
        </p>
      </div>
    </aside>
  )
}

/* ─── Step 1: Dados pessoais ──────────────────────────────── */

function StepDados({
  form,
  accountEmail,
  telefoneHint,
  onChange,
  onNext,
}: {
  form: DadosForm
  accountEmail: string | null
  telefoneHint?: string | null
  onChange: (f: Partial<DadosForm>) => void
  onNext: () => void
}) {
  const [errors, setErrors] = useState<Partial<Record<keyof DadosForm, string>>>({})
  const telefoneError = errors.telefone || telefoneHint || null

  function validate() {
    const e: typeof errors = {}
    if (!form.nome.trim()) e.nome = 'Informe seu nome completo'
    if (form.cpf.replace(/\D/g, '').length < 11) e.cpf = 'CPF inválido'
    const phoneCheck = validateAsaasBillingMobilePhone(form.telefone)
    if ('error' in phoneCheck) e.telefone = phoneCheck.error
    setErrors(e)
    return Object.keys(e).length === 0
  }

  function handleNext() {
    if (validate()) onNext()
  }

  const fieldStyle = CHECKOUT_FIELD_STYLE
  const labelStyle = CHECKOUT_LABEL_STYLE
  const telefoneLabelStyle: React.CSSProperties = telefoneError
    ? { ...labelStyle, color: '#ba1a1a' }
    : labelStyle

  return (
    <div style={{ background: '#fff', borderRadius: 24, padding: 30, border: '1px solid #eee', boxShadow: '0 10px 40px rgba(0,0,0,0.02)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 24 }}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#005061" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
        <div>
          <p style={{ margin: 0, fontSize: 11, fontWeight: 700, letterSpacing: 0.6, textTransform: 'uppercase', color: '#72787e' }}>Etapa 1</p>
          <h2 style={{ fontSize: 18, fontWeight: 700, color: '#191c1f', margin: 0 }}>Seus dados</h2>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div>
          <label style={labelStyle}>Nome completo</label>
          <input
            style={{ ...fieldStyle, ...(errors.nome ? { borderColor: '#ba1a1a', boxShadow: '0 0 0 2px rgba(186,26,26,0.12)' } : {}) }}
            placeholder="Como aparece no documento"
            value={form.nome}
            onChange={e => onChange({ nome: e.target.value })}
            onFocus={e => (e.target.style.borderColor = '#005061', e.target.style.boxShadow = '0 0 0 3px rgba(0,80,97,0.1)', e.target.style.background = '#fff')}
            onBlur={e => (e.target.style.borderColor = errors.nome ? '#ba1a1a' : '#c1c7ce', e.target.style.boxShadow = '', e.target.style.background = '#fafafa')}
          />
          {errors.nome && <p style={{ marginTop: 5, fontSize: 12, color: '#ba1a1a' }}>{errors.nome}</p>}
        </div>

        <div>
          <label style={labelStyle}>CPF</label>
          <input
            style={{ ...fieldStyle, ...(errors.cpf ? { borderColor: '#ba1a1a', boxShadow: '0 0 0 2px rgba(186,26,26,0.12)' } : {}) }}
            placeholder="000.000.000-00"
            value={form.cpf}
            onChange={e => onChange({ cpf: maskCpf(e.target.value) })}
            inputMode="numeric"
            onFocus={e => (e.target.style.borderColor = '#005061', e.target.style.boxShadow = '0 0 0 3px rgba(0,80,97,0.1)', e.target.style.background = '#fff')}
            onBlur={e => (e.target.style.borderColor = errors.cpf ? '#ba1a1a' : '#c1c7ce', e.target.style.boxShadow = '', e.target.style.background = '#fafafa')}
          />
          {errors.cpf && <p style={{ marginTop: 5, fontSize: 12, color: '#ba1a1a' }}>{errors.cpf}</p>}
        </div>

        <div>
          <label style={labelStyle}>E-mail</label>
          <input
            type="email"
            readOnly
            tabIndex={-1}
            style={{
              ...fieldStyle,
              background: '#f0f1f3',
              color: '#41484f',
              cursor: 'default',
            }}
            value={accountEmail ?? ''}
            aria-readonly="true"
          />
        </div>

        <div>
          <label style={telefoneLabelStyle} htmlFor="checkout-telefone-cobranca">
            Celular para cobrança
          </label>
          <input
            id="checkout-telefone-cobranca"
            aria-invalid={Boolean(telefoneError)}
            aria-describedby={telefoneError ? 'checkout-telefone-cobranca-error' : undefined}
            style={{ ...fieldStyle, ...(telefoneError ? { borderColor: '#ba1a1a', boxShadow: '0 0 0 2px rgba(186,26,26,0.12)' } : {}) }}
            placeholder="(11) 91234-5678"
            value={form.telefone}
            onChange={e => onChange({ telefone: maskPhone(e.target.value) })}
            inputMode="tel"
            onFocus={e => (e.target.style.borderColor = telefoneError ? '#ba1a1a' : '#005061', e.target.style.boxShadow = telefoneError ? '0 0 0 2px rgba(186,26,26,0.12)' : '0 0 0 3px rgba(0,80,97,0.1)', e.target.style.background = '#fff')}
            onBlur={e => (e.target.style.borderColor = telefoneError ? '#ba1a1a' : '#c1c7ce', e.target.style.boxShadow = telefoneError ? '0 0 0 2px rgba(186,26,26,0.12)' : '', e.target.style.background = '#fafafa')}
          />
          {telefoneError ? (
            <p id="checkout-telefone-cobranca-error" style={{ marginTop: 5, fontSize: 12, color: '#ba1a1a', lineHeight: 1.45 }}>
              {telefoneError}
            </p>
          ) : null}
        </div>
      </div>

      <div style={{ marginTop: 28, paddingTop: 20, borderTop: '1px solid #e8e8ed', display: 'flex', justifyContent: 'flex-end' }}>
        <button
          onClick={handleNext}
          style={{ padding: '13px 24px', borderRadius: 12, border: 'none', background: '#005061', color: '#fff', fontSize: 15, fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8, transition: 'background 0.2s', whiteSpace: 'nowrap' }}
          onMouseEnter={e => (e.currentTarget.style.background = '#18697d')}
          onMouseLeave={e => (e.currentTarget.style.background = '#005061')}
        >
          Continuar
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="9 18 15 12 9 6"/></svg>
        </button>
      </div>
    </div>
  )
}

/* ─── Step 2: Endereço (1.2) ─────────────────────────────── */

function StepEndereco({
  form,
  onChange,
  onNext,
  onBack,
}: {
  form: EnderecoForm
  onChange: (f: Partial<EnderecoForm>) => void
  onNext: () => void
  onBack: () => void
}) {
  const [errors, setErrors] = useState<Partial<Record<keyof EnderecoForm, string>>>({})
  const [cepBusy, setCepBusy] = useState(false)
  const [cepHint, setCepHint] = useState<string | null>(null)
  const lastCepLookup = useRef('')
  const cepTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    return () => {
      if (cepTimer.current) clearTimeout(cepTimer.current)
    }
  }, [])

  useEffect(() => {
    const digits = form.cep.replace(/\D/g, '')
    if (digits.length === 8) {
      scheduleCepLookup(form.cep)
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- lookup inicial quando CEP já vem preenchido
  }, [])

  async function autofillFromCep(rawCep: string, force = false) {
    const digits = rawCep.replace(/\D/g, '')
    if (digits.length !== 8) return
    if (!force && digits === lastCepLookup.current) return

    setCepBusy(true)
    setCepHint(null)
    const result = await lookupCEP(digits)
    setCepBusy(false)

    if (!result.found) {
      lastCepLookup.current = ''
      setCepHint(result.message)
      return
    }

    lastCepLookup.current = digits
    // Só mantém o que o ViaCEP retornou; demais campos são limpos (evita endereço antigo/prefill).
    onChange({
      rua: result.data.street.trim(),
      bairro: result.data.neighborhood.trim(),
      cidade: result.data.city.trim(),
      estado: result.data.state.trim(),
      complemento: result.data.complement.trim(),
      numero: '',
    })
    setCepHint('Endereço preenchido automaticamente a partir do CEP.')
  }

  function scheduleCepLookup(rawCep: string) {
    if (cepTimer.current) clearTimeout(cepTimer.current)
    const digits = rawCep.replace(/\D/g, '')
    if (digits.length < 8) {
      lastCepLookup.current = ''
      setCepHint(null)
      return
    }
    cepTimer.current = setTimeout(() => void autofillFromCep(rawCep), 600)
  }

  function handleCepChange(raw: string) {
    lastCepLookup.current = ''
    const masked = maskCep(raw)
    onChange({ cep: masked })
    scheduleCepLookup(masked)
  }

  function validate() {
    const e: typeof errors = {}
    if (form.cep.replace(/\D/g, '').length !== 8) e.cep = 'CEP inválido'
    if (!form.rua.trim()) e.rua = 'Informe o logradouro'
    if (!form.numero.trim()) e.numero = 'Informe o número'
    if (!form.bairro.trim()) e.bairro = 'Informe o bairro'
    if (!form.cidade.trim()) e.cidade = 'Informe a cidade'
    if (!/^[A-Z]{2}$/.test(form.estado.trim().toUpperCase())) e.estado = 'Selecione o estado (UF)'
    setErrors(e)
    return Object.keys(e).length === 0
  }

  function handleNext() {
    if (validate()) onNext()
  }

  const fieldStyle = CHECKOUT_FIELD_STYLE
  const labelStyle = CHECKOUT_LABEL_STYLE

  return (
    <div style={{ background: '#fff', borderRadius: 24, padding: 30, border: '1px solid #eee', boxShadow: '0 10px 40px rgba(0,0,0,0.02)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 24 }}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#005061" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>
        <div>
          <p style={{ margin: 0, fontSize: 11, fontWeight: 700, letterSpacing: 0.6, textTransform: 'uppercase', color: '#72787e' }}>Etapa 1.2</p>
          <h2 style={{ fontSize: 18, fontWeight: 700, color: '#191c1f', margin: 0 }}>Endereço de cobrança</h2>
        </div>
      </div>

      <p style={{ margin: '0 0 20px', fontSize: 13, color: '#72787e', lineHeight: 1.5 }}>
        Obrigatório para pagamento com cartão (exigência Asaas). Digite o CEP para preencher rua, bairro, cidade e estado.
      </p>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <div>
            <label style={labelStyle}>CEP</label>
            <div style={{ position: 'relative' }}>
              <input
                style={{ ...fieldStyle, ...(errors.cep ? { borderColor: '#ba1a1a' } : {}) }}
                placeholder="00000-000"
                value={form.cep}
                onChange={e => handleCepChange(e.target.value)}
                inputMode="numeric"
                onFocus={focusField}
                onBlur={e => {
                  blurField(e, Boolean(errors.cep))
                  void autofillFromCep(form.cep, true)
                }}
              />
              {cepBusy ? (
                <span style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', width: 16, height: 16, border: '2px solid #c1c7ce', borderTopColor: '#005061', borderRadius: '50%', display: 'inline-block', animation: 'ks-spin 0.7s linear infinite' }} />
              ) : null}
            </div>
            {errors.cep && <p style={{ marginTop: 5, fontSize: 12, color: '#ba1a1a' }}>{errors.cep}</p>}
            {cepHint && !errors.cep ? <p style={{ marginTop: 5, fontSize: 12, color: cepHint.includes('automaticamente') ? '#166534' : '#72787e' }}>{cepHint}</p> : null}
          </div>
          <div>
            <label style={labelStyle}>Número</label>
            <input
              style={{ ...fieldStyle, ...(errors.numero ? { borderColor: '#ba1a1a' } : {}) }}
              placeholder="123"
              value={form.numero}
              onChange={e => onChange({ numero: e.target.value })}
              onFocus={focusField}
              onBlur={e => blurField(e, Boolean(errors.numero))}
            />
            {errors.numero && <p style={{ marginTop: 5, fontSize: 12, color: '#ba1a1a' }}>{errors.numero}</p>}
          </div>
        </div>

        <div>
          <label style={labelStyle}>Logradouro / Rua</label>
          <input
            style={{ ...fieldStyle, ...(errors.rua ? { borderColor: '#ba1a1a' } : {}) }}
            placeholder="Nome da rua, avenida…"
            value={form.rua}
            onChange={e => onChange({ rua: e.target.value })}
            onFocus={focusField}
            onBlur={e => blurField(e, Boolean(errors.rua))}
          />
          {errors.rua && <p style={{ marginTop: 5, fontSize: 12, color: '#ba1a1a' }}>{errors.rua}</p>}
        </div>

        <div>
          <label style={labelStyle}>Complemento <span style={{ fontWeight: 400, color: '#72787e' }}>(opcional)</span></label>
          <input
            style={fieldStyle}
            placeholder="Apto, sala, bloco…"
            value={form.complemento}
            onChange={e => onChange({ complemento: e.target.value })}
            onFocus={focusField}
            onBlur={e => blurField(e, false)}
          />
        </div>

        <div>
          <label style={labelStyle}>Bairro</label>
          <input
            style={{ ...fieldStyle, ...(errors.bairro ? { borderColor: '#ba1a1a' } : {}) }}
            placeholder="Bairro"
            value={form.bairro}
            onChange={e => onChange({ bairro: e.target.value })}
            onFocus={focusField}
            onBlur={e => blurField(e, Boolean(errors.bairro))}
          />
          {errors.bairro && <p style={{ marginTop: 5, fontSize: 12, color: '#ba1a1a' }}>{errors.bairro}</p>}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 120px', gap: 12 }}>
          <div>
            <label style={labelStyle}>Cidade</label>
            <input
              style={{ ...fieldStyle, ...(errors.cidade ? { borderColor: '#ba1a1a' } : {}) }}
              placeholder="Cidade"
              value={form.cidade}
              onChange={e => onChange({ cidade: e.target.value })}
              onFocus={focusField}
              onBlur={e => blurField(e, Boolean(errors.cidade))}
            />
            {errors.cidade && <p style={{ marginTop: 5, fontSize: 12, color: '#ba1a1a' }}>{errors.cidade}</p>}
          </div>
          <div>
            <label style={labelStyle}>Estado</label>
            <select
              style={{ ...fieldStyle, cursor: 'pointer', ...(errors.estado ? { borderColor: '#ba1a1a' } : {}) }}
              value={form.estado}
              onChange={e => onChange({ estado: e.target.value })}
              onFocus={focusField}
              onBlur={e => blurField(e, Boolean(errors.estado))}
            >
              <option value="">UF</option>
              {UF_OPTIONS.map(uf => (
                <option key={uf} value={uf}>{uf}</option>
              ))}
            </select>
            {errors.estado && <p style={{ marginTop: 5, fontSize: 12, color: '#ba1a1a' }}>{errors.estado}</p>}
          </div>
        </div>
      </div>

      <div style={{ marginTop: 28, paddingTop: 20, borderTop: '1px solid #e8e8ed', display: 'flex', justifyContent: 'space-between', gap: 12 }}>
        <button
          type="button"
          onClick={onBack}
          style={{ padding: '13px 20px', borderRadius: 12, border: '1px solid #c1c7ce', background: 'transparent', color: '#191c1f', fontSize: 15, fontWeight: 600, cursor: 'pointer' }}
        >
          Voltar
        </button>
        <button
          type="button"
          onClick={handleNext}
          style={{ padding: '13px 24px', borderRadius: 12, border: 'none', background: '#005061', color: '#fff', fontSize: 15, fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8 }}
        >
          Continuar
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="9 18 15 12 9 6"/></svg>
        </button>
      </div>
    </div>
  )
}

/* ─── Pix success (QR inline) ─────────────────────────────── */

function pixQrImageSrc(encodedImage: string): string | null {
  const raw = encodedImage.trim().replace(/^=+/, '')
  if (!raw) return null
  if (raw.startsWith('data:')) return raw
  return `data:image/png;base64,${raw}`
}

function formatPixExpiration(iso: string | null): string | null {
  if (!iso) return null
  const date = new Date(iso.replace(' ', 'T'))
  if (Number.isNaN(date.getTime())) return null
  return date.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
}

function PixCheckoutSuccess({
  plan,
  pix,
}: {
  plan: PlanCatalogEntry
  pix: CheckoutPixData
}) {
  const [copied, setCopied] = useState(false)
  const qrSrc = pixQrImageSrc(pix.encodedImage)
  const hasPayload = Boolean(pix.payload.trim())
  const expirationLabel = formatPixExpiration(pix.expirationDate)

  async function handleCopy() {
    if (!pix.payload) return
    try {
      await navigator.clipboard.writeText(pix.payload)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2500)
    } catch {
      // clipboard indisponível — usuário pode selecionar o texto abaixo
    }
  }

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: 24, background: '#f5f5f7' }}>
      <div style={{ background: '#fff', borderRadius: 24, padding: '40px 32px', maxWidth: 480, width: '100%', textAlign: 'center', boxShadow: '0 20px 60px rgba(0,0,0,0.06)' }}>
        <div style={{ width: 56, height: 56, borderRadius: '50%', background: '#f0fdf4', margin: '0 auto 16px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <svg width="28" height="28" viewBox="0 0 36 36" fill="none">
            <rect width="36" height="36" rx="8" fill="#32bcad" opacity="0.15"/>
            <path d="M18 8l4 4-4 4-4-4 4-4zm4 8l4 4-4 4-4-4 4-4zm-8 0l4 4-4 4-4-4 4-4zm4 8l4 4-4 4-4-4 4-4z" fill="#32bcad"/>
          </svg>
        </div>

        <h2 style={{ fontSize: 22, fontWeight: 800, color: '#191c1f', margin: '0 0 8px' }}>Pague com Pix</h2>
        <p style={{ fontSize: 14, color: '#72787e', lineHeight: 1.6, margin: '0 0 24px' }}>
          Assinatura <strong>{plan.name}</strong> criada. Escaneie o QR Code ou copie o código abaixo.
        </p>

        {qrSrc ? (
          <div style={{ display: 'inline-block', padding: 12, borderRadius: 16, border: '1px solid #e8e8ed', background: '#fff', marginBottom: 20 }}>
            {/* eslint-disable-next-line @next/next/no-img-element -- QR base64 do Asaas */}
            <img src={qrSrc} alt="QR Code Pix" width={220} height={220} style={{ display: 'block', width: 220, height: 220 }} />
          </div>
        ) : null}

        {hasPayload ? (
          <div style={{ textAlign: 'left', marginBottom: 20 }}>
            <button
              type="button"
              onClick={handleCopy}
              style={{
                width: '100%', padding: '13px 16px', borderRadius: 12, border: 'none',
                background: copied ? '#166534' : '#005061', color: '#fff', fontSize: 14, fontWeight: 700,
                cursor: 'pointer', transition: 'background 0.2s', marginBottom: 10,
              }}
            >
              {copied ? 'Código copiado!' : 'Copiar código Pix'}
            </button>
            <p style={{ margin: 0, fontSize: 11, color: '#72787e', lineHeight: 1.4, wordBreak: 'break-all', fontFamily: 'monospace', background: '#f8f9fa', padding: '10px 12px', borderRadius: 10, border: '1px solid #eee' }}>
              {pix.payload}
            </p>
          </div>
        ) : (
          <p style={{ margin: '0 0 20px', fontSize: 13, color: '#72787e', lineHeight: 1.5 }}>
            O QR Code Pix ainda está sendo gerado. Aguarde alguns segundos e use &quot;Continuar com Pix&quot; no topo da página.
          </p>
        )}

        {expirationLabel ? (
          <p style={{ fontSize: 12, color: '#72787e', margin: '0 0 20px' }}>
            Válido até {expirationLabel}
          </p>
        ) : null}

        <p style={{ fontSize: 12, color: '#72787e', lineHeight: 1.5, margin: '0 0 20px' }}>
          O plano é ativado automaticamente após a confirmação do pagamento.
        </p>

        <Link
          href="/settings/plano"
          style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '12px 24px', borderRadius: 12, background: 'transparent', color: '#005061', fontWeight: 700, fontSize: 14, textDecoration: 'none', border: '1px solid #c1c7ce' }}
        >
          Ver meu plano
        </Link>
      </div>
    </div>
  )
}

/* ─── Main Component ──────────────────────────────────────── */

export function CheckoutPageClient({
  plan,
  marketing,
  businessId,
  pendingCheckout,
  userEmail,
  userName,
  accountPhone,
  isLoggedIn,
  businessName,
  addressPrefill,
  loginNextPath,
  upgradeProration,
  isDowngradeIntent = false,
}: Props) {
  const [step, setStep] = useState<Step>(1)
  const [submitting, setSubmitting] = useState(false)
  const [continuingPending, setContinuingPending] = useState(false)
  const [confirmReplacePending, setConfirmReplacePending] = useState(false)
  const [done, setDone] = useState(false)
  const [pixData, setPixData] = useState<CheckoutPixData | null>(null)
  const [submitError, setSubmitError] = useState<CheckoutSubmitError | null>(null)
  const [telefoneRemoteError, setTelefoneRemoteError] = useState<string | null>(null)
  const [appliedCoupon, setAppliedCoupon] = useState<AppliedCouponState>(null)
  const [freePeriodExpiresAt, setFreePeriodExpiresAt] = useState<string | null>(null)
  const topRef = useRef<HTMLDivElement>(null)

  const isFreeActivation = Boolean(appliedCoupon && !appliedCoupon.requiresPayment)
  const pendingIsUpgrade =
    Boolean(pendingCheckout) &&
    pendingCheckout!.pendingPlanSlug !== plan.slug &&
    isPlanUpgrade(pendingCheckout!.pendingPlanSlug, plan.slug)

  useEffect(() => {
    if (pendingIsUpgrade) {
      setConfirmReplacePending(true)
    }
  }, [pendingIsUpgrade])

  const [dados, setDados] = useState<DadosForm>({
    nome: userName ?? '',
    cpf: '',
    telefone: accountPhone ?? '',
  })

  const [endereco, setEndereco] = useState<EnderecoForm>(addressPrefill)

  const [pagamento, setPagamento] = useState<PagamentoForm>({
    method: 'PIX',
    cardNumber: '',
    cardName: '',
    cardExpiry: '',
    cardCvv: '',
  })

  useEffect(() => {
    if (step !== 1 || !telefoneRemoteError) return
    const id = window.requestAnimationFrame(() => {
      const el = document.getElementById('checkout-telefone-cobranca')
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      el?.focus()
    })
    return () => window.cancelAnimationFrame(id)
  }, [step, telefoneRemoteError])

  function scrollTop() {
    topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  function goToCheckoutStep(targetStep: Step) {
    if (targetStep === 1 && submitError?.step === 1) {
      setTelefoneRemoteError(submitError.message)
    }
    setStep(targetStep)
    setSubmitError(null)
    scrollTop()
  }

  function applyCheckoutFailure(error: string, errorStep?: Step) {
    if (errorStep === 1) {
      setTelefoneRemoteError(error)
      setStep(1)
      setSubmitError(null)
      scrollTop()
      return
    }
    showSubmitError(error, errorStep)
    scrollTop()
  }

  function showSubmitError(message: string, step?: Step) {
    setSubmitError(step ? { message, step } : { message })
  }

  function handleNext() {
    setStep((s) => (s < 3 ? ((s + 1) as Step) : s))
    scrollTop()
  }

  function handleBack() {
    setStep((s) => (s > 1 ? ((s - 1) as Step) : s))
    scrollTop()
  }

  async function handleContinuePendingPayment() {
    if (!pendingCheckout) return
    if (!isLoggedIn) {
      showSubmitError('Faça login para continuar o pagamento.')
      return
    }

    setContinuingPending(true)
    setSubmitError(null)

    const result = await continuePendingPlanCheckout(pendingCheckout.pendingPlanSlug, businessId)
    setContinuingPending(false)

    if ('error' in result) {
      applyCheckoutFailure(result.error, result.errorStep)
      return
    }

    if (result.kind === 'pix') {
      setPixData(result.pix)
      setDone(true)
      scrollTop()
    }
  }

  async function handleSubmit() {
    if (!isLoggedIn) {
      showSubmitError('Faça login para concluir a assinatura.')
      return
    }

    const needsReplace =
      Boolean(pendingCheckout) &&
      (pendingCheckout!.pendingPlanSlug !== plan.slug ||
        pendingCheckout!.paymentMethod !== pagamento.method)

    if (needsReplace && !confirmReplacePending && !pendingIsUpgrade) {
      showSubmitError(
        pendingCheckout!.pendingPlanSlug !== plan.slug
          ? `Você já tem um pagamento pendente do plano ${PLAN_CATALOG[pendingCheckout!.pendingPlanSlug].name}. Marque a confirmação abaixo para trocar para o plano ${plan.name}.`
          : `Você já tem um pagamento pendente via ${paymentMethodLabel(pendingCheckout!.paymentMethod)}. Marque a confirmação abaixo para trocar para ${paymentMethodLabel(pagamento.method)}.`,
      )
      scrollTop()
      return
    }

    setSubmitting(true)
    setSubmitError(null)

    if (isFreeActivation && appliedCoupon?.code) {
      const result = await submitFreeMonthsCouponActivation({
        planSlug: plan.slug,
        couponCode: appliedCoupon.code,
        businessId,
      })
      setSubmitting(false)

      if ('error' in result) {
        applyCheckoutFailure(result.error, result.errorStep)
        return
      }

      if (result.kind === 'free_period') {
        setFreePeriodExpiresAt(result.expiresAt)
        setDone(true)
        scrollTop()
      }
      return
    }

    const result = await submitTransparentPlanCheckout({
      planSlug: plan.slug,
      paymentMethod: pagamento.method,
      replacePendingCheckout: needsReplace && (confirmReplacePending || pendingIsUpgrade),
      couponCode: appliedCoupon?.code,
      businessId,
      customer: {
        nome: dados.nome,
        cpf: dados.cpf,
        telefone: dados.telefone,
        cep: endereco.cep,
        numero: endereco.numero,
        rua: endereco.rua,
        bairro: endereco.bairro,
        cidade: endereco.cidade,
        estado: endereco.estado,
        complemento: endereco.complemento,
      },
      creditCard:
        pagamento.method === 'CREDIT_CARD'
          ? {
              cardNumber: pagamento.cardNumber,
              cardName: pagamento.cardName,
              cardExpiry: pagamento.cardExpiry,
              cardCvv: pagamento.cardCvv,
            }
          : undefined,
    })

    setSubmitting(false)

    if ('error' in result) {
      applyCheckoutFailure(result.error, result.errorStep)
      return
    }

    if (result.kind === 'pix') {
      setPixData(result.pix)
    }

    setDone(true)
    scrollTop()
  }

  if (done && freePeriodExpiresAt) {
    const expiryLabel = new Date(freePeriodExpiresAt).toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    })
    return (
      <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: 24, background: '#f5f5f7' }}>
        <div style={{ background: '#fff', borderRadius: 24, padding: '48px 36px', maxWidth: 480, width: '100%', textAlign: 'center', boxShadow: '0 20px 60px rgba(0,0,0,0.06)' }}>
          <div style={{ width: 72, height: 72, borderRadius: '50%', background: 'linear-gradient(135deg, #bbf7d0, #86efac)', margin: '0 auto 20px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="#166534" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
          </div>
          <h2 style={{ fontSize: 24, fontWeight: 800, color: '#191c1f', margin: '0 0 8px' }}>
            Plano {plan.name} ativado!
          </h2>
          <p style={{ fontSize: 15, color: '#72787e', lineHeight: 1.6, margin: '0 0 12px' }}>
            Período promocional ativo até <strong>{expiryLabel}</strong>.
            <br />
            Nenhuma cobrança foi feita agora.
          </p>
          <p style={{ fontSize: 13, color: '#72787e', lineHeight: 1.5, margin: '0 0 28px' }}>
            Quando vencer, renove em Configurações → Plano para continuar com o plano pago.
          </p>
          <Link
            href="/settings/plano"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '14px 28px', borderRadius: 12, background: '#005061', color: '#fff', fontWeight: 700, fontSize: 15, textDecoration: 'none' }}
          >
            Ver meu plano
          </Link>
        </div>
      </div>
    )
  }

  if (done && pixData) {
    return <PixCheckoutSuccess plan={plan} pix={pixData} />
  }

  if (done) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: 24, background: '#f5f5f7' }}>
        <div style={{ background: '#fff', borderRadius: 24, padding: '48px 36px', maxWidth: 440, width: '100%', textAlign: 'center', boxShadow: '0 20px 60px rgba(0,0,0,0.06)' }}>
          <div style={{ width: 72, height: 72, borderRadius: '50%', background: 'linear-gradient(135deg, #b2ebff, #8bd1e8)', margin: '0 auto 20px', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 8px 24px rgba(0,80,97,0.2)' }}>
            <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="#005061" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
          </div>
          <h2 style={{ fontSize: 24, fontWeight: 800, color: '#191c1f', margin: '0 0 8px' }}>
            Tudo certo!
          </h2>
          <p style={{ fontSize: 15, color: '#72787e', lineHeight: 1.6, margin: '0 0 28px' }}>
            Sua assinatura <strong>{plan.name}</strong> foi processada.<br />
            Você receberá um e-mail de confirmação em breve.
          </p>
          <Link
            href="/settings/plano"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '14px 28px', borderRadius: 12, background: '#005061', color: '#fff', fontWeight: 700, fontSize: 15, textDecoration: 'none' }}
          >
            Ver meu plano
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="9 18 15 12 9 6"/></svg>
          </Link>
        </div>
      </div>
    )
  }

  return (
    <>
      <style>{`
        @keyframes ks-spin { to { transform: rotate(360deg); } }
        .ks-grid {
          display: grid;
          grid-template-columns: 1fr 360px;
          gap: 24px;
          align-items: start;
        }
        .ks-sidebar-mobile { display: none; }
        @media (max-width: 860px) {
          .ks-grid { grid-template-columns: 1fr; }
          .ks-sidebar { display: none !important; }
          .ks-sidebar-mobile { display: block !important; }
        }
      `}</style>

      <div ref={topRef} style={{ maxWidth: 1080, margin: '0 auto', padding: '0 16px max(48px, env(safe-area-inset-bottom, 0px))' }}>

        {/* Header: Logo + Steps */}
        <div style={{ paddingTop: 24, paddingBottom: 4 }}>
          <div className="flex w-full justify-center mb-1">
            <KlieenLogoLink
              href="/settings/plano"
              variant="wordmark"
              className="h-11 w-auto max-h-12 sm:h-12 sm:max-h-14 max-w-[min(100%,280px)]"
              linkClassName="cursor-pointer"
              priority
            />
          </div>
          <StepIndicator current={step} />
        </div>

        {isLoggedIn && businessName ? (
          <div
            style={{
              marginBottom: 16,
              padding: '12px 16px',
              borderRadius: 14,
              background: '#f0fafb',
              border: '1px solid #b2ebff',
              fontSize: 13,
              lineHeight: 1.5,
              color: '#41484f',
            }}
          >
            Esta assinatura será aplicada ao negócio{' '}
            <strong style={{ color: '#005061' }}>{businessName}</strong>.
          </div>
        ) : null}

        {/* Plan summary — mobile (above form) */}
        <div className="ks-sidebar-mobile" style={{ marginBottom: 16 }}>
          <div style={{ background: '#fff', borderRadius: 18, padding: '14px 16px', border: '1px solid #eee' }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
              <div style={{ minWidth: 0, flex: 1 }}>
                <span style={{ fontSize: 15, fontWeight: 800, color: '#191c1f', display: 'block' }}>Plano {plan.name}</span>
                {businessName ? (
                  <p style={{ margin: '4px 0 0', fontSize: 12, fontWeight: 600, color: '#005061' }}>
                    Negócio: {businessName}
                  </p>
                ) : null}
                <p style={{ margin: businessName ? '4px 0 0' : 0, fontSize: 12, color: '#72787e', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {plan.description}
                </p>
              </div>
              <div style={{ textAlign: 'right', flexShrink: 0 }}>
                <CheckoutPriceDisplay
                  planPriceCents={plan.priceCents}
                  applied={appliedCoupon}
                  upgradeProration={upgradeProration}
                  size="compact"
                />
              </div>
            </div>
            {!upgradeProration ? (
            <CheckoutCouponField
              planSlug={plan.slug}
              businessId={businessId}
              isLoggedIn={isLoggedIn}
              applied={appliedCoupon}
              onApplied={setAppliedCoupon}
              compact
            />
            ) : null}
          </div>
        </div>

        {!isLoggedIn ? (
          <div style={{ marginBottom: 16, padding: '14px 16px', borderRadius: 14, background: '#fff8e6', border: '1px solid #fde68a', fontSize: 13, color: '#6d3d00', lineHeight: 1.5 }}>
            Faça login para concluir a assinatura.{' '}
            <Link href={`/login?next=${encodeURIComponent(loginNextPath)}`} style={{ color: '#005061', fontWeight: 700, textDecoration: 'none' }}>
              Entrar agora
            </Link>
          </div>
        ) : null}

        {pendingCheckout && !pendingIsUpgrade && !isDowngradeIntent && step === 1 ? (
          <div style={{ marginBottom: 16, padding: '14px 16px', borderRadius: 14, background: '#f0fafb', border: '1px solid #b2ebff', fontSize: 13, color: '#41484f', lineHeight: 1.5 }}>
            <p style={{ margin: 0, fontWeight: 700, color: '#005061' }}>
              Pagamento {paymentMethodLabel(pendingCheckout.paymentMethod)} pendente
            </p>
            <p style={{ margin: '6px 0 0' }}>
              {pendingCheckout.pendingPlanSlug === plan.slug ? (
                <>Se desejar, pode dar continuidade ao pagamento pendente.</>
              ) : (
                <>
                  Você já iniciou a assinatura do plano{' '}
                  <strong>{PLAN_CATALOG[pendingCheckout.pendingPlanSlug].name}</strong>. Finalize esse pagamento
                  ou escolha outro plano abaixo — ao confirmar um plano diferente, a cobrança anterior será
                  cancelada.
                </>
              )}
            </p>
            {pendingCheckout.hoursLeft !== null && pendingCheckout.hoursLeft > 0 ? (
              <p style={{ margin: '6px 0 0', fontSize: 12, color: '#72787e' }}>
                Prazo restante: {pendingCheckout.hoursLeft} hora{pendingCheckout.hoursLeft === 1 ? '' : 's'}.
              </p>
            ) : null}
            <div style={{ marginTop: 12, display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {pendingCheckout.pendingPlanSlug === plan.slug ? (
                <button
                  type="button"
                  onClick={handleContinuePendingPayment}
                  disabled={continuingPending}
                  style={{
                    padding: '10px 14px',
                    borderRadius: 10,
                    border: 'none',
                    background: '#005061',
                    color: '#fff',
                    fontSize: 13,
                    fontWeight: 700,
                    cursor: continuingPending ? 'not-allowed' : 'pointer',
                    opacity: continuingPending ? 0.7 : 1,
                  }}
                >
                  {continuingPending
                    ? 'Carregando…'
                    : `Continuar com ${paymentMethodLabel(pendingCheckout.paymentMethod)}`}
                </button>
              ) : (
                <Link
                  href={`/assinar/${pendingCheckout.pendingPlanSlug}`}
                  style={{
                    padding: '10px 14px',
                    borderRadius: 10,
                    border: 'none',
                    background: '#005061',
                    color: '#fff',
                    fontSize: 13,
                    fontWeight: 700,
                    textDecoration: 'none',
                  }}
                >
                  Continuar plano {PLAN_CATALOG[pendingCheckout.pendingPlanSlug].name}
                </Link>
              )}
            </div>
          </div>
        ) : null}

        {submitError ? (
          <CheckoutSubmitErrorBanner error={submitError} onGoToStep={goToCheckoutStep} />
        ) : null}

        {/* Two-column layout */}
        <div className="ks-grid">
          {/* Left: form */}
          <div>
            {step === 1 && (
              <StepDados
                form={dados}
                accountEmail={userEmail}
                telefoneHint={telefoneRemoteError}
                onChange={f => {
                  setDados(d => ({ ...d, ...f }))
                  if ('telefone' in f) setTelefoneRemoteError(null)
                }}
                onNext={handleNext}
              />
            )}
            {step === 2 && (
              <StepEndereco
                form={endereco}
                onChange={f => setEndereco(e => ({ ...e, ...f }))}
                onNext={handleNext}
                onBack={handleBack}
              />
            )}
            {step === 3 && (
              <CheckoutStepPagamentoConfirmar
                plan={plan}
                businessName={businessName}
                dados={dados}
                endereco={endereco}
                form={pagamento}
                accountEmail={userEmail}
                pendingCheckout={pendingCheckout}
                pendingIsUpgrade={pendingIsUpgrade}
                confirmReplacePending={confirmReplacePending}
                onConfirmReplaceChange={setConfirmReplacePending}
                onChange={f => setPagamento(p => ({ ...p, ...f }))}
                onBack={handleBack}
                onSubmit={handleSubmit}
                submitting={submitting}
                isLoggedIn={isLoggedIn}
                appliedCoupon={appliedCoupon}
                isFreeActivation={isFreeActivation}
              />
            )}
          </div>

          {/* Right: sidebar */}
          <div className="ks-sidebar">
            <PlanSidebar
              plan={plan}
              marketing={marketing}
              businessId={businessId}
              businessName={businessName}
              isLoggedIn={isLoggedIn}
              appliedCoupon={appliedCoupon}
              onCouponApplied={setAppliedCoupon}
              upgradeProration={upgradeProration}
            />
          </div>
        </div>
      </div>
    </>
  )
}
