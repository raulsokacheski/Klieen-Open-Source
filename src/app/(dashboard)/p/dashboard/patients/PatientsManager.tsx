'use client'

import Link from 'next/link'
import { useState, useTransition, useEffect, useMemo, useDeferredValue } from 'react'
import { useRouter } from 'next/navigation'
import { type BookingRequest } from '@/lib/actions/booking-request'
import {
  addManualPatient,
  type ManualPatient,
} from '@/lib/actions/patient-records'
import { buildPatientClientKey, buildPatientUniqueKey } from '@/lib/patients/patient-identity'
import { buildBusinessPatientClientKey } from '@/lib/patients/business-patient'
import { useProfessionalFilter } from '@/app/(dashboard)/ProfessionalFilterContext'
import { formatBrazilPhoneInput } from '@/lib/phone/format-brazil-phone-input'
import {
  normalizePatientNameInput,
  normalizePatientNameForKey,
} from '@/lib/patients/normalize-patient-name'
import type { WalkInFormOptions } from '@/components/walk-in/WalkInSessionLauncher'
import type { ActiveSession } from '@/lib/actions/booking-request'
import type { ArchivedProfessionalSummary } from '@/lib/actions/professionals'
import {
  type BusinessPatientListItem,
  type ClientRecord,
} from '@/app/(dashboard)/p/dashboard/patients/patient-client-types'
import {
  PATIENT_LIST_PAGE_SIZES,
  usePatientsListWindow,
} from '@/app/(dashboard)/p/dashboard/patients/use-patients-list-window'
import { patientWorkspaceUrl } from '@/lib/patients/patient-workspace-url'
import { dismissMobileKeyboard } from '@/lib/dom/dismiss-mobile-keyboard'
import { CpfUnifyBanner } from '@/components/prontuario/CpfUnifyBanner'
import { formatCPF } from '@/lib/validation/br-format'
import { digitsOnly } from '@/lib/validation/br-tax-id'
import {
  Users,
  Phone,
  Calendar,
  Search,
  Loader2,
  UserPlus,
  X,
  AlertCircle,
  Users2,
  User,
  UserCircle2,
  Archive,
} from 'lucide-react'

export type { BusinessPatientListItem, ClientRecord }

const STATUS_LABELS: Record<BookingRequest['status'], string> = {
  pending:   'Pendente',
  contacted: 'Pendente',
  scheduled: 'Agendado',
  cancelled: 'Cancelado',
  done:      'Concluido',
  late:      'Não Compareceu',
}

const STATUS_CLASSES: Record<BookingRequest['status'], string> = {
  pending:   'bg-error-container/30 text-error border-error/20',
  contacted: 'bg-tertiary-container/40 text-tertiary border-tertiary/20',
  scheduled: 'bg-primary-fixed/25 text-primary border-primary/20',
  cancelled: 'bg-surface-container-high text-outline border-outline-variant',
  done:      'bg-surface-container-high text-outline border-outline-variant',
  late:      'bg-error-container/30 text-error border-error/20',
}


// -- Formatters ----------------------------------------------------------------

function formatDate(d: string | null) {
  if (!d) return '-'
  const [y, m, day] = d.split('-')
  return `${day}/${m}/${y}`
}

function formatPhone(p: string) {
  let digits = p.replace(/\D/g, '')
  if (digits.startsWith('55') && (digits.length === 12 || digits.length === 13)) digits = digits.slice(2)
  if (digits.length === 11)
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`
  if (digits.length === 10)
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`
  return p
}

// -- Dependent helpers ---------------------------------------------------------

function isDependentBooking(notes: string | null): boolean {
  return !!notes && /^Dependente:/m.test(notes)
}

function extractDependentLabel(notes: string | null): string | null {
  if (!notes) return null
  const m = notes.match(/^Dependente:\s*(.+?)(?:\r?\n|$)/m)
  return m ? m[1].trim() : null
}

function applyCanonicalPatientData(
  record: ClientRecord,
  patientsById: Map<string, BusinessPatientListItem>,
): ClientRecord {
  if (!record.businessPatientId) return record
  const canonical = patientsById.get(record.businessPatientId)
  if (!canonical) return record
  return {
    ...record,
    name: canonical.canonical_name,
    phone: canonical.canonical_phone,
    cpfDigits: canonical.cpf_digits,
    city: canonical.city,
    aliasCount: canonical.alias_count,
    hasCpf: !!canonical.cpf_digits,
  }
}

function groupByClient(
  requests: BookingRequest[],
  manualPatients: ManualPatient[],
  patientsById: Map<string, BusinessPatientListItem>,
): ClientRecord[] {
  const bookingGroups = new Map<string, BookingRequest[]>()
  const patientIdGroups = new Map<string, BookingRequest[]>()

  for (const r of requests) {
    if (r.business_patient_id) {
      if (!patientIdGroups.has(r.business_patient_id)) {
        patientIdGroups.set(r.business_patient_id, [])
      }
      patientIdGroups.get(r.business_patient_id)!.push(r)
    } else {
      const key = buildPatientClientKey(r.patient_phone, r.patient_name)
      if (!bookingGroups.has(key)) bookingGroups.set(key, [])
      bookingGroups.get(key)!.push(r)
    }
  }

  const records: ClientRecord[] = []

  for (const [patientId, bookings] of patientIdGroups.entries()) {
    const sorted = [...bookings].sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
    )
    const latest = sorted[0]
    const dep = isDependentBooking(latest.notes)
    records.push(
      applyCanonicalPatientData(
        {
          key: buildBusinessPatientClientKey(patientId),
          phone: latest.patient_phone,
          name: latest.patient_name,
          businessPatientId: patientId,
          cpfDigits: null,
          city: null,
          aliasCount: 0,
          hasCpf: false,
          isDependent: dep,
          dependentLabel: dep ? extractDependentLabel(latest.notes) : null,
          isManual: false,
          bookings: sorted,
          lastBooking: sorted[0],
          totalBookings: sorted.length,
        },
        patientsById,
      ),
    )
  }

  for (const [key, bookings] of bookingGroups.entries()) {
    const sorted = [...bookings].sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
    )
    const latest = sorted[0]
    const dep = isDependentBooking(latest.notes)
    records.push(
      applyCanonicalPatientData(
        {
          key,
          phone: latest.patient_phone,
          name: latest.patient_name,
          businessPatientId: latest.business_patient_id,
          cpfDigits: null,
          city: null,
          aliasCount: 0,
          hasCpf: false,
          isDependent: dep,
          dependentLabel: dep ? extractDependentLabel(latest.notes) : null,
          isManual: false,
          bookings: sorted,
          lastBooking: sorted[0],
          totalBookings: sorted.length,
        },
        patientsById,
      ),
    )
  }

  const existingKeys = new Set(records.map(r => buildPatientClientKey(r.phone, r.name)))
  const existingPatientIds = new Set(
    records.map(r => r.businessPatientId).filter(Boolean) as string[],
  )

  for (const mp of manualPatients) {
    if (mp.business_patient_id && existingPatientIds.has(mp.business_patient_id)) continue
    if (existingKeys.has(buildPatientClientKey(mp.patient_phone, mp.patient_name))) continue
    records.push(
      applyCanonicalPatientData(
        {
          key: mp.business_patient_id
            ? buildBusinessPatientClientKey(mp.business_patient_id)
            : `manual:${mp.id}`,
          phone: mp.patient_phone,
          name: mp.patient_name,
          businessPatientId: mp.business_patient_id,
          cpfDigits: null,
          city: null,
          aliasCount: 0,
          hasCpf: false,
          isDependent: false,
          dependentLabel: null,
          isManual: true,
          manualId: mp.id,
          bookings: [],
          lastBooking: null,
          totalBookings: 0,
        },
        patientsById,
      ),
    )
  }

  records.sort((a, b) => {
    if (!a.lastBooking && !b.lastBooking) return a.name.localeCompare(b.name)
    if (!a.lastBooking) return 1
    if (!b.lastBooking) return -1
    return new Date(b.lastBooking.created_at).getTime() - new Date(a.lastBooking.created_at).getTime()
  })

  return records
}

function filterManualsForProfessional(
  manuals: ManualPatient[],
  requests: BookingRequest[],
  professionalId: string,
): ManualPatient[] {
  const bookingKeysForProf = new Set(
    requests
      .filter((r) => r.professional_id === professionalId)
      .map((r) => buildPatientUniqueKey(r.patient_phone, r.patient_name))
      .filter(Boolean),
  )

  return manuals.filter((mp) => {
    if (mp.professional_id) return mp.professional_id === professionalId
    const key = buildPatientUniqueKey(mp.patient_phone, mp.patient_name)
    return key ? bookingKeysForProf.has(key) : false
  })
}

function appendBusinessPatientsWithoutBookings(
  records: ClientRecord[],
  businessPatients: BusinessPatientListItem[],
  patientsById: Map<string, BusinessPatientListItem>,
): ClientRecord[] {
  const existingPatientIds = new Set(
    records.map(r => r.businessPatientId).filter(Boolean) as string[],
  )
  const extra: ClientRecord[] = []

  for (const bp of businessPatients) {
    if (existingPatientIds.has(bp.id)) continue
    extra.push(
      applyCanonicalPatientData(
        {
          key: buildBusinessPatientClientKey(bp.id),
          phone: bp.canonical_phone,
          name: bp.canonical_name,
          businessPatientId: bp.id,
          cpfDigits: bp.cpf_digits,
          city: bp.city,
          aliasCount: bp.alias_count,
          hasCpf: Boolean(bp.cpf_digits),
          isDependent: false,
          dependentLabel: null,
          isManual: false,
          bookings: [],
          lastBooking: null,
          totalBookings: 0,
        },
        patientsById,
      ),
    )
  }

  if (extra.length === 0) return records

  return [...records, ...extra].sort((a, b) => {
    if (!a.lastBooking && !b.lastBooking) return a.name.localeCompare(b.name)
    if (!a.lastBooking) return 1
    if (!b.lastBooking) return -1
    return new Date(b.lastBooking.created_at).getTime() - new Date(a.lastBooking.created_at).getTime()
  })
}

// -- Add patient modal ---------------------------------------------------------

function AddPatientModal({
  onClose,
  onAdd,
}: {
  onClose: () => void
  onAdd: (p: ManualPatient) => void
}) {
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [noContactPhone, setNoContactPhone] = useState(false)
  const [cpf, setCpf] = useState('')
  const [city, setCity] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError(null)
    const fd = new FormData(e.currentTarget)
    const submittedName = String(fd.get('patient_name') ?? name)
    const submittedPhone = String(fd.get('patient_phone') ?? phone)
    const submittedCpf = String(fd.get('patient_cpf') ?? cpf)
    const submittedCity = String(fd.get('patient_city') ?? city)
    startTransition(async () => {
      const res = await addManualPatient(submittedName, submittedPhone, submittedCpf, {
        contactPhoneAvailable: !noContactPhone,
        city: submittedCity,
      })
      if ('error' in res) { setError(res.error); return }
      if ('cpfConflict' in res) {
        setError(
          `CPF já cadastrado para ${res.existingPatient.canonical_name}. Use "Unificar paciente" abaixo ou cadastre sem CPF.`,
        )
        return
      }
      onAdd(res.patient)
      closeModal()
    })
  }

  function closeModal() {
    dismissMobileKeyboard()
    // Deferir o unmount: no iOS o teclado fica preso se o input some no mesmo gesto do preventDefault.
    requestAnimationFrame(() => onClose())
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
      onPointerDown={closeModal}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-outline-variant/40 bg-surface shadow-xl overflow-hidden"
        onPointerDown={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-outline-variant/30">
          <div className="flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-primary" />
            <span className="text-sm font-bold text-on-surface">Adicionar paciente</span>
          </div>
          <button
            type="button"
            onPointerDown={(e) => {
              // iOS: primeiro toque só fecha o teclado se usar onClick com input focado
              e.preventDefault()
              closeModal()
            }}
            onClick={closeModal}
            className="text-on-surface-variant hover:text-on-surface transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="px-5 py-4 space-y-3">
          <div>
            <label className="block text-xs font-semibold text-on-surface-variant mb-1.5">
              Nome completo *
            </label>
            <input
              type="text"
              name="patient_name"
              value={name}
              onChange={e => setName(e.target.value)}
              onBlur={() => setName((current) => normalizePatientNameInput(current))}
              placeholder="Ex: MARIA OLIVEIRA"
              autoFocus
              required
              autoComplete="off"
              spellCheck={false}
              maxLength={200}
              className="w-full rounded-xl border border-outline-variant/40 bg-surface-container px-3 py-2.5 text-sm text-on-surface placeholder:text-outline focus:outline-none focus:border-primary/60 transition-colors"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-on-surface-variant mb-1.5">
              Telefone / WhatsApp {!noContactPhone ? '*' : ''}
            </label>
            {!noContactPhone ? (
              <input
                type="tel"
                name="patient_phone"
                inputMode="numeric"
                value={phone}
                onChange={e => setPhone(formatBrazilPhoneInput(e.target.value))}
                placeholder="(11) 99999-9999"
                required
                className="w-full rounded-xl border border-outline-variant/40 bg-surface-container px-3 py-2.5 text-sm text-on-surface placeholder:text-outline focus:outline-none focus:border-primary/60 transition-colors"
              />
            ) : null}
          </div>
          <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-outline-variant/30 bg-surface-container-high/40 px-3 py-2.5">
            <input
              type="checkbox"
              checked={noContactPhone}
              onChange={e => {
                setNoContactPhone(e.target.checked)
                if (e.target.checked) setPhone('')
              }}
              className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer rounded border-outline-variant/50 text-primary focus:ring-primary/70"
            />
            <span className="text-[12px] leading-snug text-on-surface-variant">
              Paciente sem telefone.
            </span>
          </label>
          <div>
            <label className="block text-xs font-semibold text-on-surface-variant mb-1.5">
              CPF <span className="font-normal text-outline">(opcional)</span>
            </label>
            <input
              type="text"
              name="patient_cpf"
              inputMode="numeric"
              value={cpf}
              onChange={e => setCpf(formatCPF(e.target.value))}
              placeholder="000.000.000-00"
              className="w-full rounded-xl border border-outline-variant/40 bg-surface-container px-3 py-2.5 text-sm text-on-surface placeholder:text-outline focus:outline-none focus:border-primary/60 transition-colors"
            />
            <p className="mt-1 text-[11px] leading-relaxed text-outline">
              Facilita identificar o paciente e unificar histórico quando o mesmo CPF aparece em cadastros diferentes.
            </p>
          </div>
          <div>
            <label className="block text-xs font-semibold text-on-surface-variant mb-1.5">
              Cidade <span className="font-normal text-outline">(opcional)</span>
            </label>
            <input
              type="text"
              name="patient_city"
              autoComplete="address-level2"
              value={city}
              onChange={e => setCity(e.target.value)}
              placeholder="São Paulo"
              className="w-full rounded-xl border border-outline-variant/40 bg-surface-container px-3 py-2.5 text-sm text-on-surface placeholder:text-outline focus:outline-none focus:border-primary/60 transition-colors"
            />
          </div>
          {digitsOnly(cpf).length === 11 ? (
            <CpfUnifyBanner cpf={cpf} patientPhone={phone} patientName={name} />
          ) : null}
          {error && (
            <div className="flex items-center gap-1.5 text-xs text-error">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              {error}
            </div>
          )}
          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault()
                closeModal()
              }}
              onClick={closeModal}
              className="flex-1 rounded-xl border border-outline-variant/40 py-2.5 text-sm font-semibold text-on-surface-variant hover:bg-surface-container-highest/60 transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isPending}
              className="flex-1 rounded-xl bg-primary py-2.5 text-sm font-semibold text-on-primary hover:opacity-90 transition-opacity disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2"
            >
              {isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Adicionar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

// -- Main Component ------------------------------------------------------------

interface Props {
  requests: BookingRequest[]
  manualPatients: ManualPatient[]
  businessPatients: BusinessPatientListItem[]
  businessId: string
  walkInFormOptions: WalkInFormOptions
  activeSession: ActiveSession | null
  archiveProfessional?: ArchivedProfessionalSummary | null
  readOnly?: boolean
  filterPatientsByProfessional?: boolean
  /** Cadastros canônicos sem agendamento — só para dono no /p (visão gerencial). */
  includeCanonicalWithoutBookings?: boolean
}

// -- Main Component ------------------------------------------------------------

export function PatientsManager({
  requests,
  manualPatients: initialManual,
  businessPatients,
  businessId: _businessId,
  walkInFormOptions: _walkInFormOptions,
  activeSession: _activeSession,
  archiveProfessional = null,
  readOnly = false,
  filterPatientsByProfessional = false,
  includeCanonicalWithoutBookings = true,
}: Props) {
  const router = useRouter()
  const [search, setSearch]             = useState('')
  const deferredSearch                  = useDeferredValue(search)
  const isSearchPending                 = deferredSearch !== search
  const [showAddModal, setShowAddModal] = useState(false)
  const [manuals, setManuals]           = useState<ManualPatient[]>(initialManual)
  const [loadingKey, setLoadingKey]     = useState<string | null>(null)
  const { selectedProfId, lockedProfId, professionals } = useProfessionalFilter()
  const filterProfId = selectedProfId ?? lockedProfId


  const archiveProfId = archiveProfessional?.id ?? null

  useEffect(() => {
    setManuals(initialManual)
  }, [initialManual])

  // Limpa skeleton se a navegação for cancelada / usuário voltar à lista
  useEffect(() => {
    if (!loadingKey) return
    const t = window.setTimeout(() => setLoadingKey(null), 8000)
    return () => window.clearTimeout(t)
  }, [loadingKey])

  const selectedProfessional = archiveProfessional
    ? { id: archiveProfessional.id, name: archiveProfessional.name, avatar_url: archiveProfessional.avatar_url }
    : professionals.find((p) => p.id === filterProfId) ?? null

  const filteredRequests = useMemo(() => {
    if (archiveProfId) return requests.filter((r) => r.professional_id === archiveProfId)
    if (filterPatientsByProfessional && filterProfId) {
      return requests.filter((r) => r.professional_id === filterProfId)
    }
    return requests
  }, [archiveProfId, filterPatientsByProfessional, filterProfId, requests])

  const filteredManuals = useMemo(() => {
    if (archiveProfId) return []
    if (filterPatientsByProfessional && filterProfId) {
      return filterManualsForProfessional(manuals, requests, filterProfId)
    }
    return manuals
  }, [archiveProfId, filterPatientsByProfessional, filterProfId, manuals, requests])

  const scopedBusinessPatients = useMemo(() => {
    if (!filterPatientsByProfessional || !filterProfId) return businessPatients
    // Lista canônica já vem escopada do servidor (getBusinessPatientsForList).
    // Intersectar com bookings da janela de datas escondia pacientes históricos
    // (ex.: import) — a busca local só enxerga quem está em `clients`.
    if (includeCanonicalWithoutBookings) return businessPatients
    const allowedIds = new Set<string>()
    for (const r of filteredRequests) {
      if (r.business_patient_id) allowedIds.add(r.business_patient_id)
    }
    for (const m of filteredManuals) {
      if (m.business_patient_id) allowedIds.add(m.business_patient_id)
    }
    return businessPatients.filter((bp) => allowedIds.has(bp.id))
  }, [
    businessPatients,
    filterPatientsByProfessional,
    filterProfId,
    filteredRequests,
    filteredManuals,
    includeCanonicalWithoutBookings,
  ])

  const patientsByIdScoped = useMemo(
    () => new Map(businessPatients.map((p) => [p.id, p])),
    [businessPatients],
  )

  const patientsClientUrl = (key: string) => {
    return patientWorkspaceUrl({
      clientKey: key,
      archiveProfId: archiveProfId ?? null,
    })
  }

  const clients = useMemo(
    () =>
      includeCanonicalWithoutBookings
        ? appendBusinessPatientsWithoutBookings(
            groupByClient(filteredRequests, filteredManuals, patientsByIdScoped),
            scopedBusinessPatients,
            patientsByIdScoped,
          )
        : groupByClient(filteredRequests, filteredManuals, patientsByIdScoped),
    [
      includeCanonicalWithoutBookings,
      filteredRequests,
      filteredManuals,
      patientsByIdScoped,
      scopedBusinessPatients,
    ],
  )

  /** Índice de busca pré-calculado — evita normalize/replace em milhares de linhas a cada tecla. */
  const clientSearchIndex = useMemo(
    () =>
      clients.map((c) => ({
        nameKey: normalizePatientNameForKey(c.name),
        phoneDigits: c.phone.replace(/\D/g, ''),
      })),
    [clients],
  )

  const filtered = useMemo(() => {
    const raw = deferredSearch.trim()
    if (raw === '') return clients
    const qDigits = raw.replace(/\D/g, '')
    const qName = normalizePatientNameForKey(raw)
    return clients.filter((c, i) => {
      const idx = clientSearchIndex[i]
      if (!idx) return false
      const nameMatch = Boolean(qName) && idx.nameKey.includes(qName)
      const phoneMatch =
        qDigits.length > 0 &&
        (c.phone.includes(raw) || idx.phoneDigits.includes(qDigits))
      const cpfMatch =
        qDigits.length > 0 && Boolean(c.cpfDigits && c.cpfDigits.includes(qDigits))
      return nameMatch || phoneMatch || cpfMatch
    })
  }, [clients, clientSearchIndex, deferredSearch])

  const listWindowResetKey = `${deferredSearch}|${filterProfId ?? ''}|${archiveProfId ?? ''}`
  const { pageSize, setPageSize, visibleCount, hasMore, isLoadingMore, loadMore } =
    usePatientsListWindow(filtered.length, listWindowResetKey)
  const visibleClients = useMemo(
    () => filtered.slice(0, visibleCount),
    [filtered, visibleCount],
  )

  function handleManualAdded(p: ManualPatient) {
    setManuals(prev => [p, ...prev])
  }

  return (
    <>
      {showAddModal && (
        <AddPatientModal
          onClose={() => setShowAddModal(false)}
          onAdd={handleManualAdded}
        />
      )}

      <div className="flex flex-col gap-5">
        {readOnly && archiveProfessional ? (
          <div className="flex flex-col gap-3 rounded-2xl border border-outline-variant/35 bg-surface-container-low px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3 min-w-0">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-outline-variant/15 text-outline">
                <Archive className="h-4 w-4" aria-hidden />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-bold text-on-surface truncate">{archiveProfessional.name}</p>
                <p className="text-xs text-on-surface-variant leading-relaxed">
                  Histórico arquivado — somente leitura. Não é possível criar ou editar fichas.
                </p>
              </div>
            </div>
            <Link
              href="/b/dashboard/professionals"
              className="inline-flex cursor-pointer items-center justify-center rounded-xl border border-outline-variant/50 px-3 py-2 text-xs font-semibold text-on-surface-variant transition-colors hover:bg-surface-container"
            >
              Voltar à equipe
            </Link>
          </div>
        ) : null}
        {filterPatientsByProfessional && selectedProfessional && !readOnly ? (
          <div className="flex items-center gap-3 px-5 py-3 rounded-2xl bg-primary-fixed/15 border border-primary/20">
            <div className="w-8 h-8 rounded-xl bg-primary-fixed/30 flex items-center justify-center shrink-0 overflow-hidden">
              {selectedProfessional.avatar_url ? (
                <img src={selectedProfessional.avatar_url} alt={selectedProfessional.name} className="w-full h-full object-cover" />
              ) : (
                <UserCircle2 className="w-4 h-4 text-primary" />
              )}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-bold text-primary leading-tight">{selectedProfessional.name}</p>
              <p className="text-[11px] text-on-surface-variant">Mostrando apenas pacientes deste profissional</p>
            </div>
          </div>
        ) : null}
        <div className="bg-surface-container-lowest rounded-3xl shadow-ambient px-5 py-4 flex flex-col sm:flex-row gap-3 items-center">
          <div className="relative flex-1 w-full">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-outline" />
            <input
              type="text"
              placeholder="Buscar por nome, telefone ou CPF..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-2.5 rounded-2xl border border-outline-variant bg-surface-container-low text-sm text-on-surface placeholder:text-outline focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 shrink-0">
            <div
              className="flex items-center gap-1 rounded-2xl bg-surface-container-low p-1"
              role="group"
              aria-label="Pacientes por lote ao rolar"
            >
              {PATIENT_LIST_PAGE_SIZES.map((size) => (
                <button
                  key={size}
                  type="button"
                  onClick={() => setPageSize(size)}
                  aria-pressed={pageSize === size}
                  className={`cursor-pointer rounded-xl px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                    pageSize === size
                      ? 'bg-surface-container-lowest text-on-surface shadow-sm'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  {size}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-surface-container-low">
              <span className="text-xs font-bold text-on-surface">
                {filtered.length === 0
                  ? 0
                  : `${Math.min(visibleCount, filtered.length)}/${filtered.length}`}
              </span>
              <span className="text-xs text-on-surface-variant">
                paciente{filtered.length !== 1 ? 's' : ''}
              </span>
            </div>
            {!readOnly ? (
            <button
              type="button"
              onClick={() => setShowAddModal(true)}
              className="flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-primary text-on-primary text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              Adicionar paciente
            </button>
            ) : null}
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="bg-surface-container-lowest rounded-3xl shadow-ambient flex flex-col items-center justify-center py-16 gap-3">
            <div className="w-14 h-14 rounded-2xl bg-primary-fixed/20 flex items-center justify-center">
              <Users className="w-7 h-7 text-primary" />
            </div>
            <p className="text-base font-bold text-on-surface tracking-tight">Nenhum paciente</p>
            <p className="text-sm text-on-surface-variant text-center max-w-xs">
              {requests.length === 0 && manuals.length === 0
                ? 'Compartilhe seu link publico para receber agendamentos ou adicione um paciente manualmente.'
                : filterPatientsByProfessional && filterProfId && clients.length === 0 && (requests.length > 0 || manuals.length > 0)
                  ? 'Nenhum paciente para o profissional selecionado. Troque o profissional no menu lateral ou adicione um paciente manualmente.'
                  : 'Nenhum paciente encontrado para essa busca.'}
            </p>
          </div>
        ) : (
          <div
            className={`bg-surface-container-lowest rounded-3xl shadow-ambient overflow-hidden transition-opacity ${
              isSearchPending ? 'opacity-60' : 'opacity-100'
            }`}
          >
            <div className="hidden md:grid grid-cols-[2fr_1.5fr_1.5fr_1fr] gap-4 px-6 py-3 border-b border-outline-variant/40 text-[10px] font-extrabold text-outline uppercase tracking-wider">
              <span>Paciente</span>
              <span className="flex items-center gap-1.5"><Phone className="w-3 h-3" /> Contato</span>
              <span className="flex items-center gap-1.5"><Calendar className="w-3 h-3" /> Ultimo agend.</span>
              <span>Status</span>
            </div>

            <div className="divide-y divide-outline-variant/20">
              {visibleClients.map((c) => {
                const status = c.lastBooking?.status ?? 'pending'

                return (
                  <div key={c.key}>
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => {
                        setLoadingKey(c.key)
                        router.push(patientsClientUrl(c.key))
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault()
                          setLoadingKey(c.key)
                          router.push(patientsClientUrl(c.key))
                        }
                      }}
                      className={`w-full text-left hover:bg-surface-container-low transition-colors cursor-pointer ${
                        loadingKey === c.key ? 'bg-surface-container-low opacity-70' : ''
                      }`}
                    >
                      {/* Desktop row */}
                      <div className="hidden md:grid grid-cols-[2fr_1.5fr_1.5fr_1fr] gap-4 px-6 py-4 items-center">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-primary/30 to-secondary/30 flex items-center justify-center text-on-surface font-bold text-xs shrink-0 select-none relative">
                            {loadingKey === c.key ? (
                              <Loader2 className="w-4 h-4 animate-spin text-primary" />
                            ) : (
                              c.name.split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase()
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <p className="font-semibold text-on-surface text-sm leading-tight tracking-tight">{c.name}</p>
                              {c.isDependent && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-semibold dark:bg-indigo-900/20 dark:text-indigo-400 dark:border-indigo-800 shrink-0">
                                  <Users2 className="w-2.5 h-2.5" />
                                  {c.dependentLabel ? `Dep. - ${c.dependentLabel}` : 'Dependente'}
                                </span>
                              )}
                              {c.isManual && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 text-[10px] font-semibold dark:bg-amber-900/20 dark:text-amber-400 dark:border-amber-800 shrink-0">
                                  Manual
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-outline mt-0.5">
                              {c.totalBookings > 0
                                ? `${c.totalBookings} agendamento${c.totalBookings !== 1 ? 's' : ''}`
                                : 'Sem agendamentos'}
                            </p>
                          </div>
                        </div>
                        <div className="text-sm text-on-surface-variant">{formatPhone(c.phone)}</div>
                        <div className="text-sm text-on-surface-variant">
                          {c.lastBooking ? (
                            <>
                              {formatDate(c.lastBooking.preferred_date)}
                              {c.lastBooking.preferred_time && (
                                <span className="text-xs text-outline ml-1">
                                  {c.lastBooking.preferred_time.slice(0, 5)}
                                </span>
                              )}
                            </>
                          ) : '-'}
                        </div>
                        <div onClick={(e) => e.stopPropagation()}>
                          {c.lastBooking ? (
                            <span className={`inline-block px-2.5 py-1 rounded-xl border text-xs font-semibold ${STATUS_CLASSES[status]}`}>
                              {STATUS_LABELS[status]}
                            </span>
                          ) : (
                            <span className="text-xs text-outline">-</span>
                          )}
                        </div>
                      </div>

                      {/* Mobile row */}
                      <div className="md:hidden px-5 py-4 flex items-center gap-3">
                        <div className="flex items-center gap-3 flex-1 min-w-0">
                          <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-primary/30 to-secondary/30 flex items-center justify-center text-on-surface font-bold text-sm shrink-0 select-none">
                            {loadingKey === c.key ? (
                              <Loader2 className="w-4 h-4 animate-spin text-primary" />
                            ) : (
                              c.name.split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase()
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <p className="font-semibold text-on-surface truncate tracking-tight">{c.name}</p>
                              {c.isDependent && (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-semibold dark:bg-indigo-900/20 dark:text-indigo-400 dark:border-indigo-800">
                                  <Users2 className="w-2.5 h-2.5" />
                                  {c.dependentLabel ?? 'Dep.'}
                                </span>
                              )}
                              {c.isManual && (
                                <span className="inline-flex items-center px-1.5 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 text-[10px] font-semibold dark:bg-amber-900/20 dark:text-amber-400 dark:border-amber-800">
                                  Manual
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-on-surface-variant">
                              {formatPhone(c.phone)} · {c.totalBookings} agend.
                            </p>
                          </div>
                        </div>
                        {c.lastBooking && (
                          <div onClick={(e) => e.stopPropagation()}>
                            <span className={`inline-block px-2.5 py-1 rounded-xl border text-xs font-semibold shrink-0 ${STATUS_CLASSES[status]}`}>
                              {STATUS_LABELS[status]}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
            {hasMore ? (
              <div className="flex justify-center border-t border-outline-variant/20 px-6 py-4">
                <button
                  type="button"
                  onClick={loadMore}
                  disabled={isLoadingMore}
                  className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-2xl border border-outline-variant/50 bg-surface-container-low px-4 py-2.5 text-xs font-semibold text-on-surface transition-colors hover:bg-surface-container disabled:cursor-wait disabled:opacity-70"
                >
                  {isLoadingMore ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                      Carregando…
                    </>
                  ) : (
                    `Carregar mais ${pageSize}`
                  )}
                </button>
              </div>
            ) : filtered.length > pageSize ? (
              <p className="border-t border-outline-variant/20 px-6 py-3 text-center text-xs text-outline">
                Todos os {filtered.length} pacientes
              </p>
            ) : null}
          </div>
        )}
      </div>
    </>
  )
}
