'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Bell, Loader2, MessageCircle, PenLine } from 'lucide-react'
import {
  registerManualPatientNotification,
  type PatientNotificationLogEntry,
} from '@/lib/actions/patient-notifications'

function formatOccurredAt(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function ChannelBadge({ channel }: { channel: PatientNotificationLogEntry['channel'] }) {
  if (channel === 'whatsapp') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-primary/25 bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">
        <MessageCircle className="h-3 w-3" />
        WhatsApp
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:border-amber-800 dark:bg-amber-900/20 dark:text-amber-400">
      <PenLine className="h-3 w-3" />
      Manual
    </span>
  )
}

export function PatientNotificationLogPanel({
  patientPhone,
  patientName,
  entries,
}: {
  patientPhone: string
  patientName: string
  entries: PatientNotificationLogEntry[]
}) {
  const router = useRouter()
  const [showForm, setShowForm] = useState(false)
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  const visibleEntries = entries.slice(0, 20)

  function handleRegister(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    startTransition(async () => {
      const res = await registerManualPatientNotification(patientPhone, patientName, note)
      if ('error' in res && res.error) {
        setError(res.error)
        return
      }
      setNote('')
      setShowForm(false)
      router.refresh()
    })
  }

  return (
    <div className="rounded-3xl border border-outline-variant/50 bg-surface-container-lowest shadow-ambient overflow-hidden">
      <div className="px-6 py-4 border-b border-outline-variant/30 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Bell className="w-4 h-4 text-primary" />
          <h3 className="text-sm font-bold text-on-surface uppercase tracking-wide">Avisos enviados</h3>
        </div>
        <button
          type="button"
          onClick={() => {
            setShowForm((v) => !v)
            setError(null)
          }}
          className="inline-flex items-center gap-1.5 rounded-xl border border-outline-variant/40 px-3 py-1.5 text-xs font-semibold text-on-surface hover:bg-surface-container-low transition-colors cursor-pointer"
        >
          <PenLine className="h-3.5 w-3.5" />
          Registrar aviso manual
        </button>
      </div>

      {showForm ? (
        <form onSubmit={handleRegister} className="px-6 py-4 border-b border-outline-variant/20 space-y-3 bg-surface-container-low/40">
          <label className="block text-xs font-semibold text-on-surface-variant">
            Observação (opcional)
          </label>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={2}
            maxLength={500}
            placeholder="Ex.: Liguei e combinei retorno em 2 semanas."
            className="w-full rounded-xl border border-outline-variant/40 bg-surface-container px-3 py-2.5 text-sm text-on-surface placeholder:text-outline focus:outline-none focus:border-primary/60 transition-colors resize-y min-h-[72px]"
          />
          {error ? <p className="text-xs text-error">{error}</p> : null}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                setShowForm(false)
                setError(null)
              }}
              className="rounded-xl border border-outline-variant/40 px-3 py-2 text-xs font-semibold text-on-surface-variant hover:bg-surface-container-highest/60 transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isPending}
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-3 py-2 text-xs font-semibold text-on-primary hover:opacity-90 transition-opacity disabled:opacity-50 cursor-pointer"
            >
              {isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              Salvar aviso
            </button>
          </div>
        </form>
      ) : null}

      <div className="px-6 py-4">
        {visibleEntries.length === 0 ? (
          <p className="text-sm text-on-surface-variant italic">
            Nenhum aviso registrado para este paciente.
          </p>
        ) : (
          <ul className="space-y-3">
            {visibleEntries.map((entry) => (
              <li
                key={entry.id}
                className="flex flex-wrap items-start gap-x-3 gap-y-1 rounded-2xl border border-outline-variant/25 bg-surface-container-low px-3 py-2.5"
              >
                <span className="text-xs text-outline shrink-0 min-w-[120px]">
                  {formatOccurredAt(entry.occurredAt)}
                </span>
                <ChannelBadge channel={entry.channel} />
                <span className="text-sm font-medium text-on-surface flex-1 min-w-[140px]">
                  {entry.label}
                </span>
                {entry.detail ? (
                  <span className="w-full text-xs text-on-surface-variant pl-0 sm:pl-[132px]">
                    {entry.detail}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
