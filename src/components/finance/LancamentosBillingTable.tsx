'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, PencilLine } from 'lucide-react'
import type { BookingRequest } from '@/lib/actions/booking-request'
import { saveConsultationBilling } from '@/lib/actions/booking-request'
import { formatBillingPaymentDisplay } from '@/lib/consultation-billing'
import { FinalizeConsultationBillingModal } from '@/components/FinalizeConsultationBillingModal'
import { useRouter } from 'next/navigation'

function ymLabel(ym: string): string {
  const [y, m] = ym.split('-')
  if (!y || !m) return ym
  return `${m}/${y}`
}

function prevYm(ym: string): string {
  const y = parseInt(ym.slice(0, 4), 10)
  const m = parseInt(ym.slice(5, 7), 10)
  const d = new Date(y, m - 2, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

function nextYm(ym: string): string {
  const y = parseInt(ym.slice(0, 4), 10)
  const m = parseInt(ym.slice(5, 7), 10)
  const d = new Date(y, m, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

function formatBrDate(iso: string | null): string {
  if (!iso) return '—'
  const [y, m, day] = iso.split('-')
  if (!y || !m || !day) return iso
  return `${day}/${m}/${y}`
}

function effectiveDisplayDate(r: BookingRequest): string {
  if (r.session_ended_at) {
    return new Date(r.session_ended_at).toLocaleDateString('pt-BR', {
      timeZone: 'America/Sao_Paulo',
    })
  }
  return formatBrDate(r.preferred_date)
}

function billingStatusLabel(r: BookingRequest): string {
  if (r.billing_was_charged === null) return 'Pendente'
  if (r.billing_was_charged === false) return 'Não cobrada'
  return 'Cobrada'
}

function paymentLabel(r: BookingRequest): string {
  return formatBillingPaymentDisplay(r)
}

function formatMoney(cents: number | null): string {
  if (cents == null) return '—'
  return (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

type Props = {
  rows: BookingRequest[]
  ym: string
  basePath: '/p/dashboard/financeiro/lancamentos' | '/b/dashboard/financeiro'
  /** Exibe coluna de unidade (painel do negócio). */
  showUnit?: boolean
}

function locationLabel(name: string | null): string {
  const t = name?.trim()
  return t && t.length > 0 ? t : '—'
}

export function LancamentosBillingTable({ rows, ym, basePath, showUnit = false }: Props) {
  const router = useRouter()
  const [editTarget, setEditTarget] = useState<BookingRequest | null>(null)

  const sorted = useMemo(
    () =>
      [...rows].sort((a, b) => {
        const da = a.session_ended_at ?? a.preferred_date ?? ''
        const db = b.session_ended_at ?? b.preferred_date ?? ''
        return db.localeCompare(da)
      }),
    [rows],
  )

  const prevLink = `${basePath}?ym=${encodeURIComponent(prevYm(ym))}`
  const nextLink = `${basePath}?ym=${encodeURIComponent(nextYm(ym))}`

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div className="flex items-center gap-2">
          <Link
            href={prevLink}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-outline-variant/40 text-on-surface hover:bg-surface-container-high cursor-pointer"
            aria-label="Mês anterior"
          >
            <ChevronLeft className="w-4 h-4" />
          </Link>
          <span className="text-sm font-bold text-on-surface tabular-nums min-w-[5rem] text-center">
            {ymLabel(ym)}
          </span>
          <Link
            href={nextLink}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-outline-variant/40 text-on-surface hover:bg-surface-container-high cursor-pointer"
            aria-label="Próximo mês"
          >
            <ChevronRight className="w-4 h-4" />
          </Link>
        </div>
        <p className="text-xs text-on-surface-variant max-w-md leading-snug">
          Lista por data prevista da consulta no período; cobrança pode ser editada para consultas concluídas.
        </p>
      </div>

      {sorted.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-outline-variant/50 bg-surface-container-low/40 px-6 py-14 text-center">
          <p className="text-sm font-medium text-on-surface">Nenhuma consulta concluída neste período.</p>
          <p className="text-xs text-on-surface-variant mt-2">
            Ao marcar atendimentos como concluídos, eles aparecem aqui para conferência da cobrança.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-outline-variant/40 bg-surface-container-lowest shadow-sm dark:bg-surface-container-lowest">
          <table className={`w-full text-sm ${showUnit ? 'min-w-[880px]' : 'min-w-[720px]'}`}>
            <thead>
              <tr className="border-b border-outline-variant/35 bg-surface-container-low/80 text-left text-[11px] font-bold uppercase tracking-wide text-on-surface-variant">
                <th className="px-4 py-3">Data ref.</th>
                <th className="px-4 py-3">Paciente</th>
                {showUnit ? (
                  <th className="px-4 py-3 hidden md:table-cell">Unidade</th>
                ) : null}
                <th className="px-4 py-3 hidden lg:table-cell">Profissional</th>
                <th className="px-4 py-3">Cobrança</th>
                <th className="px-4 py-3">Valor</th>
                <th className="px-4 py-3 hidden md:table-cell">Pagamento</th>
                <th className="px-4 py-3 w-24 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/25">
              {sorted.map((r) => (
                <tr key={r.id} className="hover:bg-surface-container-low/40">
                  <td className="px-4 py-3 tabular-nums text-on-surface-variant whitespace-nowrap">
                    {effectiveDisplayDate(r)}
                  </td>
                  <td className="px-4 py-3 font-medium text-on-surface">{r.patient_name}</td>
                  {showUnit ? (
                    <td className="px-4 py-3 text-on-surface-variant hidden md:table-cell max-w-[140px] truncate">
                      {locationLabel(r.location_name)}
                    </td>
                  ) : null}
                  <td className="px-4 py-3 text-on-surface-variant hidden lg:table-cell">
                    {r.professional_name ?? '—'}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex rounded-lg px-2 py-0.5 text-xs font-semibold ${
                        r.billing_was_charged === null
                          ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                          : r.billing_was_charged
                            ? 'bg-green-500/15 text-green-800 dark:text-green-300'
                            : 'bg-outline-variant/25 text-on-surface-variant'
                      }`}
                    >
                      {billingStatusLabel(r)}
                    </span>
                  </td>
                  <td className="px-4 py-3 tabular-nums">{formatMoney(r.billing_amount_cents)}</td>
                  <td className="px-4 py-3 text-on-surface-variant hidden md:table-cell max-w-[180px] truncate">
                    {paymentLabel(r)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => setEditTarget(r)}
                      className="inline-flex items-center gap-1 rounded-lg border border-outline-variant/40 px-2.5 py-1.5 text-xs font-semibold text-primary hover:bg-primary/10 cursor-pointer"
                    >
                      <PencilLine className="w-3.5 h-3.5" aria-hidden />
                      Editar
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {editTarget ? (
        <FinalizeConsultationBillingModal
          request={editTarget}
          heading="Editar cobrança"
          submitLabel="Salvar"
          showReturnReminder={false}
          submitBilling={(payload) => saveConsultationBilling(editTarget.id, payload.billing)}
          onClose={() => setEditTarget(null)}
          onSuccess={() => {
            setEditTarget(null)
            router.refresh()
          }}
        />
      ) : null}
    </>
  )
}
