'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { AlertCircle, Check, Loader2, Pencil, X } from 'lucide-react'
import { formatBrazilPhoneInput } from '@/lib/phone/format-brazil-phone-input'
import { normalizePatientNameInput } from '@/lib/patients/normalize-patient-name'
import { formatCPF } from '@/lib/validation/br-format'
import { digitsOnly } from '@/lib/validation/br-tax-id'
import { updatePatientProfile } from '@/lib/actions/business-patient-profile'
import { CpfUnifyBanner } from '@/components/prontuario/CpfUnifyBanner'
import { patientWorkspaceUrl } from '@/lib/patients/patient-workspace-url'

type Props = {
  patientName: string
  patientPhone: string
  cpfDigits: string | null
  city?: string | null
  businessPatientId: string | null
  manualPatientId?: string | null
  patientsBasePath: string
  /** Classes do botão que abre o painel (ex.: altura full-width no mobile). */
  triggerClassName?: string
}

export function EditPatientPanel({
  patientName,
  patientPhone,
  cpfDigits,
  city: initialCity = null,
  businessPatientId,
  manualPatientId,
  patientsBasePath,
  triggerClassName,
}: Props) {
  const router = useRouter()
  const [isOpen, setIsOpen] = useState(false)
  const [phone, setPhone] = useState(formatBrazilPhoneInput(patientPhone))
  const [cpf, setCpf] = useState(cpfDigits ? formatCPF(cpfDigits) : '')
  const [city, setCity] = useState(initialCity ?? '')
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)
  const [isPending, startTransition] = useTransition()

  function openForm() {
    setPhone(formatBrazilPhoneInput(patientPhone))
    setCpf(cpfDigits ? formatCPF(cpfDigits) : '')
    setCity(initialCity ?? '')
    setError(null)
    setSuccess(false)
    setIsOpen(true)
  }

  function closeForm() {
    if (isPending) return
    setIsOpen(false)
    setError(null)
    setSuccess(false)
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError(null)
    setSuccess(false)

    const fd = new FormData(e.currentTarget)
    const submittedName = String(fd.get('patient_name') ?? '')
    const submittedPhone = String(fd.get('patient_phone') ?? phone)
    const submittedCpf = String(fd.get('patient_cpf') ?? cpf)
    const submittedCity = String(fd.get('patient_city') ?? city)

    startTransition(async () => {
      const res = await updatePatientProfile({
        businessPatientId,
        currentPhone: patientPhone,
        currentName: patientName,
        newName: submittedName,
        newPhone: submittedPhone,
        cpfRaw: submittedCpf,
        city: submittedCity,
        manualPatientId,
      })

      if ('error' in res) {
        setError(res.error)
        return
      }

      if ('cpfConflict' in res) {
        setError(
          `CPF já cadastrado para ${res.existingPatient.canonical_name}. Use "Unificar paciente" abaixo ou remova o CPF.`,
        )
        return
      }

      setSuccess(true)
      setIsOpen(false)
      router.refresh()

      if (res.clientKey) {
        const archiveMatch = patientsBasePath.match(/\/patients\/archive\/([^/?#]+)/)
        router.push(
          patientWorkspaceUrl({
            clientKey: res.clientKey,
            archiveProfId: archiveMatch?.[1] ?? null,
          }),
        )
      }
    })
  }

  const cpfForBanner = digitsOnly(cpf)

  return (
    <>
      <div className="flex min-w-0 flex-col gap-1.5">
        <button
          type="button"
          onClick={openForm}
          className={
            triggerClassName ??
            'inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-outline-variant/50 bg-surface px-3 py-1.5 text-xs font-semibold text-on-surface-variant transition-colors hover:bg-surface-container-high/60 hover:text-on-surface'
          }
        >
          <Pencil className="h-3.5 w-3.5 shrink-0" aria-hidden />
          Editar cadastro
        </button>

        {success && !isOpen ? (
          <span className="inline-flex items-center gap-1 text-xs font-medium text-primary">
            <Check className="h-3.5 w-3.5" aria-hidden />
            Cadastro atualizado
          </span>
        ) : null}
      </div>

      {isOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 backdrop-blur-sm sm:items-center"
          onClick={closeForm}
        >
          <div
            className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border border-outline-variant/40 bg-surface shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-outline-variant/30 px-5 py-4">
              <div className="flex items-center gap-2">
                <Pencil className="h-4 w-4 text-primary" />
                <span className="text-sm font-bold text-on-surface">Editar paciente</span>
              </div>
              <button
                type="button"
                onClick={closeForm}
                disabled={isPending}
                className="cursor-pointer text-on-surface-variant transition-colors hover:text-on-surface disabled:opacity-50"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3 px-5 py-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-on-surface-variant">
                  Nome completo *
                </label>
                <input
                  type="text"
                  name="patient_name"
                  defaultValue={patientName}
                  onBlur={(e) => {
                    e.currentTarget.value = normalizePatientNameInput(e.currentTarget.value)
                  }}
                  required
                  autoFocus
                  autoComplete="off"
                  spellCheck={false}
                  maxLength={200}
                  className="w-full rounded-xl border border-outline-variant/40 bg-surface-container px-3 py-2.5 text-sm text-on-surface placeholder:text-outline focus:border-primary/60 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-on-surface-variant">
                  Telefone / WhatsApp *
                </label>
                <input
                  type="tel"
                  name="patient_phone"
                  inputMode="numeric"
                  value={phone}
                  onChange={(e) => setPhone(formatBrazilPhoneInput(e.target.value))}
                  required
                  className="w-full rounded-xl border border-outline-variant/40 bg-surface-container px-3 py-2.5 text-sm text-on-surface placeholder:text-outline focus:border-primary/60 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-on-surface-variant">
                  CPF <span className="font-normal text-outline">(opcional)</span>
                </label>
                <input
                  type="text"
                  name="patient_cpf"
                  inputMode="numeric"
                  value={cpf}
                  onChange={(e) => setCpf(formatCPF(e.target.value))}
                  placeholder="000.000.000-00"
                  className="w-full rounded-xl border border-outline-variant/40 bg-surface-container px-3 py-2.5 text-sm text-on-surface placeholder:text-outline focus:border-primary/60 focus:outline-none"
                />
                <p className="mt-1 text-[11px] leading-relaxed text-outline">
                  Facilita identificar o paciente e unificar histórico quando o mesmo CPF aparece em
                  cadastros diferentes.
                </p>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-on-surface-variant">
                  Cidade <span className="font-normal text-outline">(opcional)</span>
                </label>
                <input
                  type="text"
                  name="patient_city"
                  autoComplete="address-level2"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="São Paulo"
                  className="w-full rounded-xl border border-outline-variant/40 bg-surface-container px-3 py-2.5 text-sm text-on-surface placeholder:text-outline focus:border-primary/60 focus:outline-none"
                />
              </div>

              {cpfForBanner.length === 11 ? (
                <CpfUnifyBanner
                  cpf={cpf}
                  patientPhone={phone}
                  patientName={patientName}
                  currentPatientId={businessPatientId}
                />
              ) : null}

              {error ? (
                <div className="flex items-start gap-1.5 text-xs text-error">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{error}</span>
                </div>
              ) : null}

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={closeForm}
                  disabled={isPending}
                  className="flex-1 cursor-pointer rounded-xl border border-outline-variant/40 py-2.5 text-sm font-semibold text-on-surface-variant transition-colors hover:bg-surface-container-highest/60 disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary py-2.5 text-sm font-semibold text-on-primary transition-opacity hover:opacity-90 disabled:opacity-50"
                >
                  {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Salvar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </>
  )
}
