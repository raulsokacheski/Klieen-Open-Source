'use client'

import { useActionState, useEffect, useState } from 'react'
import { Loader2, X } from 'lucide-react'
import {
  adminAssignBusinessPlan,
  type AdminAssignPlanState,
} from '@/lib/actions/admin-plans'
import type { PlanSlug } from '@/lib/plans/types'

type PlanOption = {
  slug: PlanSlug
  name: string
}

type Props = {
  businessId: string
  businessName: string
  currentSlug: PlanSlug
  planName: string
  currentExpiresAt: string | null
  plans: PlanOption[]
  canManage: boolean
  /** Quando false, omite o nome do negócio no chip (já está no card). */
  showBusinessName?: boolean
}

function planBadgeClass(slug: PlanSlug): string {
  if (slug === 'pro') return 'bg-primary/15 text-primary'
  if (slug === 'apoiador') return 'bg-tertiary/15 text-tertiary'
  if (slug === 'enterprise') return 'bg-secondary/15 text-secondary'
  if (slug === 'gratis') return 'bg-surface-container-highest text-on-surface-variant'
  return 'bg-secondary/15 text-secondary'
}

function formatExpiry(iso: string): string {
  return new Date(iso).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

export function AdminBusinessPlanCell({
  businessId,
  businessName,
  currentSlug,
  planName,
  currentExpiresAt,
  plans,
  canManage,
  showBusinessName = true,
}: Props) {
  const [open, setOpen] = useState(false)
  const [selectedSlug, setSelectedSlug] = useState<PlanSlug>(currentSlug)
  const [state, formAction, isPending] = useActionState<AdminAssignPlanState, FormData>(
    adminAssignBusinessPlan,
    undefined,
  )

  useEffect(() => {
    if (state && 'success' in state) {
      setOpen(false)
    }
  }, [state])

  useEffect(() => {
    if (open) {
      setSelectedSlug(currentSlug)
    }
  }, [open, currentSlug])

  const isGratis = selectedSlug === 'gratis'
  const expiresDefault = currentExpiresAt ? new Date(currentExpiresAt).toISOString().slice(0, 10) : ''

  const summary = (
    <span className="inline-flex min-w-0 max-w-[220px] flex-col gap-0.5">
      {showBusinessName ? (
        <span className="truncate text-[10px] font-semibold text-on-surface-variant">{businessName}</span>
      ) : null}
      <span className="flex flex-wrap items-center gap-1">
        <span className={`inline-flex shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${planBadgeClass(currentSlug)}`}>
          {planName}
        </span>
      </span>
      {currentExpiresAt ? (
        <span className="text-[10px] text-outline">até {formatExpiry(currentExpiresAt)}</span>
      ) : null}
    </span>
  )

  if (!canManage) {
    return (
      <div className="inline-flex rounded-xl border border-outline-variant/25 bg-surface-container-high/40 px-2.5 py-1.5">
        {summary}
      </div>
    )
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="group inline-flex cursor-pointer flex-col rounded-xl border border-outline-variant/25 bg-surface-container-high/40 px-2.5 py-1.5 text-left transition-colors hover:border-primary/30 hover:bg-surface-container-high"
        aria-label={`Alterar plano de ${businessName}`}
      >
        {summary}
      </button>

      {open ? (
        <div
          className="fixed inset-0 z-[80] flex items-end justify-center bg-black/50 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby={`admin-plan-dialog-${businessId}`}
          onClick={() => setOpen(false)}
        >
          <div
            className="relative flex max-h-[92vh] w-full max-w-md flex-col rounded-t-3xl border border-outline-variant/35 bg-surface-container-lowest shadow-2xl sm:rounded-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-outline-variant/20 px-5 py-4">
              <div className="min-w-0">
                <h2 id={`admin-plan-dialog-${businessId}`} className="text-base font-bold text-on-surface">
                  Plano do negócio
                </h2>
                <p className="mt-0.5 truncate text-xs text-on-surface-variant">{businessName}</p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="cursor-pointer rounded-xl p-2 text-on-surface-variant transition hover:bg-surface-container-high"
                aria-label="Fechar"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form action={formAction} className="space-y-4 overflow-y-auto px-5 py-4">
              <input type="hidden" name="business_id" value={businessId} />

              {state && 'error' in state ? (
                <p className="rounded-lg bg-error-container/30 px-2.5 py-2 text-xs text-error">{state.error}</p>
              ) : null}
              {state && 'success' in state ? (
                <p className="rounded-lg bg-primary/10 px-2.5 py-2 text-xs text-primary">Plano atualizado.</p>
              ) : null}

              <div className="space-y-1">
                <label htmlFor={`plan_slug_${businessId}`} className="text-[11px] font-semibold text-outline">
                  Plano
                </label>
                <select
                  id={`plan_slug_${businessId}`}
                  name="plan_slug"
                  value={selectedSlug}
                  onChange={(e) => setSelectedSlug(e.target.value as PlanSlug)}
                  className="w-full cursor-pointer rounded-lg border border-outline-variant/40 bg-surface-container-low px-3 py-2 text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/40"
                >
                  {plans.map((p) => (
                    <option key={p.slug} value={p.slug}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              {!isGratis ? (
                <div className="space-y-1">
                  <label htmlFor={`expires_at_${businessId}`} className="text-[11px] font-semibold text-outline">
                    Válido até (opcional)
                  </label>
                  <input
                    id={`expires_at_${businessId}`}
                    name="expires_at"
                    type="date"
                    defaultValue={expiresDefault}
                    className="w-full rounded-lg border border-outline-variant/40 bg-surface-container-low px-3 py-2 text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/40"
                  />
                </div>
              ) : (
                <p className="text-[11px] text-outline">
                  Plano Grátis não usa data de validade — ao salvar, a validade anterior será removida.
                </p>
              )}

              <div className="space-y-1">
                <label htmlFor={`notes_${businessId}`} className="text-[11px] font-semibold text-outline">
                  Notas internas
                </label>
                <textarea
                  id={`notes_${businessId}`}
                  name="notes"
                  rows={2}
                  maxLength={2000}
                  placeholder="Pix, NF, motivo de downgrade…"
                  className="w-full rounded-lg border border-outline-variant/40 bg-surface-container-low px-3 py-2 text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/40"
                />
              </div>

              <div className="flex flex-wrap gap-2 border-t border-outline-variant/20 pt-4">
                <button
                  type="submit"
                  disabled={isPending}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-primary px-4 py-2.5 text-xs font-bold text-on-primary disabled:opacity-60"
                >
                  {isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                  Salvar plano
                </button>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="cursor-pointer rounded-lg px-4 py-2.5 text-xs font-semibold text-on-surface-variant hover:bg-surface-container-high/40"
                >
                  Cancelar
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </>
  )
}
