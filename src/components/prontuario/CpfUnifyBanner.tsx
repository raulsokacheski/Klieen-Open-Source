'use client'

import { useEffect, useState, useTransition } from 'react'
import { AlertCircle, Link2, Loader2 } from 'lucide-react'
import type { BusinessPatientSummary } from '@/lib/patients/business-patient'
import { lookupPatientByCpf } from '@/lib/actions/business-patient'
import { linkPatientToCanonical } from '@/lib/actions/business-patient-merge'
import { digitsOnly, isValidCPFDigits } from '@/lib/validation/br-tax-id'
import { buildBusinessPatientClientKey } from '@/lib/patients/business-patient'

function formatPhoneDisplay(phone: string) {
  const d = digitsOnly(phone)
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`
  return phone
}

export function CpfUnifyBanner({
  cpf,
  patientPhone,
  patientName,
  currentPatientId,
  onUnified,
}: {
  cpf: string
  patientPhone: string
  patientName: string
  currentPatientId?: string | null
  onUnified?: (patientId: string) => void
}) {
  const [match, setMatch] = useState<BusinessPatientSummary | null>(null)
  const [isSame, setIsSame] = useState(false)
  const [dismissed, setDismissed] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  useEffect(() => {
    const digits = digitsOnly(cpf)
    if (digits.length !== 11 || !isValidCPFDigits(digits)) {
      setMatch(null)
      return
    }

    const timer = setTimeout(() => {
      void lookupPatientByCpf(digits, currentPatientId).then(res => {
        if (res.found && !res.isSamePatient) {
          setMatch(res.patient)
          setIsSame(false)
          setDismissed(false)
        } else {
          setMatch(null)
          setIsSame(res.found && res.isSamePatient)
        }
      })
    }, 400)

    return () => clearTimeout(timer)
  }, [cpf, currentPatientId])

  if (!match || dismissed || isSame) return null

  function handleUnify() {
    setError(null)
    startTransition(async () => {
      const res = await linkPatientToCanonical({
        targetPatientId: match!.id,
        sourcePhone: patientPhone,
        sourceName: patientName,
      })
      if ('error' in res) {
        setError(res.error)
        return
      }
      onUnified?.(res.patientId)
      setDismissed(true)
      if (typeof window !== 'undefined') {
        const key = buildBusinessPatientClientKey(res.patientId)
        window.location.href = `/p/dashboard/patients?clientid=${encodeURIComponent(key)}`
      }
    })
  }

  return (
    <div className="rounded-xl border border-amber-300/60 bg-amber-50/80 px-4 py-3 dark:border-amber-700/50 dark:bg-amber-950/30">
      <div className="flex items-start gap-2">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400" />
        <div className="min-w-0 flex-1 space-y-2">
          <p className="text-sm text-on-surface">
            CPF já cadastrado para{' '}
            <span className="font-semibold">{match.canonical_name}</span>
            {match.canonical_phone ? ` — ${formatPhoneDisplay(match.canonical_phone)}` : ''}.
            {match.aliases.length > 1 ? ` (${match.aliases.length} identidades vinculadas)` : ''}
          </p>
          <p className="text-xs text-on-surface-variant">
            Unificar combina histórico de atendimentos e prontuários neste cadastro.
          </p>
          {error && <p className="text-xs text-error">{error}</p>}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={isPending}
              onClick={handleUnify}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary hover:opacity-90 disabled:opacity-50"
            >
              {isPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Link2 className="h-3.5 w-3.5" />
              )}
              Unificar paciente
            </button>
            <button
              type="button"
              disabled={isPending}
              onClick={() => setDismissed(true)}
              className="cursor-pointer rounded-xl border border-outline-variant/50 px-3 py-1.5 text-xs font-semibold text-on-surface-variant hover:bg-surface-container-high/50"
            >
              Manter separado
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
