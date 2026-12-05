'use client'

import { useEffect, useMemo, useRef, useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  AlertCircle,
  Loader2,
  MapPin,
  MessageSquare,
  Phone,
  Play,
  Plus,
  User,
  UserCircle2,
  UserRoundPlus,
  X,
} from 'lucide-react'
import {
  createWalkInAndStartSession,
  type ActiveSession,
} from '@/lib/actions/booking-request'
import { PatientSearchCombobox, invalidatePatientSearchListCache } from '@/components/patients/PatientSearchCombobox'
import { NoServiceAvailableDialog } from '@/components/booking/NoServiceAvailableDialog'
import { useLinkedDelegationNav } from '@/app/(dashboard)/LinkedDelegationNavContext'
import {
  noServiceInlineMessage,
  resolveServiceSetupAccess,
} from '@/lib/booking/service-setup-access'
import {
  normalizePatientDisplayName,
  normalizePatientNameInput,
} from '@/lib/patients/normalize-patient-name'
import {
  computeBaseServicesForBookingWithLinks,
  computeEffectiveServicesAtLocation,
  normalizeProfessionalServiceLinks,
  type ProfessionalServiceLinkRow,
} from '@/lib/booking/effective-services'

export type WalkInFormOptions = {
  businessId: string
  services: {
    id: string
    name: string
    duration_min: number
    price_cents: number | null
    location_id?: string | null
    location_ids?: string[] | null
  }[]
  professionals: { id: string; name: string }[]
  locations: { id: string; name: string; is_main: boolean }[]
  preferredProfessionalId?: string | null
  /** Vínculos em `professional_services` — sem isso o select lista o catálogo inteiro. */
  professionalServiceLinks?: ProfessionalServiceLinkRow[]
}

const inputClass =
  'w-full rounded-2xl border border-outline-variant/40 bg-surface-container-high px-4 py-3 text-sm text-on-surface placeholder:text-outline focus:outline-none focus:ring-2 focus:ring-primary/70'

function formatDuration(min: number) {
  if (min < 60) return `${min} min`
  const h = Math.floor(min / 60)
  const m = min % 60
  return m > 0 ? `${h}h ${m}min` : `${h}h`
}

function formatPrice(cents: number) {
  if (cents === 0) return 'Gratuito'
  return (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

function formatServiceOptionLabel(service: WalkInFormOptions['services'][number]) {
  const duration = formatDuration(service.duration_min ?? 30)
  if (service.price_cents === null) return `${service.name} · ${duration}`
  return `${service.name} · ${duration} · ${formatPrice(service.price_cents)}`
}

function formatBrazilPhone(value: string) {
  let digits = value.replace(/\D/g, '')
  if (digits.startsWith('55') && digits.length > 11) digits = digits.slice(2)
  digits = digits.slice(0, 11)
  if (digits.length <= 2) return digits.length ? `(${digits}` : ''
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`
  if (digits.length <= 10) return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`
}

function Field({
  label,
  icon: Icon,
  children,
}: {
  label: string
  icon: React.ComponentType<{ className?: string }>
  children: React.ReactNode
}) {
  return (
    <label className="block">
      <span className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-on-surface-variant">
        <Icon className="h-3.5 w-3.5" />
        {label}
      </span>
      {children}
    </label>
  )
}

type Variant = 'button' | 'fab-secondary' | 'inline' | 'none'

interface WalkInSessionLauncherProps {
  formOptions: WalkInFormOptions
  activeSession?: ActiveSession | null
  initialPatientName?: string | null
  initialPatientPhone?: string | null
  variant?: Variant
  /** Agenda: exige profissional selecionado no filtro */
  requireProfessional?: boolean
  className?: string
  /** When incremented (from unified FAB), opens the walk-in modal */
  openRequest?: { nonce: number } | null
  /** Secretariado e outros perfis sem permissão não iniciam walk-in. */
  allowWalkIn?: boolean
}

export function WalkInSessionLauncher({
  formOptions,
  activeSession = null,
  initialPatientName = null,
  initialPatientPhone = null,
  variant = 'button',
  requireProfessional = false,
  className = '',
  openRequest = null,
  allowWalkIn = true,
}: WalkInSessionLauncherProps) {
  const router = useRouter()
  const serviceSetupAccess = resolveServiceSetupAccess(useLinkedDelegationNav())
  const openRequestConsumedRef = useRef(0)
  const [open, setOpen] = useState(false)
  const [patientName, setPatientName] = useState(initialPatientName ?? '')
  const [patientPhone, setPatientPhone] = useState(
    initialPatientPhone ? formatBrazilPhone(initialPatientPhone) : '',
  )
  const [patientCity, setPatientCity] = useState('')
  const [noContactPhone, setNoContactPhone] = useState(false)
  const [notes, setNotes] = useState('')
  const [selectedServiceId, setSelectedServiceId] = useState('')
  const [selectedProfessionalId, setSelectedProfessionalId] = useState(
    formOptions.preferredProfessionalId ?? '',
  )
  const [selectedLocationId, setSelectedLocationId] = useState(
    () => formOptions.locations.find((l) => l.is_main)?.id ?? formOptions.locations[0]?.id ?? '',
  )
  const [error, setError] = useState<string | null>(null)
  const [showNoServiceDialog, setShowNoServiceDialog] = useState(false)
  const [isPending, startTransition] = useTransition()

  const {
    services,
    professionals,
    locations,
    preferredProfessionalId,
    professionalServiceLinks: professionalServiceLinksProp,
  } = formOptions

  const resolvedProfId = preferredProfessionalId ?? selectedProfessionalId
  const resolvedProfName =
    professionals.find((p) => p.id === resolvedProfId)?.name ?? ''

  const professionalServiceLinks = useMemo(
    () => normalizeProfessionalServiceLinks(professionalServiceLinksProp, {}),
    [professionalServiceLinksProp],
  )

  const filteredServices = useMemo(() => {
    const locationId = selectedLocationId || null
    const baseServices = computeBaseServicesForBookingWithLinks(
      services,
      professionalServiceLinks,
      locationId,
    )
    // Sem vínculos carregados: não liberar o catálogo inteiro (evita serviços de outros profissionais).
    if (professionalServiceLinks.length === 0) return []
    const selectedProfessional = resolvedProfId ? { id: resolvedProfId } : null
    return computeEffectiveServicesAtLocation(
      selectedProfessional,
      locationId,
      baseServices,
      professionalServiceLinks,
    )
  }, [services, professionalServiceLinks, selectedLocationId, resolvedProfId])

  const selectedService = useMemo(
    () => filteredServices.find((s) => s.id === selectedServiceId) ?? null,
    [filteredServices, selectedServiceId],
  )

  const selectedLocation = useMemo(
    () => locations.find((l) => l.id === selectedLocationId) ?? null,
    [locations, selectedLocationId],
  )

  useEffect(() => {
    if (!open) return
    setPatientName(initialPatientName ?? '')
    setPatientPhone(initialPatientPhone ? formatBrazilPhone(initialPatientPhone) : '')
    setPatientCity('')
    setNoContactPhone(false)
    setError(null)
    if (preferredProfessionalId) setSelectedProfessionalId(preferredProfessionalId)
  }, [open, initialPatientName, initialPatientPhone, preferredProfessionalId])

  useEffect(() => {
    if (!open) return
    if (selectedServiceId && filteredServices.some((s) => s.id === selectedServiceId)) return
    setSelectedServiceId(filteredServices[0]?.id ?? '')
  }, [open, filteredServices, selectedServiceId])

  const noProfForAgenda = requireProfessional && !preferredProfessionalId
  const sessionBlocked = Boolean(activeSession)
  const catalogEmpty = services.length === 0
  const noServicesAvailable = filteredServices.length === 0

  const formReady =
    !isPending &&
    !sessionBlocked &&
    patientName.trim().length > 0 &&
    (noContactPhone || patientPhone.replace(/\D/g, '').length >= 10) &&
    (!!resolvedProfId || professionals.length === 0) &&
    !noProfForAgenda

  useEffect(() => {
    if (!open) {
      setShowNoServiceDialog(false)
      return
    }
    if (noServicesAvailable) setShowNoServiceDialog(true)
    else setShowNoServiceDialog(false)
  }, [open, noServicesAvailable])

  useEffect(() => {
    if (!openRequest || openRequest.nonce <= openRequestConsumedRef.current) return
    openRequestConsumedRef.current = openRequest.nonce
    if (noProfForAgenda || sessionBlocked) return
    setOpen(true)
  }, [openRequest, noProfForAgenda, sessionBlocked])

  function handleOpen() {
    if (noProfForAgenda || sessionBlocked) return
    setOpen(true)
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!formReady) return
    if (noServicesAvailable || !selectedService) {
      setShowNoServiceDialog(true)
      return
    }
    setError(null)
    startTransition(async () => {
      const res = await createWalkInAndStartSession({
        patient_name: patientName.trim(),
        patient_phone: noContactPhone ? '' : patientPhone,
        contact_phone_available: !noContactPhone,
        patient_city: patientCity.trim() || undefined,
        service_id: selectedService.id,
        service_name: selectedService.name,
        service_duration_min: selectedService.duration_min ?? 30,
        professional_id: resolvedProfId || undefined,
        professional_name: resolvedProfName || undefined,
        location_id: selectedLocation?.id,
        location_name: selectedLocation?.name,
        notes: notes.trim() || undefined,
      })
      if ('error' in res) {
        setError(res.error)
        return
      }
      invalidatePatientSearchListCache(resolvedProfId || preferredProfessionalId)
      setOpen(false)
      router.push(`/p/atendimento/${res.bookingId}`)
    })
  }

  const triggerTitle = noProfForAgenda
    ? 'Selecione um profissional na agenda para atender agora'
    : sessionBlocked
      ? 'Encerre ou pause a sessão em andamento antes de iniciar outra'
      : 'Atender agora'

  function renderTrigger() {
    if (variant === 'none') return null

    if (variant === 'fab-secondary') {
      return (
        <button
          type="button"
          onClick={handleOpen}
          disabled={noProfForAgenda || sessionBlocked}
          title={triggerTitle}
          className={[
            'fixed z-[45] inline-flex h-14 items-center gap-2 rounded-full px-5 text-sm font-bold shadow-[0_16px_40px_rgba(0,80,97,0.22)] transition-all',
            'right-4 bottom-[calc(5.5rem+4.5rem+env(safe-area-inset-bottom,0px))] md:right-6 md:bottom-[calc(5.5rem+1.5rem)]',
            noProfForAgenda || sessionBlocked
              ? 'cursor-not-allowed bg-surface-container-high text-outline opacity-60'
              : 'cursor-pointer bg-secondary text-on-secondary hover:brightness-110',
            className,
          ].join(' ')}
        >
          <UserRoundPlus className="h-5 w-5" />
          <span className="hidden sm:inline">Atender agora</span>
        </button>
      )
    }

    if (variant === 'inline') {
      return (
        <button
          type="button"
          onClick={handleOpen}
          disabled={sessionBlocked}
          title={triggerTitle}
          className={[
            'inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-on-primary transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50',
            className,
          ].join(' ')}
        >
          <Play className="h-4 w-4 fill-on-primary" />
          Iniciar atendimento
        </button>
      )
    }

    return (
      <button
        type="button"
        onClick={handleOpen}
        disabled={sessionBlocked}
        title={triggerTitle}
        className={[
          'flex w-full cursor-pointer items-center gap-3 rounded-xl px-2.5 py-2.5 text-left text-sm font-semibold text-primary transition-colors hover:bg-primary/10 disabled:cursor-not-allowed disabled:opacity-50',
          className,
        ].join(' ')}
      >
        <UserRoundPlus className="h-4 w-4 shrink-0" />
        <span className="min-w-0 flex-1">Atender agora</span>
      </button>
    )
  }

  if (!allowWalkIn) return null

  return (
    <>
      {renderTrigger()}

      {open ? (
        <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/45 p-0 sm:items-center sm:p-6">
          <div className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-t-[2rem] border border-outline-variant/30 bg-surface-container-lowest shadow-2xl sm:rounded-[2rem]">
            <div className="flex items-center justify-between border-b border-outline-variant/20 px-5 py-4 sm:px-6">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-outline">
                  Sem horário marcado
                </p>
                <h2 className="mt-1 text-lg font-black text-on-surface">Atender agora</h2>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-2xl text-on-surface-variant transition-colors hover:bg-surface-container-high"
                aria-label="Fechar"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col overflow-hidden">
              <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5 sm:p-6">
                {sessionBlocked && activeSession ? (
                  <div className="flex items-start gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-on-surface">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                    <div>
                      <p className="font-semibold">Sessão em andamento</p>
                      <p className="mt-0.5 text-on-surface-variant">
                        Atendendo {activeSession.patient_name}.{' '}
                        <Link
                          href={`/p/atendimento/${activeSession.id}`}
                          className="cursor-pointer font-semibold text-primary underline"
                        >
                          Abrir sessão
                        </Link>
                      </p>
                    </div>
                  </div>
                ) : null}

                <div>
                  <PatientSearchCombobox
                    label="Buscar paciente cadastrado"
                    professionalId={resolvedProfId || preferredProfessionalId || null}
                    inputClassName={inputClass}
                    onSelect={(p) => {
                      setPatientName(normalizePatientDisplayName(p.canonical_name))
                      const phoneDigits = p.canonical_phone?.replace(/\D/g, '') ?? ''
                      if (phoneDigits.length >= 10) {
                        setNoContactPhone(false)
                        setPatientPhone(formatBrazilPhone(p.canonical_phone))
                      } else {
                        setNoContactPhone(true)
                        setPatientPhone('')
                      }
                      setPatientCity(p.city?.trim() ?? '')
                    }}
                  />
                  <p className="mt-1.5 text-[11px] text-on-surface-variant">
                    Ou preencha nome e telefone abaixo para um paciente novo.
                  </p>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Paciente" icon={User}>
                    <input
                      value={patientName}
                      onChange={(e) => setPatientName(normalizePatientNameInput(e.target.value))}
                      placeholder="Nome completo"
                      className={`${inputClass} uppercase`}
                      autoFocus
                    />
                  </Field>
                  {!noContactPhone ? (
                    <Field label="Telefone" icon={Phone}>
                      <input
                        value={patientPhone}
                        onChange={(e) => setPatientPhone(formatBrazilPhone(e.target.value))}
                        placeholder="(11) 99999-9999"
                        className={inputClass}
                      />
                    </Field>
                  ) : null}
                </div>

                <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-outline-variant/30 bg-surface-container-high/40 px-3 py-2.5">
                  <input
                    type="checkbox"
                    checked={noContactPhone}
                    onChange={(e) => {
                      setNoContactPhone(e.target.checked)
                      if (e.target.checked) setPatientPhone('')
                    }}
                    className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer rounded border-outline-variant/50 text-primary focus:ring-primary/70"
                  />
                  <span className="text-[12px] leading-snug text-on-surface-variant">
                    Paciente sem telefone. Confirmações por WhatsApp não serão enviadas ao paciente.
                  </span>
                </label>

                <Field label="Cidade (opcional)" icon={MapPin}>
                  <input
                    type="text"
                    autoComplete="address-level2"
                    value={patientCity}
                    onChange={(e) => setPatientCity(e.target.value)}
                    placeholder="São Paulo"
                    className={inputClass}
                  />
                </Field>

                <Field label="Serviço" icon={Plus}>
                  {noServicesAvailable ? (
                    <div
                      className="mb-2 flex items-start gap-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2.5 text-sm text-on-surface"
                      role="status"
                    >
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                      <p>
                        {noServiceInlineMessage({
                          catalogEmpty,
                          access: serviceSetupAccess,
                        })}
                      </p>
                    </div>
                  ) : null}
                  <select
                    value={selectedServiceId}
                    onChange={(e) => setSelectedServiceId(e.target.value)}
                    className={
                      noServicesAvailable
                        ? `${inputClass} border-amber-500/50`
                        : inputClass
                    }
                  >
                    {noServicesAvailable ? (
                      <option value="">Nenhum serviço disponível</option>
                    ) : (
                      filteredServices.map((s) => (
                        <option key={s.id} value={s.id}>
                          {formatServiceOptionLabel(s)}
                        </option>
                      ))
                    )}
                  </select>
                </Field>

                <div className="grid gap-4 sm:grid-cols-2">
                  {locations.length > 0 ? (
                    <Field label="Unidade" icon={MapPin}>
                      <select
                        value={selectedLocationId}
                        onChange={(e) => setSelectedLocationId(e.target.value)}
                        className={inputClass}
                      >
                        {locations.map((loc) => (
                          <option key={loc.id} value={loc.id}>
                            {loc.name}
                          </option>
                        ))}
                      </select>
                    </Field>
                  ) : null}

                  {professionals.length > 0 ? (
                    <Field label="Profissional" icon={UserCircle2}>
                      {preferredProfessionalId ? (
                        <div
                          className={`${inputClass} flex items-center gap-2 bg-surface-container text-on-surface-variant`}
                        >
                          <UserCircle2 className="h-4 w-4 shrink-0 text-primary" />
                          <span className="font-medium text-on-surface">{resolvedProfName || '—'}</span>
                        </div>
                      ) : (
                        <select
                          value={selectedProfessionalId}
                          onChange={(e) => setSelectedProfessionalId(e.target.value)}
                          className={inputClass}
                        >
                          <option value="">Selecione</option>
                          {professionals.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                        </select>
                      )}
                    </Field>
                  ) : null}
                </div>

                <Field label="Observações (opcional)" icon={MessageSquare}>
                  <textarea
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Notas rápidas sobre o atendimento…"
                    rows={2}
                    maxLength={200}
                    className={`${inputClass} resize-none`}
                  />
                </Field>

                {error ? (
                  <p className="flex items-center gap-2 text-sm font-medium text-error">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    {error}
                  </p>
                ) : null}
              </div>

              <div className="border-t border-outline-variant/20 p-5 sm:p-6">
                <button
                  type="submit"
                  disabled={!formReady}
                  className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-primary py-3.5 text-sm font-bold text-on-primary transition-all hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isPending ? (
                    <>
                      <Loader2 className="h-5 w-5 animate-spin" />
                      Iniciando…
                    </>
                  ) : (
                    <>
                      <Play className="h-5 w-5 fill-on-primary" />
                      Iniciar atendimento
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      <NoServiceAvailableDialog
        open={showNoServiceDialog}
        catalogEmpty={catalogEmpty}
        onClose={() => setShowNoServiceDialog(false)}
      />
    </>
  )
}
