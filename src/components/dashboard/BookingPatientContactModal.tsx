'use client'

import { useEffect, useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { AlertCircle, Check, Loader2, Pencil, X } from 'lucide-react'
import type { BookingRequest } from '@/lib/actions/booking-request'
import {
  getBookingPatientCity,
  updateBookingPatientContact,
} from '@/lib/actions/booking-request'
import { formatBrazilPhoneInput } from '@/lib/phone/format-brazil-phone-input'
import { normalizePatientNameInput } from '@/lib/patients/normalize-patient-name'

const PATIENT_DATA_HIDDEN_PHONE = 'Dados ocultados pelo paciente'

function formatPhone(p: string): string {
  let d = p.replace(/\D/g, '')
  if (d.startsWith('55') && (d.length === 12 || d.length === 13)) d = d.slice(2)
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`
  return p
}

function useBodyScrollLock(locked: boolean) {
  useEffect(() => {
    if (!locked) return
    const scrollY = window.scrollY
    const { style } = document.body
    const prevOverflow = style.overflow
    const prevPosition = style.position
    const prevTop = style.top
    const prevWidth = style.width

    style.overflow = 'hidden'
    style.position = 'fixed'
    style.top = `-${scrollY}px`
    style.width = '100%'

    return () => {
      style.overflow = prevOverflow
      style.position = prevPosition
      style.top = prevTop
      style.width = prevWidth
      window.scrollTo(0, scrollY)
    }
  }, [locked])
}

export type BookingPatientContactPatch = Pick<
  BookingRequest,
  'patient_name' | 'patient_phone' | 'patient_convenio' | 'notes'
> & {
  patient_city?: string | null
}

type Props = {
  request: BookingRequest
  onClose: () => void
  onSaved?: (patch: BookingPatientContactPatch) => void
  initialMode?: 'view' | 'edit'
}

function BookingPatientDataView({
  request,
  city,
}: {
  request: BookingRequest
  city: string | null
}) {
  const notes = request.notes?.trim()

  return (
    <dl className="space-y-1.5 border-b border-outline-variant/20 px-3 py-2 text-[13px]">
      <div className="flex items-baseline justify-between gap-3">
        <dt className="shrink-0 text-[10px] font-semibold uppercase tracking-wide text-outline">Nome</dt>
        <dd className="min-w-0 break-words text-right font-medium text-on-surface">{request.patient_name}</dd>
      </div>
      <div className="flex items-baseline justify-between gap-3">
        <dt className="shrink-0 text-[10px] font-semibold uppercase tracking-wide text-outline">Telefone</dt>
        <dd className="min-w-0 text-right font-medium text-on-surface tabular-nums">
          {request.patient_phone ? formatPhone(request.patient_phone) : '—'}
        </dd>
      </div>
      <div className="flex items-baseline justify-between gap-3">
        <dt className="shrink-0 text-[10px] font-semibold uppercase tracking-wide text-outline">Cidade</dt>
        <dd className="min-w-0 break-words text-right text-on-surface">
          {city?.trim() ? city.trim() : 'Não informada'}
        </dd>
      </div>
      <div className="flex items-baseline justify-between gap-3">
        <dt className="shrink-0 text-[10px] font-semibold uppercase tracking-wide text-outline">Convênio</dt>
        <dd className="min-w-0 break-words text-right text-on-surface">
          {request.patient_convenio?.trim() ? request.patient_convenio.trim() : 'Não informado'}
        </dd>
      </div>
      <div>
        <dt className="text-[10px] font-semibold uppercase tracking-wide text-outline">Observações</dt>
        <dd className="mt-0.5 line-clamp-3 whitespace-pre-wrap break-words text-[12px] leading-snug text-on-surface-variant">
          {notes && notes.length > 0 ? notes : 'Nenhuma mensagem enviada.'}
        </dd>
      </div>
    </dl>
  )
}

export function BookingPatientContactModal({
  request,
  onClose,
  onSaved,
  initialMode = 'view',
}: Props) {
  const router = useRouter()
  const isDataHidden = request.patient_phone === PATIENT_DATA_HIDDEN_PHONE
  const canEdit = !isDataHidden

  const [mode, setMode] = useState<'view' | 'edit'>(initialMode === 'edit' && canEdit ? 'edit' : 'view')
  const [displayRequest, setDisplayRequest] = useState(request)
  const [phone, setPhone] = useState(formatBrazilPhoneInput(request.patient_phone))
  const [city, setCity] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)
  const [isPending, startTransition] = useTransition()
  const modeRef = useRef(mode)
  modeRef.current = mode
  const requestIdRef = useRef(request.id)

  useBodyScrollLock(true)

  useEffect(() => {
    const bookingChanged = requestIdRef.current !== request.id
    requestIdRef.current = request.id

    if (modeRef.current === 'edit' && !bookingChanged) {
      return
    }

    setDisplayRequest(request)
    setPhone(formatBrazilPhoneInput(request.patient_phone))
    setMode(initialMode === 'edit' && canEdit ? 'edit' : 'view')
    setError(null)
    setSuccess(false)
  }, [request, initialMode, canEdit])

  useEffect(() => {
    let cancelled = false
    void (async () => {
      const res = await getBookingPatientCity(request.id)
      if (cancelled || 'error' in res) return
      setCity(res.city ?? '')
    })()
    return () => {
      cancelled = true
    }
  }, [request.id])

  function openEdit() {
    if (!canEdit) return
    setPhone(formatBrazilPhoneInput(displayRequest.patient_phone))
    setError(null)
    setSuccess(false)
    setMode('edit')
  }

  function cancelEdit() {
    if (isPending) return
    setPhone(formatBrazilPhoneInput(displayRequest.patient_phone))
    setError(null)
    setMode('view')
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError(null)
    setSuccess(false)

    const fd = new FormData(e.currentTarget)
    const submittedName = String(fd.get('patient_name') ?? '')
    const submittedPhone = String(fd.get('patient_phone') ?? phone)
    const submittedConvenio = String(fd.get('patient_convenio') ?? '')
    const submittedNotes = String(fd.get('notes') ?? '')
    const submittedCity = String(fd.get('patient_city') ?? city)

    startTransition(async () => {
      const res = await updateBookingPatientContact(request.id, submittedName, submittedPhone, {
        patientConvenio: submittedConvenio,
        notes: submittedNotes,
        patientCity: submittedCity,
      })
      if ('error' in res) {
        setError(res.error)
        return
      }

      setSuccess(true)
      setMode('view')
      const patch: BookingPatientContactPatch = {
        patient_name: res.patientName,
        patient_phone: res.patientPhone,
        patient_convenio: res.patientConvenio,
        notes: res.notes,
        patient_city: res.patientCity,
      }
      setDisplayRequest((prev) => ({
        ...prev,
        patient_name: patch.patient_name,
        patient_phone: patch.patient_phone,
        patient_convenio: patch.patient_convenio,
        notes: patch.notes,
      }))
      setCity(res.patientCity ?? '')
      onSaved?.(patch)
      router.refresh()
    })
  }

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm overscroll-none touch-none"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isPending) onClose()
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="booking-patient-contact-title"
    >
      <div className="relative flex w-full max-w-[min(100%,22rem)] max-h-[min(90dvh,36rem)] flex-col overflow-hidden rounded-2xl border border-outline-variant/40 bg-surface-container-low shadow-xl dark:bg-surface-container-low">
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-outline-variant/30 bg-surface-container-low px-4 py-3 dark:bg-surface-container-low">
          <div className="min-w-0">
            <h2 id="booking-patient-contact-title" className="text-base font-bold text-on-surface">
              {mode === 'edit' ? 'Editar dados' : 'Dados do paciente'}
            </h2>
            {mode === 'view' ? (
              <p className="truncate text-xs text-on-surface-variant">{displayRequest.patient_name}</p>
            ) : (
              <p className="text-xs text-on-surface-variant">
                Nome, telefone, cidade, convênio e observações deste agendamento.
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isPending}
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl text-on-surface-variant transition-colors hover:bg-surface-container-highest disabled:opacity-50"
            aria-label="Fechar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {isDataHidden && mode === 'view' ? (
          <div className="mx-4 mt-3 flex items-start gap-2 rounded-xl border border-error/30 bg-error-container/20 px-3 py-2.5 text-xs text-error">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            Os dados de contato foram ocultados pelo paciente e não podem ser editados.
          </div>
        ) : null}

        <div className="min-h-0 flex-1 overflow-y-auto">
          {mode === 'view' ? (
            <>
              <BookingPatientDataView request={displayRequest} city={city} />
              {success ? (
                <div className="mx-4 flex items-center gap-1.5 py-2 text-xs font-medium text-primary">
                  <Check className="h-3.5 w-3.5" />
                  Dados atualizados
                </div>
              ) : null}
            </>
          ) : (
            <form id="booking-patient-contact-form" onSubmit={handleSubmit} className="space-y-3 px-4 py-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-on-surface-variant">
                  Nome completo *
                </label>
                <input
                  type="text"
                  name="patient_name"
                  defaultValue={displayRequest.patient_name}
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
                  Cidade
                </label>
                <input
                  type="text"
                  name="patient_city"
                  defaultValue={city}
                  autoComplete="address-level2"
                  maxLength={100}
                  className="w-full rounded-xl border border-outline-variant/40 bg-surface-container px-3 py-2.5 text-sm text-on-surface placeholder:text-outline focus:border-primary/60 focus:outline-none"
                  placeholder="Opcional"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-on-surface-variant">
                  Convênio
                </label>
                <input
                  type="text"
                  name="patient_convenio"
                  defaultValue={displayRequest.patient_convenio ?? ''}
                  autoComplete="off"
                  maxLength={200}
                  className="w-full rounded-xl border border-outline-variant/40 bg-surface-container px-3 py-2.5 text-sm text-on-surface placeholder:text-outline focus:border-primary/60 focus:outline-none"
                  placeholder="Opcional"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-on-surface-variant">
                  Observações
                </label>
                <textarea
                  name="notes"
                  defaultValue={displayRequest.notes ?? ''}
                  rows={3}
                  maxLength={200}
                  className="w-full resize-none rounded-xl border border-outline-variant/40 bg-surface-container px-3 py-2.5 text-sm text-on-surface placeholder:text-outline focus:border-primary/60 focus:outline-none"
                  placeholder="Opcional (máx. 200)"
                />
              </div>
              {error ? (
                <div className="flex items-start gap-1.5 text-xs text-error">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{error}</span>
                </div>
              ) : null}
            </form>
          )}
        </div>

        <div className="space-y-2 border-t border-outline-variant/30 bg-surface-container-low p-4 dark:bg-surface-container-low">
          {mode === 'view' ? (
            <>
              {canEdit ? (
                <button
                  type="button"
                  onClick={openEdit}
                  className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-outline-variant/50 bg-surface py-2.5 text-sm font-semibold text-on-surface transition-colors hover:bg-surface-container-high"
                >
                  <Pencil className="h-4 w-4" />
                  Editar dados
                </button>
              ) : null}
              <button
                type="button"
                onClick={onClose}
                className="w-full cursor-pointer rounded-xl bg-primary py-2.5 text-sm font-semibold text-on-primary hover:opacity-95"
              >
                Fechar
              </button>
            </>
          ) : (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={cancelEdit}
                disabled={isPending}
                className="flex-1 cursor-pointer rounded-xl border border-outline-variant/40 py-2.5 text-sm font-semibold text-on-surface-variant transition-colors hover:bg-surface-container-highest/60 disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="submit"
                form="booking-patient-contact-form"
                disabled={isPending}
                className="flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary py-2.5 text-sm font-semibold text-on-primary transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Salvar'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
