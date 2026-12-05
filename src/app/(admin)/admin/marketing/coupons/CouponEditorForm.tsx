'use client'

import { useActionState, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import type { PromoCouponRow } from '@/lib/billing/promo-coupons'
import { formatCouponBenefitLabel } from '@/lib/billing/promo-coupons/labels'
import { PLAN_CATALOG } from '@/lib/plans/catalog'
import type { PlanSlug } from '@/lib/plans/types'
import { Loader2, Save } from 'lucide-react'

const BILLABLE_PLANS: PlanSlug[] = ['basico', 'pro', 'clinica', 'apoiador']

function toDatetimeLocal(iso: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

interface Props {
  coupon?: PromoCouponRow
  action: (
    prev: { error: string } | { success: true } | undefined,
    formData: FormData,
  ) => Promise<{ error: string } | { success: true } | { success: true; id: string }>
  redirectPath: string
}

export function CouponEditorForm({ coupon, action, redirectPath }: Props) {
  const [state, formAction, isPending] = useActionState(action, undefined)
  const router = useRouter()
  const [benefitType, setBenefitType] = useState(coupon?.benefit_type ?? 'percent_off')
  const [benefitAmount, setBenefitAmount] = useState(
    coupon?.benefit_type === 'percent_off' ? coupon.benefit_amount : 20,
  )
  const [fixedReais, setFixedReais] = useState(
    coupon?.benefit_type === 'fixed_amount_off'
      ? (coupon.benefit_amount / 100).toFixed(2).replace('.', ',')
      : '',
  )
  const [durationMonths, setDurationMonths] = useState(coupon?.duration_months ?? 1)

  const fixedAmountCents = Math.round(parseFloat(fixedReais.replace(',', '.') || '0') * 100)
  const benefitPreview = formatCouponBenefitLabel({
    benefit_type: benefitType,
    benefit_amount:
      benefitType === 'fixed_amount_off'
        ? Number.isFinite(fixedAmountCents)
          ? fixedAmountCents
          : 0
        : benefitType === 'percent_off'
          ? benefitAmount
          : 0,
    duration_months: durationMonths,
  })

  useEffect(() => {
    if (state && 'success' in state) {
      router.push(redirectPath)
    }
  }, [state, router, redirectPath])

  return (
    <form action={formAction} className="space-y-6">
      {coupon && <input type="hidden" name="id" value={coupon.id} />}

      {state && 'error' in state && (
        <div className="rounded-xl border border-error/30 bg-error-container/30 px-4 py-3 text-sm text-error">
          {state.error}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="code" className="text-sm font-semibold text-on-surface">
                Código <span className="text-error">*</span>
              </label>
              <input
                id="code"
                name="code"
                required
                defaultValue={coupon?.code ?? ''}
                placeholder="VERAO2026"
                className="h-11 w-full rounded-xl border border-outline-variant/40 bg-surface-container-low px-4 text-sm uppercase text-on-surface placeholder:normal-case placeholder:text-outline focus:outline-none focus:ring-2 focus:ring-primary/40"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="name" className="text-sm font-semibold text-on-surface">
                Nome interno <span className="text-error">*</span>
              </label>
              <input
                id="name"
                name="name"
                required
                defaultValue={coupon?.name ?? ''}
                placeholder="Campanha verão"
                className="h-11 w-full rounded-xl border border-outline-variant/40 bg-surface-container-low px-4 text-sm text-on-surface placeholder:text-outline focus:outline-none focus:ring-2 focus:ring-primary/40"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="description" className="text-sm font-semibold text-on-surface">
              Mensagem no checkout
            </label>
            <input
              id="description"
              name="description"
              defaultValue={coupon?.description ?? ''}
              placeholder="Opcional — exibida ao aplicar o cupom"
              className="h-11 w-full rounded-xl border border-outline-variant/40 bg-surface-container-low px-4 text-sm text-on-surface placeholder:text-outline focus:outline-none focus:ring-2 focus:ring-primary/40"
            />
          </div>

          <div className="rounded-2xl border border-outline-variant/40 bg-surface-container-low p-4 space-y-4">
            <p className="text-sm font-semibold text-on-surface">Benefício</p>

            <div className="space-y-1.5">
              <label htmlFor="benefit_type" className="text-sm font-medium text-on-surface">
                Tipo
              </label>
              <select
                id="benefit_type"
                name="benefit_type"
                value={benefitType}
                onChange={(e) => setBenefitType(e.target.value as typeof benefitType)}
                className="h-11 w-full cursor-pointer rounded-xl border border-outline-variant/40 bg-surface-container-low px-4 text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/40"
              >
                <option value="percent_off">Desconto em Porcentagem</option>
                <option value="fixed_amount_off">Desconto Fixo em Real</option>
                <option value="free_months">Meses Grátis</option>
              </select>
            </div>

            {benefitType === 'percent_off' && (
              <div className="space-y-1.5">
                <label htmlFor="benefit_amount_percent" className="text-sm font-medium text-on-surface">
                  Percentual (1–100)
                </label>
                <input
                  id="benefit_amount_percent"
                  name="benefit_amount"
                  type="number"
                  min={1}
                  max={100}
                  required
                  value={benefitAmount}
                  onChange={(e) => setBenefitAmount(Number(e.target.value))}
                  className="h-11 w-full rounded-xl border border-outline-variant/40 bg-surface-container-low px-4 text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/40"
                />
              </div>
            )}

            {benefitType === 'fixed_amount_off' && (
              <div className="space-y-1.5">
                <label htmlFor="benefit_amount_fixed" className="text-sm font-medium text-on-surface">
                  Valor de desconto por mês (R$)
                </label>
                <input
                  id="benefit_amount_fixed"
                  name="benefit_amount_fixed_reais"
                  type="text"
                  inputMode="decimal"
                  required
                  value={fixedReais}
                  onChange={(e) => setFixedReais(e.target.value)}
                  placeholder="10,00"
                  className="h-11 w-full rounded-xl border border-outline-variant/40 bg-surface-container-low px-4 text-sm text-on-surface placeholder:text-outline focus:outline-none focus:ring-2 focus:ring-primary/40"
                />
                <input type="hidden" name="benefit_amount" value="0" id="benefit_amount_hidden" />
              </div>
            )}

            {benefitType === 'free_months' && (
              <input type="hidden" name="benefit_amount" value="0" />
            )}

            <div className="space-y-1.5">
              <label htmlFor="duration_months" className="text-sm font-medium text-on-surface">
                {benefitType === 'free_months'
                  ? 'Quantos meses grátis?'
                  : 'Por quantas mensalidades o desconto se repete?'}
              </label>
              <input
                id="duration_months"
                name="duration_months"
                type="number"
                min={1}
                max={12}
                required
                value={durationMonths}
                onChange={(e) => setDurationMonths(Number(e.target.value))}
                className="h-11 w-full rounded-xl border border-outline-variant/40 bg-surface-container-low px-4 text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/40"
              />
            </div>

            <p className="text-sm font-medium text-on-surface">{benefitPreview}</p>
          </div>
        </div>

        <div className="space-y-5">
          <div className="rounded-2xl border border-outline-variant/40 bg-surface-container-low p-4 space-y-3">
            <p className="text-sm font-semibold text-on-surface">Status</p>
            <label className="flex cursor-pointer items-center gap-2 text-sm text-on-surface">
              <input
                type="checkbox"
                name="is_active"
                value="true"
                defaultChecked={coupon?.is_active ?? true}
                className="h-4 w-4 cursor-pointer rounded border-outline-variant text-primary focus:ring-primary/40"
              />
              Cupom ativo
            </label>
          </div>

          <div className="rounded-2xl border border-outline-variant/40 bg-surface-container-low p-4 space-y-3">
            <p className="text-sm font-semibold text-on-surface">Planos aplicáveis</p>
            <p className="text-xs text-outline">Deixe vazio para todos os planos billable.</p>
            <div className="space-y-2">
              {BILLABLE_PLANS.map((slug) => (
                <label key={slug} className="flex cursor-pointer items-center gap-2 text-sm capitalize text-on-surface">
                  <input
                    type="checkbox"
                    name="applicable_plan_slugs"
                    value={slug}
                    defaultChecked={coupon?.applicable_plan_slugs?.includes(slug) ?? false}
                    className="h-4 w-4 cursor-pointer rounded border-outline-variant text-primary focus:ring-primary/40"
                  />
                  {PLAN_CATALOG[slug].name}
                </label>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-outline-variant/40 bg-surface-container-low p-4 space-y-3">
            <p className="text-sm font-semibold text-on-surface">Validade</p>
            <div className="space-y-2">
              <label className="block text-xs text-outline" htmlFor="starts_at">
                Início
              </label>
              <input
                id="starts_at"
                name="starts_at"
                type="datetime-local"
                defaultValue={toDatetimeLocal(coupon?.starts_at ?? null)}
                className="h-11 w-full rounded-xl border border-outline-variant/40 bg-surface-container-low px-3 text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/40"
              />
            </div>
            <div className="space-y-2">
              <label className="block text-xs text-outline" htmlFor="ends_at">
                Fim
              </label>
              <input
                id="ends_at"
                name="ends_at"
                type="datetime-local"
                defaultValue={toDatetimeLocal(coupon?.ends_at ?? null)}
                className="h-11 w-full rounded-xl border border-outline-variant/40 bg-surface-container-low px-3 text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/40"
              />
            </div>
          </div>

          <div className="rounded-2xl border border-outline-variant/40 bg-surface-container-low p-4 space-y-3">
            <p className="text-sm font-semibold text-on-surface">Limites de uso</p>
            <div className="space-y-1.5">
              <label htmlFor="max_redemptions" className="text-xs text-outline">
                Máximo global (vazio = ilimitado)
              </label>
              <input
                id="max_redemptions"
                name="max_redemptions"
                type="number"
                min={1}
                defaultValue={coupon?.max_redemptions ?? ''}
                className="h-11 w-full rounded-xl border border-outline-variant/40 bg-surface-container-low px-4 text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/40"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="max_redemptions_per_business" className="text-xs text-outline">
                Máximo por negócio
              </label>
              <input
                id="max_redemptions_per_business"
                name="max_redemptions_per_business"
                type="number"
                min={1}
                required
                defaultValue={coupon?.max_redemptions_per_business ?? 1}
                className="h-11 w-full rounded-xl border border-outline-variant/40 bg-surface-container-low px-4 text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/40"
              />
            </div>
            {coupon ? (
              <p className="text-xs text-outline">
                Resgates: {coupon.redemption_count}
                {coupon.max_redemptions != null ? ` / ${coupon.max_redemptions}` : ''}
              </p>
            ) : null}
          </div>

          <button
            type="submit"
            disabled={isPending}
            onClick={(e) => {
              if (benefitType === 'fixed_amount_off') {
                const form = e.currentTarget.form
                if (!form) return
                const reaisRaw = (form.elements.namedItem('benefit_amount_fixed_reais') as HTMLInputElement)?.value ?? ''
                const cents = Math.round(parseFloat(reaisRaw.replace(',', '.')) * 100)
                if (!Number.isFinite(cents) || cents < 1) {
                  e.preventDefault()
                  alert('Informe um valor fixo válido.')
                  return
                }
                const hidden = form.elements.namedItem('benefit_amount') as HTMLInputElement
                if (hidden) hidden.value = String(cents)
              }
            }}
            className="inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Salvar cupom
          </button>
        </div>
      </div>
    </form>
  )
}
