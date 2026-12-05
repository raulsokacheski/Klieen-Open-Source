'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Link2, Loader2, X } from 'lucide-react'
import { PatientSearchCombobox, invalidatePatientSearchListCache } from '@/components/patients/PatientSearchCombobox'
import { mergeBusinessPatients } from '@/lib/actions/business-patient-merge'
import type { BusinessPatientSearchItem } from '@/lib/actions/business-patient-search'
import { buildBusinessPatientClientKey } from '@/lib/patients/business-patient'
import { formatCPF } from '@/lib/validation/br-format'

function formatPhoneDisplay(phone: string) {
  let d = phone.replace(/\D/g, '')
  if (d.startsWith('55') && (d.length === 12 || d.length === 13)) d = d.slice(2)
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`
  return phone
}

export type UnifyPatientSource = {
  id: string
  name: string
  phone: string
  cpfDigits?: string | null
  bookingCount?: number
}

type UnifyPatientModalProps = {
  source: UnifyPatientSource
  /** Pacientes da busca ficam restritos a este profissional. */
  professionalId?: string | null
  onClose: () => void
  onUnified?: (targetPatientId: string) => void
  /** When true, after merge navigate to patients page for the target */
  redirectToPatients?: boolean
}

export function UnifyPatientModal({
  source,
  professionalId = null,
  onClose,
  onUnified,
  redirectToPatients = true,
}: UnifyPatientModalProps) {
  const router = useRouter()
  const [target, setTarget] = useState<BusinessPatientSearchItem | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  function handleConfirm() {
    if (!target) return
    setError(null)
    startTransition(async () => {
      const res = await mergeBusinessPatients({
        sourcePatientId: source.id,
        targetPatientId: target.id,
      })
      if ('error' in res) {
        setError(res.error)
        return
      }
      invalidatePatientSearchListCache(professionalId)
      onUnified?.(res.patientId)
      if (redirectToPatients) {
        const key = buildBusinessPatientClientKey(res.patientId)
        router.push(`/p/dashboard/patients?clientid=${encodeURIComponent(key)}`)
        router.refresh()
      } else {
        router.refresh()
      }
      onClose()
    })
  }

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-inverse-surface/50 p-4 backdrop-blur-sm"
      onPointerDown={onClose}
    >
      <div
        className="w-full max-w-md overflow-hidden rounded-2xl border border-outline-variant/40 bg-surface-container-lowest shadow-2xl"
        onPointerDown={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="unify-patient-title"
      >
        <div className="flex items-start justify-between gap-2 border-b border-outline-variant/20 px-4 py-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-outline">Pacientes</p>
            <h2 id="unify-patient-title" className="text-base font-bold text-on-surface">
              Unificar cadastros
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl text-outline hover:bg-surface-container-high"
            aria-label="Fechar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-4">
          <div className="rounded-2xl border border-outline-variant/30 bg-surface-container-low/60 px-3 py-2.5">
            <p className="text-[10px] font-bold uppercase tracking-wide text-outline">Cadastro atual (será absorvido)</p>
            <p className="mt-1 text-sm font-semibold text-on-surface">{source.name}</p>
            <p className="text-xs text-on-surface-variant">{formatPhoneDisplay(source.phone)}</p>
            {source.cpfDigits ? (
              <p className="text-xs text-on-surface-variant">CPF {formatCPF(source.cpfDigits)}</p>
            ) : null}
            {typeof source.bookingCount === 'number' ? (
              <p className="text-xs text-outline">
                {source.bookingCount} agendamento{source.bookingCount !== 1 ? 's' : ''}
              </p>
            ) : null}
          </div>

          <PatientSearchCombobox
            label="Manter neste cadastro"
            professionalId={professionalId}
            searchScope="business"
            excludePatientId={source.id}
            placeholder="Buscar o outro cadastro…"
            onSelect={setTarget}
          />

          {target ? (
            <div className="rounded-2xl border border-primary/30 bg-primary/5 px-3 py-2.5">
              <p className="text-[10px] font-bold uppercase tracking-wide text-primary">Destino (permanece)</p>
              <p className="mt-1 text-sm font-semibold text-on-surface">{target.canonical_name}</p>
              <p className="text-xs text-on-surface-variant">
                {formatPhoneDisplay(target.canonical_phone)}
              </p>
              {target.cpf_digits ? (
                <p className="text-xs text-on-surface-variant">CPF {formatCPF(target.cpf_digits)}</p>
              ) : null}
              <p className="text-xs text-outline">
                {target.booking_count} agendamento{target.booking_count !== 1 ? 's' : ''}
              </p>
            </div>
          ) : null}

          <p className="text-xs leading-snug text-on-surface-variant">
            Agendamentos, prontuários, fichas clínicas, documentos e arquivos externos do cadastro
            atual passam para o destino. O cadastro atual é removido.
          </p>

          {error ? <p className="text-xs font-medium text-error">{error}</p> : null}

          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 cursor-pointer rounded-xl border border-outline-variant/40 px-3 py-2.5 text-sm font-semibold text-on-surface hover:bg-surface-container-high"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={!target || pending}
              onClick={handleConfirm}
              className="inline-flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary px-3 py-2.5 text-sm font-bold text-on-primary disabled:opacity-60"
            >
              {pending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> Unificando…
                </>
              ) : (
                <>
                  <Link2 className="h-4 w-4" /> Unificar
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
