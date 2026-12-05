'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { CheckCircle2, MessageCircle, XCircle } from 'lucide-react'
import {
  cancelConsultationRecall,
  markConsultationRecallCompleted,
  type ConsultationRecallFilter,
  type ConsultationRecallRow,
} from '@/lib/actions/consultation-recalls'
import {
  formatDueDatePt,
  periodLabelMonths,
  recallStatusLabel,
} from '@/lib/notifications/return-reminder-utils'
import { buildWhatsAppMeUrl } from '@/lib/phone/normalize-brazil-phone'

const FILTERS: { id: ConsultationRecallFilter; label: string }[] = [
  { id: 'overdue', label: 'Vencidos' },
  { id: 'upcoming', label: 'Próximos 30 dias' },
  { id: 'notified', label: 'Notificados' },
  { id: 'completed', label: 'Concluídos' },
]

function whatsAppHref(phone: string): string {
  return buildWhatsAppMeUrl(phone) ?? `https://wa.me/${phone.replace(/\D/g, '')}`
}

function formatPhoneDisplay(phone: string): string {
  const d = phone.replace(/\D/g, '')
  if (d.length === 13 && d.startsWith('55')) {
    return `+${d.slice(0, 2)} (${d.slice(2, 4)}) ${d.slice(4, 9)}-${d.slice(9)}`
  }
  return phone
}

export function ConsultationRecallsReportClient({
  initialFilter,
  initialRows,
  overdueCount,
  upcomingCount,
  basePath = '/b/dashboard/reports/retornos',
  showProfessionalColumn = true,
}: {
  initialFilter: ConsultationRecallFilter
  initialRows: ConsultationRecallRow[]
  overdueCount: number
  upcomingCount: number
  basePath?: string
  showProfessionalColumn?: boolean
}) {
  const [filter, setFilter] = useState(initialFilter)
  const [rows, setRows] = useState(initialRows)
  const [pendingId, setPendingId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [, startTransition] = useTransition()

  function runAction(id: string, action: () => Promise<{ error?: string } | { success: true }>) {
    setPendingId(id)
    setError(null)
    startTransition(async () => {
      const res = await action()
      setPendingId(null)
      if ('error' in res && res.error) {
        setError(res.error)
        return
      }
      setRows((prev) => prev.filter((r) => r.id !== id))
    })
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <Link
            key={f.id}
            href={`${basePath}?filter=${f.id}`}
            className={[
              'cursor-pointer rounded-xl border px-3 py-2 text-sm font-semibold transition-colors',
              filter === f.id
                ? 'border-primary bg-primary/10 text-primary'
                : 'border-outline-variant/40 text-on-surface-variant hover:border-outline-variant',
            ].join(' ')}
            onClick={() => setFilter(f.id)}
          >
            {f.label}
            {f.id === 'overdue' && overdueCount > 0 ? ` (${overdueCount})` : ''}
            {f.id === 'upcoming' && upcomingCount > 0 ? ` (${upcomingCount})` : ''}
          </Link>
        ))}
      </div>

      {error ? (
        <p className="rounded-xl border border-error/30 bg-error/10 px-3 py-2 text-sm text-error">{error}</p>
      ) : null}

      {rows.length === 0 ? (
        <div className="rounded-2xl border border-outline-variant/30 bg-surface-container-low px-4 py-10 text-center text-sm text-on-surface-variant">
          Nenhum retorno nesta lista.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-outline-variant/35 bg-surface-container-lowest">
          <table className="min-w-full text-sm">
            <thead>
              <tr className="border-b border-outline-variant/25 text-left text-xs uppercase tracking-wide text-on-surface-variant">
                <th className="px-4 py-3 font-semibold">Paciente</th>
                {showProfessionalColumn ? (
                  <th className="px-4 py-3 font-semibold">Profissional</th>
                ) : null}
                <th className="px-4 py-3 font-semibold">Intervalo</th>
                <th className="px-4 py-3 font-semibold">Vencimento</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold text-right">Ações</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-b border-outline-variant/15 last:border-0">
                  <td className="px-4 py-3">
                    <p className="font-semibold text-on-surface">{row.patient_name}</p>
                    <p className="text-xs text-on-surface-variant">{formatPhoneDisplay(row.patient_phone)}</p>
                  </td>
                  {showProfessionalColumn ? (
                    <td className="px-4 py-3 text-on-surface">{row.professional_name ?? '—'}</td>
                  ) : null}
                  <td className="px-4 py-3 text-on-surface">{periodLabelMonths(row.interval_months)}</td>
                  <td className="px-4 py-3 text-on-surface">{formatDueDatePt(row.due_date)}</td>
                  <td className="px-4 py-3 text-on-surface">{recallStatusLabel(row.status)}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-2">
                      <a
                        href={whatsAppHref(row.patient_phone)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-outline-variant/40 px-2 py-1 text-xs font-semibold text-primary hover:bg-primary/5"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        WhatsApp
                      </a>
                      {row.status !== 'completed' && row.status !== 'cancelled' ? (
                        <>
                          <button
                            type="button"
                            disabled={pendingId === row.id}
                            onClick={() => runAction(row.id, () => markConsultationRecallCompleted(row.id))}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-outline-variant/40 px-2 py-1 text-xs font-semibold text-on-surface hover:bg-surface-container-highest disabled:opacity-50"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Concluir
                          </button>
                          <button
                            type="button"
                            disabled={pendingId === row.id}
                            onClick={() => runAction(row.id, () => cancelConsultationRecall(row.id))}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-outline-variant/40 px-2 py-1 text-xs font-semibold text-error hover:bg-error/5 disabled:opacity-50"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Cancelar
                          </button>
                        </>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
