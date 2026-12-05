'use client'

import { memo, useActionState, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { coalescedRouterRefresh } from '@/lib/navigation/coalesced-router-refresh'
import {
  createCustomScheduledBooking,
  getAvailableSlots,
  type CustomScheduleState,
  type SlotInfo,
  type GetAvailableSlotsOverrides,
} from '@/lib/actions/booking-request'
import type { PublicSchedule } from '@/lib/actions/schedule'
import type { ScheduleBlockDTO } from '@/lib/actions/schedule-blocks'
import { deleteScheduleBlock } from '@/lib/actions/schedule-blocks'
import type { ScheduleOverrideDTO } from '@/lib/actions/schedule-overrides'
import { locationIdsConfiguredOnDate } from '@/lib/booking/configured-unit-day'
import { formatAttendancePlace } from '@/lib/booking/day-place-label'
import {
  findOtherLocationsConfiguredOnDay,
  formatOtherLocationWarning,
  isNonWorkingConfiguredDay,
} from '@/lib/booking/manual-schedule-other-location'
import {
  professionalsForManualBookingLocation,
  resolveManualBookingLocationId,
} from '@/lib/booking/manual-schedule-location'
import {
  formatWorkingRangesHint,
  isAppointmentWithinWorkingRanges,
  resolveWorkingRangesForManualBooking,
} from '@/lib/booking/manual-schedule-hours'
import { CpfUnifyBanner } from '@/components/prontuario/CpfUnifyBanner'
import { NoServiceAvailableDialog } from '@/components/booking/NoServiceAvailableDialog'
import { useLinkedDelegationNav } from '@/app/(dashboard)/LinkedDelegationNavContext'
import {
  noServiceInlineMessage,
  resolveServiceSetupAccess,
} from '@/lib/booking/service-setup-access'
import { PatientSearchCombobox, invalidatePatientSearchListCache } from '@/components/patients/PatientSearchCombobox'
import { formatCPF } from '@/lib/validation/br-format'
import { digitsOnly } from '@/lib/validation/br-tax-id'
import { intervalOverlapsAnyBlock, scheduleBlocksToIntervals } from '@/lib/booking/schedule-blocks-query'
import {
  computeBaseServicesForBookingWithLinks,
  computeEffectiveServicesAtLocation,
  normalizeProfessionalServiceLinks,
  type ProfessionalServiceLinkRow,
} from '@/lib/booking/effective-services'
import { ManualQuarterHourPicker } from '@/components/ManualQuarterHourPicker'
import { ManualScheduleMonthPicker } from '@/components/booking/ManualScheduleMonthPicker'
import {
  normalizePatientDisplayName,
  normalizePatientNameInput,
} from '@/lib/patients/normalize-patient-name'
import {
  isSelectableBookingDay,
  type ProfessionalRotationContext,
} from '@/lib/booking/selectable-booking-days'
import { resolveProfessionalClosedWeekdays } from '@/lib/booking/closed-weekdays'
import {
  LocationCalendarDayLegend,
  LocationCalendarUnitOpenDot,
  locationCalendarDayButtonClass,
  resolveLocationCalendarDayState,
} from '@/lib/booking/location-calendar-day-styles'
import type { PublicProfessionalRotationEntry } from '@/lib/actions/professionals'
import { useAgendaNarrowLayout } from '@/app/(dashboard)/p/dashboard/agenda-touch-menu'
import {
  Plus,
  X,
  User,
  Phone,
  MapPin,
  UserCircle2,
  CalendarDays,
  Clock,
  Loader2,
  CheckCircle2,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  IdCard,
} from 'lucide-react'

type Service = {
  id: string
  name: string
  duration_min: number
  price_cents: number | null
  image_url: string | null
  location_id?: string | null
}

type Professional = {
  id: string
  name: string
  profession?: string | null
  practice_areas?: string[]
  specialty: string | null
  avatar_url: string | null
}

type Location = {
  id: string
  name: string
  is_main: boolean
  address_city?: string | null
}

interface AgendaCustomScheduleModalProps {
  businessId: string
  services: Service[]
  professionals: Professional[]
  locations: Location[]
  closedWeekdays: number[]
  closedDates: PublicSchedule['closedDates']
  locationSchedules?: Record<string, PublicSchedule>
  professionalServiceLinks?: ProfessionalServiceLinkRow[]
  /** @deprecated Use professionalServiceLinks */
  professionalServices?: Record<string, string[]>
  professionalClosedWeekdays?: Record<string, number[]>
  locationProfessionalClosedWeekdays?: Record<string, Record<string, number[]>>
  locationProfessionals?: Record<string, string[]>
  professionalRotationContext?: Record<string, PublicProfessionalRotationEntry>
  /** Bloqueios de intervalo vindos da agenda (mesmo conjunto da grade). Usado só para aviso/ confirmação. */
  scheduleBlocks?: ScheduleBlockDTO[]
  /** Atendimentos temporários — aviso quando há agenda em outra unidade no dia. */
  scheduleOverrides?: ScheduleOverrideDTO[]
  preferredProfessionalId?: string | null
  preferredProfessionalName?: string | null
  initialDate?: string | null
  /** When incremented (from agenda context menu “Nova consulta”), opens modal prefilled with this date */
  agendaManualOpen?: AgendaManualOpenPayload | null
  /** When incremented (from unified FAB), opens modal for blank manual booking */
  fabOpenRequest?: { nonce: number } | null
  /** When false, hides the floating + trigger (use AgendaQuickActionsFab instead) */
  showFab?: boolean
}

export type AgendaManualOpenPayload = {
  nonce: number
  preferredDate: string
  preferredTime?: string | null
  holdBlockId?: string | null
  patientName?: string | null
  patientPhone?: string | null
  patientConvenio?: string | null
  notes?: string | null
  serviceId?: string | null
  serviceName?: string | null
  serviceDurationMin?: number | null
  professionalId?: string | null
  professionalName?: string | null
  /** Quando true, título/contexto “Nova consulta” (prefill editável). */
  isNovaConsulta?: boolean
}

const inputClass =
  'w-full rounded-2xl border border-outline-variant/40 bg-surface-container-high px-4 py-3 text-sm text-on-surface placeholder:text-outline focus:outline-none focus:ring-2 focus:ring-primary/70'

function formatBrazilPhone(value: string) {
  let digits = value.replace(/\D/g, '')
  if (digits.startsWith('55') && digits.length > 11) digits = digits.slice(2)
  digits = digits.slice(0, 11)
  if (digits.length <= 2) return digits.length ? `(${digits}` : ''
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`
  if (digits.length <= 10) return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`
}

function todayISO() {
  const d = new Date()
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function resolveManualPreferredDate(preferredDate: string | null | undefined): string {
  if (preferredDate && /^\d{4}-\d{2}-\d{2}$/.test(preferredDate)) {
    return preferredDate
  }
  return todayISO()
}

function normalizePreferredTimeForManualOpen(preferredTime: string | null | undefined): string | null {
  const raw = String(preferredTime ?? '').trim().slice(0, 5)
  return /^([01]\d|2[0-3]):([0-5]\d)$/.test(raw) ? raw : null
}

function tierToOverrides(
  tier: 'none' | 'skipBlocks' | 'skipAll',
): GetAvailableSlotsOverrides | undefined {
  if (tier === 'skipAll') return { ignoreClosedCalendar: true, ignoreScheduleBlocks: true }
  if (tier === 'skipBlocks') return { ignoreScheduleBlocks: true }
  return undefined
}

function minutesFromHm(hm: string) {
  const [h, m] = String(hm ?? '').slice(0, 5).split(':').map(Number)
  return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0)
}

function slotTouchesScheduleBlock(params: {
  blocks: ScheduleBlockDTO[]
  isoDate: string
  preferredTimeHm: string | null
  durationMin: number
  locationId: string | undefined
  professionalId: string | undefined
}): boolean {
  const { blocks, isoDate, preferredTimeHm, durationMin, locationId, professionalId } = params
  if (!preferredTimeHm || preferredTimeHm.length < 4) return false
  const slotStart = minutesFromHm(preferredTimeHm)
  const slotEnd = slotStart + durationMin
  const rowsForDate = blocks
    .filter((b) => String(b.blocked_date).slice(0, 10) === isoDate.slice(0, 10))
    .map((b) => ({
      start_time: b.start_time,
      end_time: b.end_time,
      location_id: b.location_id,
      professional_id: b.professional_id,
    }))
  const intervals = scheduleBlocksToIntervals(rowsForDate, locationId ?? null, professionalId ?? null)
  return intervalOverlapsAnyBlock(slotStart, slotEnd, intervals)
}

function formatDateLabel(iso: string) {
  const [y, m, d] = iso.split('-').map(Number)
  const date = new Date(y, m - 1, d)
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  date.setHours(0, 0, 0, 0)
  const diff = (date.getTime() - today.getTime()) / 86_400_000
  if (diff === 0) return 'Hoje'
  if (diff === 1) return 'Amanhã'
  return date.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: 'short' })
}

function Field({
  label,
  icon: Icon,
  children,
}: {
  label: string
  icon?: React.ComponentType<{ className?: string }>
  children: React.ReactNode
}) {
  return (
    <div className="space-y-1.5">
      <label className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-outline">
        {Icon ? <Icon className="w-3.5 h-3.5" /> : null}
        {label}
      </label>
      {children}
    </div>
  )
}

function getViewAnchor(todayDate: Date, daysPerView: number): Date {
  const anchor = new Date(todayDate)
  if (daysPerView >= 7) {
    anchor.setDate(anchor.getDate() - anchor.getDay())
  }
  return anchor
}

function computePageOffset(
  selectedDate: string,
  todayDate: Date,
  daysPerView: number,
  allowPastDates = false,
): number {
  const anchor = getViewAnchor(todayDate, daysPerView)
  const sel = new Date(`${selectedDate}T00:00:00`)
  const diffDays = Math.round((sel.getTime() - anchor.getTime()) / 86400000)
  if (diffDays < 0 && !allowPastDates) return 0
  return Math.floor(diffDays / daysPerView)
}

const WeekPicker = memo(function WeekPicker({
  selectedDate,
  onSelect,
  slots,
  loadingSlots,
  selectedTime,
  onSelectTime,
  onManualTimeUsed,
  closedWeekdays,
  closedDates,
  rotation,
  allowManualTimeInput,
  allowAnyFutureDay = false,
  isConfiguredDate,
}: {
  selectedDate: string
  onSelect: (date: string) => void
  slots: SlotInfo[]
  loadingSlots: boolean
  selectedTime: string | null
  onSelectTime: (time: string) => void
  onManualTimeUsed?: () => void
  closedWeekdays: number[]
  closedDates: PublicSchedule['closedDates']
  rotation?: ProfessionalRotationContext
  allowManualTimeInput?: boolean
  allowAnyFutureDay?: boolean
  isConfiguredDate?: (iso: string) => boolean
}) {
  const narrow = useAgendaNarrowLayout()
  const daysPerView = narrow ? 4 : 7

  const closedDateMap = new Map(closedDates.map((cd) => [cd.date, cd.reason]))
  const closedDateSet = new Set(closedDateMap.keys())
  const todayDate = useMemo(() => {
    const d = new Date()
    d.setHours(0, 0, 0, 0)
    return d
  }, [])

  const [pageOffset, setPageOffset] = useState(() =>
    computePageOffset(selectedDate, todayDate, daysPerView, Boolean(allowManualTimeInput)),
  )

  useEffect(() => {
    setPageOffset(computePageOffset(selectedDate, todayDate, daysPerView, Boolean(allowManualTimeInput)))
  }, [allowManualTimeInput, selectedDate, todayDate, daysPerView])

  const viewStart = useMemo(() => {
    const start = getViewAnchor(todayDate, daysPerView)
    start.setDate(start.getDate() + pageOffset * daysPerView)
    return start
  }, [todayDate, daysPerView, pageOffset])

  const visibleDays = useMemo(
    () =>
      Array.from({ length: daysPerView }, (_, i) => {
        const d = new Date(viewStart)
        d.setDate(viewStart.getDate() + i)
        return d
      }),
    [viewStart, daysPerView],
  )

  const dayAbbrs = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']
  const monthAbbrs = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']

  function toISO(d: Date) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  }

  const todayIso = toISO(todayDate)

  return (
    <div className="space-y-3">
      <div className="grid items-start gap-2" style={{ gridTemplateColumns: '36px 1fr 36px' }}>
        <button
          type="button"
          disabled={!allowManualTimeInput && pageOffset === 0}
          onClick={() => setPageOffset((value) => value - 1)}
          className="mt-1 flex h-9 w-9 items-center justify-center rounded-xl text-on-surface-variant transition-colors hover:bg-surface-container-high disabled:cursor-not-allowed disabled:opacity-30"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>

        <div className={narrow ? 'grid grid-cols-4 gap-1.5' : 'grid grid-cols-7 gap-1.5'}>
          {visibleDays.map((d) => {
            const iso = toISO(d)
            const past = d < todayDate
            const isToday = iso === todayIso
            const isHoliday = closedDateMap.has(iso)
            const restrictToConfigured = Boolean(isConfiguredDate)
            const isSelectable = isConfiguredDate
              ? isConfiguredDate(iso) && !isHoliday
              : isSelectableBookingDay(
                  iso,
                  closedWeekdays,
                  closedDateSet,
                  undefined,
                  false,
                  rotation,
                )
            const isUnitOpen = isSelectable && !isHoliday
            const selected = iso === selectedDate
            const allowPickNonWorking =
              allowAnyFutureDay || (!restrictToConfigured && allowManualTimeInput)
            const disabled =
              (!allowManualTimeInput && past) || (!allowPickNonWorking && !isSelectable)
            const dayState = resolveLocationCalendarDayState({
              isPast: past,
              isSelected: selected,
              isHoliday,
              isUnitOpen,
              isToday,
              allowManualOnClosed: allowPickNonWorking,
              hardDisabled: disabled && (!past || !allowManualTimeInput),
            })

            return (
              <button
                key={iso}
                type="button"
                disabled={disabled}
                onClick={() => !disabled && onSelect(iso)}
                className={[
                  'relative flex flex-col items-center rounded-2xl pt-2 pb-2.5 text-center disabled:cursor-not-allowed',
                  locationCalendarDayButtonClass(dayState, 'week'),
                ].join(' ')}
              >
                <span className={[
                  'text-[10px] font-bold uppercase tracking-wide',
                  selected ? (isHoliday ? 'text-amber-200' : 'text-on-primary/70') : isToday && isUnitOpen ? 'text-primary/80' : isUnitOpen ? 'text-primary/70' : 'text-outline',
                ].join(' ')}>
                  {dayAbbrs[d.getDay()]}
                </span>
                <span className="my-0.5 text-xl font-bold leading-tight">{d.getDate()}</span>
                <span className={[
                  'text-[10px]',
                  selected ? (isHoliday ? 'text-amber-200' : 'text-on-primary/70') : isUnitOpen ? 'text-on-surface-variant' : 'text-outline',
                ].join(' ')}>
                  {monthAbbrs[d.getMonth()]}
                </span>
                {!past && (isHoliday || (isUnitOpen && !selected)) ? (
                  <LocationCalendarUnitOpenDot selected={selected} holiday={isHoliday} />
                ) : null}
              </button>
            )
          })}
        </div>

        <button
          type="button"
          onClick={() => setPageOffset((value) => value + 1)}
          className="mt-1 flex h-9 w-9 items-center justify-center rounded-xl text-on-surface-variant transition-colors hover:bg-surface-container-high"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      <LocationCalendarDayLegend className="px-0.5" />

      <ManualScheduleMonthPicker
        selectedDate={selectedDate}
        onSelect={onSelect}
        closedWeekdays={closedWeekdays}
        closedDates={closedDates}
        rotation={rotation}
        allowManualTimeInput={allowManualTimeInput}
        allowAnyFutureDay={allowAnyFutureDay}
        isConfiguredDate={isConfiguredDate}
      />

      {selectedDate ? (
        <>
          <div className="rounded-2xl border border-outline-variant bg-surface-container-lowest p-4 shadow-ambient">
            {closedDateMap.has(selectedDate) && !allowAnyFutureDay ? (
              <div className="flex flex-col gap-1">
                <p className="flex items-center gap-2 text-sm font-semibold text-amber-700">
                  <AlertCircle className="h-4 w-4 shrink-0 text-amber-500" />
                  Fechado neste dia
                </p>
                {closedDateMap.get(selectedDate) ? (
                  <p className="ml-6 text-sm text-amber-600">{closedDateMap.get(selectedDate)}</p>
                ) : null}
                <p className="ml-6 mt-1 text-xs text-outline">Selecione outra data disponível.</p>
              </div>
            ) : (
              <>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <p className="flex min-w-0 items-center gap-1.5 text-xs font-semibold text-on-surface-variant">
                    <Clock className="h-3.5 w-3.5 shrink-0 text-primary" />
                    {formatDateLabel(selectedDate)} — horários
                  </p>
                  {allowManualTimeInput ? (
                    <ManualQuarterHourPicker
                      compact
                      selectedDate={selectedDate}
                      stepMinutes={15}
                      value={selectedTime}
                      allowPastTimes
                      onChange={(time) => {
                        onManualTimeUsed?.()
                        onSelectTime(time)
                      }}
                    />
                  ) : null}
                </div>
                {loadingSlots ? (
                  <div className="flex items-center gap-2 py-2 text-sm text-outline">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Buscando horários...
                  </div>
                ) : slots.length === 0 ? (
                  allowManualTimeInput ? (
                    <div className="rounded-xl border border-primary/25 bg-primary/5 px-3 py-2.5">
                      <p className="text-sm font-medium text-on-surface">
                        Nenhum horário disponível na grade para este dia.
                      </p>
                      <p className="mt-1 text-xs leading-snug text-on-surface-variant">
                        Toque em{' '}
                        <span className="font-semibold text-primary">Manual</span> acima para escolher um
                        horário fora da agenda habitual — inclusive em dias ou intervalos não configurados.
                      </p>
                    </div>
                  ) : (
                    <p className="py-2 text-sm text-outline">Nenhum horário disponível. Tente outro dia.</p>
                  )
                ) : (
                  <div className="flex flex-col divide-y divide-outline-variant/20">
                    {Object.entries(
                      slots.reduce<Record<string, SlotInfo[]>>((acc, slot) => {
                        const hour = slot.time.split(':')[0]
                        if (!acc[hour]) acc[hour] = []
                        acc[hour].push(slot)
                        return acc
                      }, {})
                    )
                      .sort(([a], [b]) => parseInt(a, 10) - parseInt(b, 10))
                      .map(([hour, slotInfos]) => (
                        <div key={hour} className="flex items-center gap-3 py-3">
                          <span className="w-7 shrink-0 text-xs font-bold text-outline">{hour}h</span>
                          <div className="flex flex-1 flex-wrap gap-1.5">
                            {slotInfos.map((slot) => (
                              <button
                                key={slot.time}
                                type="button"
                                onClick={() => onSelectTime(slot.time)}
                                className={[
                                  'min-w-[4rem] flex-1 rounded-lg border-2 py-1.5 text-center text-sm font-bold transition-all',
                                  selectedTime === slot.time
                                    ? 'border-primary bg-primary text-on-primary shadow-md cursor-pointer'
                                    : 'border-primary/35 bg-primary/10 text-primary hover:border-primary hover:bg-primary/15 cursor-pointer',
                                ].join(' ')}
                              >
                                <span>{slot.time}</span>
                              </button>
                            ))}
                          </div>
                        </div>
                      ))}
                  </div>
                )}
              </>
            )}
          </div>
        </>
      ) : null}
    </div>
  )
})

export function AgendaCustomScheduleModal({
  businessId,
  services,
  professionals,
  locations,
  closedWeekdays,
  closedDates,
  locationSchedules = {},
  professionalServiceLinks: professionalServiceLinksProp,
  professionalServices = {},
  professionalClosedWeekdays = {},
  locationProfessionalClosedWeekdays = {},
  locationProfessionals = {},
  professionalRotationContext = {},
  scheduleBlocks: scheduleBlocksProp,
  scheduleOverrides = [],
  preferredProfessionalId = null,
  preferredProfessionalName = null,
  initialDate = null,
  agendaManualOpen = null,
  fabOpenRequest = null,
  showFab = true,
}: AgendaCustomScheduleModalProps) {
  const agendaManualConsumedRef = useRef(0)
  const fabOpenConsumedRef = useRef(0)
  const pendingHoldBlockIdRef = useRef<string | null>(null)
  const skipInitialDateResolutionRef = useRef(false)
  const linkedNav = useLinkedDelegationNav()
  const isTempProfessional = linkedNav.isTempProfessional
  const serviceSetupAccess = resolveServiceSetupAccess(linkedNav)
  const [manualFromAgendaContext, setManualFromAgendaContext] = useState(false)
  const [isNovaConsulta, setIsNovaConsulta] = useState(false)
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [patientName, setPatientName] = useState('')
  const [patientPhone, setPatientPhone] = useState('')
  const [noContactPhone, setNoContactPhone] = useState(false)
  const [patientCpf, setPatientCpf] = useState('')
  const [patientCity, setPatientCity] = useState('')
  const [patientConvenio, setPatientConvenio] = useState('')
  const [notes, setNotes] = useState('')
  const [selectedServiceId, setSelectedServiceId] = useState('')
  const [selectedProfessionalId, setSelectedProfessionalId] = useState(preferredProfessionalId ?? '')
  const [selectedLocationId, setSelectedLocationId] = useState(() =>
    resolveManualBookingLocationId({
      locations,
      locationProfessionals,
      professionalId: preferredProfessionalId,
    }),
  )
  const [selectedDate, setSelectedDate] = useState(todayISO())
  const [selectedTime, setSelectedTime] = useState<string | null>(null)
  const [slots, setSlots] = useState<SlotInfo[]>([])
  const [loadingSlots, setLoadingSlots] = useState(false)
  const [manualOverrideTier, setManualOverrideTier] = useState<'none' | 'skipBlocks' | 'skipAll'>('none')
  const [blockBypassSuggested, setBlockBypassSuggested] = useState(false)
  const [riskAccepted, setRiskAccepted] = useState(false)
  const [manualTimeUsed, setManualTimeUsed] = useState(false)
  const [showNoServiceDialog, setShowNoServiceDialog] = useState(false)
  const manualTimeUsedRef = useRef(false)
  const lastSlotScopeKeyRef = useRef<string | null>(null)
  const slotFetchGenRef = useRef(0)

  const [state, formAction, isPending] = useActionState<CustomScheduleState, FormData>(
    createCustomScheduledBooking,
    undefined
  )

  useEffect(() => {
    manualTimeUsedRef.current = manualTimeUsed
  }, [manualTimeUsed])

  const professionalServiceLinks = useMemo(
    () => normalizeProfessionalServiceLinks(professionalServiceLinksProp, professionalServices),
    [professionalServiceLinksProp, professionalServices]
  )

  const selectedLocation = useMemo(
    () => locations.find((location) => location.id === selectedLocationId) ?? null,
    [locations, selectedLocationId]
  )
  const selectedProfessional = useMemo(
    () => professionals.find((professional) => professional.id === selectedProfessionalId) ?? null,
    [professionals, selectedProfessionalId]
  )

  const effectiveSchedule = useMemo(() => {
    if (!selectedLocationId) return { closedWeekdays, closedDates }
    return locationSchedules[selectedLocationId] ?? { closedWeekdays, closedDates }
  }, [selectedLocationId, locationSchedules, closedWeekdays, closedDates])

  const effectiveClosedDates = useMemo(() => {
    const pid = (selectedProfessionalId || preferredProfessionalId || '').trim()
    const raw = effectiveSchedule.closedDates
    if (!pid) return raw.filter((item) => item.professional_id == null)
    return raw.filter(
      (item) => item.professional_id == null || item.professional_id === pid,
    )
  }, [effectiveSchedule.closedDates, selectedProfessionalId, preferredProfessionalId])

  const baseServices = useMemo(
    () =>
      computeBaseServicesForBookingWithLinks(
        services,
        professionalServiceLinks,
        selectedLocationId
      ),
    [services, professionalServiceLinks, selectedLocationId]
  )

  const effectiveServices = useMemo(() => {
    return computeEffectiveServicesAtLocation(
      selectedProfessional,
      selectedLocationId,
      baseServices,
      professionalServiceLinks
    )
  }, [baseServices, professionalServiceLinks, selectedProfessional, selectedLocationId])

  const locationFilteredProfessionals = useMemo(
    () =>
      professionalsForManualBookingLocation({
        professionals,
        locationProfessionals,
        selectedLocationId,
        keepProfessionalIds: [selectedProfessionalId, preferredProfessionalId],
      }),
    [locationProfessionals, preferredProfessionalId, professionals, selectedLocationId, selectedProfessionalId],
  )

  const locationsRef = useRef(locations)
  locationsRef.current = locations

  const effectiveClosedWeekdays = useMemo(
    () =>
      resolveProfessionalClosedWeekdays({
        professionalId: selectedProfessionalId,
        businessClosedWeekdays: effectiveSchedule.closedWeekdays,
        professionalClosedWeekdays,
        locationProfessionalClosedWeekdays,
        locationId: selectedLocationId,
      }),
    [
      effectiveSchedule.closedWeekdays,
      locationProfessionalClosedWeekdays,
      professionalClosedWeekdays,
      selectedLocationId,
      selectedProfessionalId,
    ],
  )

  const selectedService = useMemo(() => {
    return effectiveServices.find((service) => service.id === selectedServiceId) ?? null
  }, [effectiveServices, selectedServiceId])

  const catalogEmpty = services.length === 0
  const professionalSelected = Boolean(selectedProfessionalId.trim())
  const noServicesForProfessional = professionalSelected && effectiveServices.length === 0

  const slotServiceDuration = useMemo(() => {
    if (selectedService) return selectedService.duration_min ?? 30
    return null
  }, [selectedService])

  useEffect(() => {
    if (!agendaManualOpen || agendaManualOpen.nonce <= agendaManualConsumedRef.current) return
    agendaManualConsumedRef.current = agendaManualOpen.nonce

    skipInitialDateResolutionRef.current = true
    setManualFromAgendaContext(true)

    // No fluxo manual ("Nova consulta neste dia"), manter exatamente o dia clicado,
    // mesmo que esteja fechado/bloqueado, para permitir confirmação explícita no painel.
    const nextDate = resolveManualPreferredDate(agendaManualOpen.preferredDate)
    const nextTime = normalizePreferredTimeForManualOpen(agendaManualOpen.preferredTime)

    const locs = locationsRef.current

    setPatientName(normalizePatientDisplayName(agendaManualOpen.patientName ?? ''))
    setPatientPhone(
      agendaManualOpen.patientPhone ? formatBrazilPhone(agendaManualOpen.patientPhone) : '',
    )
    setNoContactPhone(false)
    setPatientCpf('')
    setPatientCity('')
    setPatientConvenio(agendaManualOpen.patientConvenio?.trim() ?? '')
    setNotes(agendaManualOpen.notes?.trim() ?? '')
    pendingHoldBlockIdRef.current = agendaManualOpen.holdBlockId ?? null
    lastSlotScopeKeyRef.current = null
    const hasPrefill =
      Boolean(agendaManualOpen.isNovaConsulta) ||
      Boolean(agendaManualOpen.patientName?.trim()) ||
      Boolean(agendaManualOpen.serviceId?.trim())
    setIsNovaConsulta(hasPrefill)
    const prefServiceId = agendaManualOpen.serviceId?.trim() ?? ''
    // Prefill do serviço; o efeito de sync confirma se está na lista do profissional.
    setSelectedServiceId(prefServiceId)
    const prefProfId =
      agendaManualOpen.professionalId?.trim() ||
      preferredProfessionalId ||
      ''
    setSelectedProfessionalId(prefProfId)
    setSelectedLocationId(
      resolveManualBookingLocationId({
        locations: locs,
        locationProfessionals,
        professionalId: prefProfId,
      }),
    )
    setSelectedDate(nextDate)
    setSelectedTime(nextTime)
    setRiskAccepted(false)
    setOpen(true)
  }, [agendaManualOpen, locationProfessionals, preferredProfessionalId])

  useEffect(() => {
    if (!fabOpenRequest || fabOpenRequest.nonce <= fabOpenConsumedRef.current) return
    fabOpenConsumedRef.current = fabOpenRequest.nonce
    handleOpen()
  }, [fabOpenRequest])

  useEffect(() => {
    if (!open) return

    const preferred = preferredProfessionalId?.trim() || ''
    const validProfessionalIds = new Set(
      locationFilteredProfessionals.map((professional) => professional.id),
    )

    // Já válido na unidade atual — mantém (não força preferred por cima da escolha do usuário).
    if (selectedProfessionalId && validProfessionalIds.has(selectedProfessionalId)) return

    // Preferred disponível nesta unidade.
    if (preferred && validProfessionalIds.has(preferred)) {
      if (selectedProfessionalId !== preferred) setSelectedProfessionalId(preferred)
      return
    }

    // Convidado / filtro locked: NUNCA limpar o preferred só porque o mapa da unidade
    // está incompleto — isso oscilava '' ↔ id e remontava a busca de paciente em loop.
    if (preferred) {
      if (selectedProfessionalId !== preferred) setSelectedProfessionalId(preferred)
      return
    }

    const next =
      locationFilteredProfessionals.length === 1 ? locationFilteredProfessionals[0].id : ''
    if (selectedProfessionalId !== next) setSelectedProfessionalId(next)
  }, [
    locationFilteredProfessionals,
    open,
    preferredProfessionalId,
    selectedProfessionalId,
  ])

  useEffect(() => {
    if (!open) return
    if (selectedServiceId && effectiveServices.some((service) => service.id === selectedServiceId)) return
    setSelectedServiceId(effectiveServices[0]?.id ?? '')
  }, [effectiveServices, open, selectedServiceId])

  useEffect(() => {
    if (!open) {
      setShowNoServiceDialog(false)
      return
    }
    if (noServicesForProfessional) setShowNoServiceDialog(true)
    else setShowNoServiceDialog(false)
  }, [open, noServicesForProfessional])

  useEffect(() => {
    if (!open) return
    if (skipInitialDateResolutionRef.current) {
      skipInitialDateResolutionRef.current = false
      setSelectedTime((current) => (manualFromAgendaContext ? current : null))
      return
    }
    const nextDate = resolveManualPreferredDate(initialDate)
    setSelectedDate(nextDate)
    setSelectedTime(null)
  }, [initialDate, open, manualFromAgendaContext])

  useEffect(() => {
    if (!open) {
      lastSlotScopeKeyRef.current = null
      slotFetchGenRef.current += 1
      setLoadingSlots(false)
      return
    }
    if (!selectedServiceId || slotServiceDuration == null) {
      slotFetchGenRef.current += 1
      setLoadingSlots(false)
      setSlots([])
      setSelectedTime((current) => (manualFromAgendaContext ? current : null))
      setBlockBypassSuggested(false)
      return
    }
    if (professionals.length > 0 && !selectedProfessionalId) {
      slotFetchGenRef.current += 1
      setLoadingSlots(false)
      setSlots([])
      setSelectedTime((current) => (manualFromAgendaContext ? current : null))
      setBlockBypassSuggested(false)
      return
    }

    const scopeKey = [
      selectedDate,
      selectedLocationId,
      selectedProfessionalId,
      selectedServiceId,
    ].join('|')

    let tierForFetch = manualOverrideTier
    if (lastSlotScopeKeyRef.current !== scopeKey) {
      lastSlotScopeKeyRef.current = scopeKey
      tierForFetch = 'none'
      if (manualOverrideTier !== 'none') setManualOverrideTier('none')
      setBlockBypassSuggested(false)
      setRiskAccepted(false)
      setManualTimeUsed(false)
    }

    const gen = ++slotFetchGenRef.current
    setSlots([])
    setLoadingSlots(true)

    const overrides = tierToOverrides(tierForFetch)
    const profId = selectedProfessionalId || undefined
    const locId = selectedLocationId || undefined
    const dayClosedCfg = effectiveClosedDates.some((item) => item.date === selectedDate)

    void (async () => {
      try {
        const times = await getAvailableSlots(
          businessId,
          selectedDate,
          slotServiceDuration,
          profId,
          locId,
          undefined,
          overrides,
        )
        if (gen !== slotFetchGenRef.current) return

        if (times.length === 0 && tierForFetch === 'none' && !dayClosedCfg) {
          const withoutBlocks = await getAvailableSlots(
            businessId,
            selectedDate,
            slotServiceDuration,
            profId,
            locId,
            undefined,
            { ignoreScheduleBlocks: true },
          )
          if (gen !== slotFetchGenRef.current) return
          setBlockBypassSuggested(withoutBlocks.length > 0)
        } else if (gen === slotFetchGenRef.current) {
          setBlockBypassSuggested(false)
        }

        if (gen !== slotFetchGenRef.current) return
        setSlots(times.map((time) => ({ time, status: 'available' as const })))
        setSelectedTime((current) => {
          if (!current) return null
          if (manualFromAgendaContext) return current
          if (manualTimeUsedRef.current) return current
          return times.includes(current) ? current : null
        })
      } catch {
        if (gen !== slotFetchGenRef.current) return
        setSlots([])
        setBlockBypassSuggested(false)
      } finally {
        if (gen === slotFetchGenRef.current) setLoadingSlots(false)
      }
    })()

    return () => {
      slotFetchGenRef.current += 1
    }
  }, [
    businessId,
    effectiveClosedDates,
    manualOverrideTier,
    manualFromAgendaContext,
    open,
    professionals.length,
    selectedDate,
    selectedLocationId,
    selectedProfessionalId,
    selectedServiceId,
    slotServiceDuration,
  ])

  useEffect(() => {
    if (state && 'success' in state) {
      const holdBlockId = pendingHoldBlockIdRef.current
      pendingHoldBlockIdRef.current = null
      invalidatePatientSearchListCache(
        selectedProfessionalId || preferredProfessionalId || null,
      )
      setOpen(false)
      if (holdBlockId) {
        void (async () => {
          const fd = new FormData()
          fd.set('id', holdBlockId)
          await deleteScheduleBlock(fd)
          coalescedRouterRefresh(router)
        })()
      } else {
        coalescedRouterRefresh(router)
      }
    }
  }, [router, state, selectedProfessionalId, preferredProfessionalId])

  function handleOpen() {
    setManualFromAgendaContext(false)
    setIsNovaConsulta(false)
    setPatientName('')
    setPatientPhone('')
    setNoContactPhone(false)
    setPatientCpf('')
    setPatientCity('')
    setPatientConvenio('')
    setNotes('')
    pendingHoldBlockIdRef.current = null
    lastSlotScopeKeyRef.current = null
    setSelectedServiceId(effectiveServices[0]?.id ?? '')
    setSelectedProfessionalId(preferredProfessionalId ?? '')
    setSelectedLocationId(
      resolveManualBookingLocationId({
        locations,
        locationProfessionals,
        professionalId: preferredProfessionalId,
      }),
    )
    setSelectedDate(resolveManualPreferredDate(initialDate))
    setSelectedTime(null)
    setManualOverrideTier('none')
    setBlockBypassSuggested(false)
    setRiskAccepted(false)
    setManualTimeUsed(false)
    setOpen(true)
  }

  const resolvedProfId = selectedProfessional?.id ?? preferredProfessionalId ?? selectedProfessionalId ?? ''
  const resolvedProfName =
    selectedProfessional?.name ??
    preferredProfessionalName ??
    ''

  const effectiveRotation = useMemo((): ProfessionalRotationContext | undefined => {
    if (!resolvedProfId) return undefined
    const entry = professionalRotationContext[resolvedProfId]
    if (!entry || entry.rows.length === 0) return undefined
    return {
      rows: entry.rows,
      anchorYmd: entry.anchorYmd,
      locationId: selectedLocationId ?? null,
    }
  }, [resolvedProfId, professionalRotationContext, selectedLocationId])

  const secretariaConfiguredDate = useCallback(
    (iso: string) => {
      if (!isTempProfessional) return true
      if (!resolvedProfId) return false
      const entry = professionalRotationContext[resolvedProfId]
      return (
        locationIdsConfiguredOnDate({
          isoDate: iso,
          scheduleRows: entry?.rows ?? [],
          anchorYmd: entry?.anchorYmd ?? null,
          locationIds: locations.map((location) => location.id),
          overrides: scheduleOverrides.filter((row) => row.professional_id === resolvedProfId),
        }).length > 0
      )
    },
    [isTempProfessional, resolvedProfId, professionalRotationContext, locations, scheduleOverrides],
  )

  useEffect(() => {
    if (!isTempProfessional || !resolvedProfId || !selectedLocationId) return
    const entry = professionalRotationContext[resolvedProfId]
    const configured = locationIdsConfiguredOnDate({
      isoDate: selectedDate,
      scheduleRows: entry?.rows ?? [],
      anchorYmd: entry?.anchorYmd ?? null,
      locationIds: locations.map((location) => location.id),
      overrides: scheduleOverrides.filter((row) => row.professional_id === resolvedProfId),
    })
    if (configured.length === 0 || configured.includes(selectedLocationId)) return
    setSelectedLocationId(configured[0]!)
  }, [
    isTempProfessional,
    resolvedProfId,
    selectedDate,
    selectedLocationId,
    locations,
    professionalRotationContext,
    scheduleOverrides,
  ])

  const blocksScopedForConfirm = useMemo(() => {
    const sb = scheduleBlocksProp ?? []
    if (!resolvedProfId) return sb
    return sb.filter((b) => !b.professional_id || b.professional_id === resolvedProfId)
  }, [scheduleBlocksProp, resolvedProfId])

  const calendarDayClosed = effectiveClosedDates.some((item) => item.date === selectedDate)

  const nonWorkingConfiguredDay = useMemo(
    () =>
      isNonWorkingConfiguredDay(
        selectedDate,
        effectiveClosedWeekdays,
        effectiveClosedDates,
        effectiveRotation,
        resolvedProfId && selectedLocationId
          ? {
              professionalId: resolvedProfId,
              locationId: selectedLocationId,
              scheduleOverrides,
            }
          : undefined,
      ),
    [
      selectedDate,
      effectiveClosedWeekdays,
      effectiveClosedDates,
      effectiveRotation,
      resolvedProfId,
      selectedLocationId,
      scheduleOverrides,
    ],
  )

  const manualTimeOnNonWorkingDay = nonWorkingConfiguredDay && !!selectedTime

  const manualWorkingRanges = useMemo(
    () =>
      resolvedProfId && selectedLocationId
        ? resolveWorkingRangesForManualBooking({
            selectedDate,
            selectedLocationId,
            professionalId: resolvedProfId,
            scheduleRows: effectiveRotation?.rows ?? [],
            anchorYmd: effectiveRotation?.anchorYmd ?? null,
            scheduleOverrides,
          })
        : [],
    [
      selectedDate,
      selectedLocationId,
      resolvedProfId,
      effectiveRotation,
      scheduleOverrides,
    ],
  )

  const manualScheduleHoursHint = useMemo(
    () => formatWorkingRangesHint(manualWorkingRanges),
    [manualWorkingRanges],
  )

  // Fora do expediente por ranges do profissional — OU horário que não está na grade
  // retornada por getAvailableSlots (ex.: fallback do negócio 09h–11h com clique em 01:00).
  // Antes só ranges.length > 0 disparava; ranges vazio + slots do negócio deixava criar sem aviso.
  const selectedTimeHm = selectedTime?.slice(0, 5) ?? ''
  const timeNotInAvailableSlots =
    !loadingSlots &&
    !!selectedTimeHm &&
    slots.length > 0 &&
    !slots.some((slot) => slot.time.slice(0, 5) === selectedTimeHm)

  const timeOutsideWorkingRanges =
    !!selectedTimeHm &&
    !!selectedService &&
    manualWorkingRanges.length > 0 &&
    !isAppointmentWithinWorkingRanges(
      selectedTimeHm,
      selectedService.duration_min ?? 30,
      manualWorkingRanges,
    )

  const manualTimeOutsideSchedule =
    !!selectedService &&
    !nonWorkingConfiguredDay &&
    (timeOutsideWorkingRanges || timeNotInAvailableSlots)

  const otherLocationsOnDay = useMemo(
    () =>
      findOtherLocationsConfiguredOnDay({
        selectedDate,
        selectedLocationId: selectedLocationId,
        professionalId: resolvedProfId,
        locations,
        locationProfessionals,
        locationProfessionalClosedWeekdays,
        scheduleOverrides,
        scheduleRows: effectiveRotation?.rows,
        anchorYmd: effectiveRotation?.anchorYmd ?? null,
      }),
    [
      selectedDate,
      selectedLocationId,
      resolvedProfId,
      locations,
      locationProfessionals,
      locationProfessionalClosedWeekdays,
      scheduleOverrides,
      effectiveRotation,
    ],
  )

  const otherLocationWarningText = useMemo(
    () => formatOtherLocationWarning(otherLocationsOnDay),
    [otherLocationsOnDay],
  )

  const otherLocationConflict =
    otherLocationsOnDay.length > 0 && !!selectedTime

  const blockedTimeSelected =
    !!selectedService &&
    !!selectedTime &&
    slotTouchesScheduleBlock({
      blocks: blocksScopedForConfirm,
      isoDate: selectedDate,
      preferredTimeHm: selectedTime,
      durationMin: selectedService.duration_min ?? 30,
      locationId: selectedLocationId || undefined,
      professionalId: resolvedProfId || undefined,
    })
  const selectedPlaceLabel =
    formatAttendancePlace({
      name: selectedLocation?.name ?? '',
      city: selectedLocation?.address_city,
    }) ?? 'a unidade selecionada'

  const secretariaOffUnitDay =
    isTempProfessional && !!selectedDate && !secretariaConfiguredDate(selectedDate)

  const requiresOverrideConfirm =
    calendarDayClosed ||
    blockedTimeSelected ||
    (!isTempProfessional && manualTimeOnNonWorkingDay) ||
    manualTimeOutsideSchedule ||
    otherLocationConflict

  const overrideConfirmDescription = useMemo(() => {
    const parts: string[] = []
    if (otherLocationConflict && otherLocationWarningText) parts.push(otherLocationWarningText)
    if (calendarDayClosed) parts.push('o dia está marcado como fechado')
    if (manualTimeOnNonWorkingDay && !isTempProfessional) {
      parts.push(`não há agenda configurada em ${selectedPlaceLabel} nesta data`)
    }
    if (manualTimeOutsideSchedule) {
      parts.push('o horário escolhido está fora do expediente configurado')
    }
    if (blockedTimeSelected) parts.push('o horário coincide com um bloqueio na agenda')
    return parts.join('; ')
  }, [
    blockedTimeSelected,
    calendarDayClosed,
    manualTimeOnNonWorkingDay,
    manualTimeOutsideSchedule,
    otherLocationConflict,
    otherLocationWarningText,
    isTempProfessional,
    selectedPlaceLabel,
  ])

  const canSubmit =
    !isPending &&
    !loadingSlots &&
    patientName.trim().length > 0 &&
    (noContactPhone || patientPhone.replace(/\D/g, '').length >= 10) &&
    !!selectedService &&
    (!!resolvedProfId || professionals.length === 0) &&
    !!selectedDate &&
    !!selectedTime &&
    !secretariaOffUnitDay &&
    (!requiresOverrideConfirm || riskAccepted)

  const noProfSelected = professionals.length > 0 && !preferredProfessionalId

  const handleWeekDateSelect = useCallback((date: string) => {
    setSelectedDate(date)
    setManualTimeUsed(false)
    setRiskAccepted(false)
  }, [])

  const handleWeekTimeSelect = useCallback((time: string) => {
    setManualTimeUsed(false)
    setSelectedTime(time)
    setRiskAccepted(false)
  }, [])

  const handleWeekManualTimeUsed = useCallback(() => {
    setManualTimeUsed(true)
    setRiskAccepted(false)
  }, [])

  return (
    <>
      {showFab ? (
      <button
        type="button"
        onClick={noProfSelected ? undefined : handleOpen}
        title={noProfSelected ? 'Selecione um profissional na agenda para criar um agendamento' : 'Criar agendamento manual'}
        className={[
          // Acima do PDashboardBottomNav (z-40) no mobile; bottom compensa altura da barra + safe area
          'fixed z-[45] inline-flex h-14 items-center gap-2 rounded-full px-5 text-sm font-bold shadow-[0_16px_40px_rgba(0,80,97,0.28)] transition-all',
          'right-4 bottom-[calc(1rem+4.5rem+env(safe-area-inset-bottom,0px))] md:right-6 md:bottom-6',
          noProfSelected
            ? 'cursor-not-allowed bg-surface-container-high text-outline opacity-60'
            : 'bg-primary text-on-primary hover:brightness-110',
        ].join(' ')}
      >
        <Plus className="h-5 w-5" />
      </button>
      ) : null}

      <NoServiceAvailableDialog
        open={showNoServiceDialog}
        catalogEmpty={catalogEmpty}
        onClose={() => setShowNoServiceDialog(false)}
      />

      {open ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 sm:items-center sm:p-6">
          <div className="flex h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-t-[2rem] border border-outline-variant/30 bg-surface-container-lowest shadow-2xl sm:h-auto sm:max-h-[90vh] sm:rounded-[2rem]">
            <div className="flex items-center justify-between border-b border-outline-variant/20 px-5 py-4 sm:px-6">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-outline">Agenda</p>
                <h2 className="mt-1 text-lg font-black text-on-surface">
                  {isNovaConsulta ? 'Nova consulta' : 'Criar agendamento manual'}
                </h2>
                {isNovaConsulta ? (
                  <p className="mt-0.5 text-xs text-on-surface-variant">
                    Dados pré-preenchidos — você pode alterar paciente, serviço e profissional.
                  </p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="inline-flex h-10 w-10 items-center justify-center rounded-2xl text-on-surface-variant transition-colors hover:bg-surface-container-high"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              action={formAction}
              onSubmit={(event) => {
                if (!noServicesForProfessional) return
                event.preventDefault()
                setShowNoServiceDialog(true)
              }}
              className="flex min-h-0 flex-1 flex-col overflow-hidden"
            >
              <input type="hidden" name="business_id" value={businessId} />
              <input type="hidden" name="preferred_date" value={selectedDate} />
              <input type="hidden" name="preferred_time" value={selectedTime ?? ''} />
              <input type="hidden" name="service_id" value={selectedService?.id ?? ''} />
              <input type="hidden" name="service_name" value={selectedService?.name ?? ''} />
              <input type="hidden" name="service_duration_min" value={selectedService?.duration_min ?? 30} />
              <input type="hidden" name="professional_id" value={resolvedProfId} />
              <input type="hidden" name="professional_name" value={resolvedProfName} />
              <input type="hidden" name="location_id" value={selectedLocation?.id ?? ''} />
              <input type="hidden" name="location_name" value={selectedLocation?.name ?? ''} />
              <input type="hidden" name="contact_phone_available" value={noContactPhone ? 'no' : 'yes'} />
              {requiresOverrideConfirm && riskAccepted ? (
                <input type="hidden" name="confirm_override_blocked" value="yes" />
              ) : null}

              <div className="flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
              <div className="border-b border-outline-variant/20 p-5 sm:p-6 lg:flex-[1.05] lg:min-h-0 lg:overflow-y-auto lg:border-b-0 lg:border-r">
                <div className="mb-4">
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
                        if (p.cpf_digits) setPatientCpf(formatCPF(p.cpf_digits))
                        setPatientCity(p.city?.trim() ?? '')
                      }}
                    />
                    <p className="mt-1.5 text-[11px] text-on-surface-variant">
                      Ou preencha nome e telefone abaixo para um paciente novo.
                    </p>
                  </div>

                <Field label="Paciente" icon={User}>
                  <input
                    type="text"
                    name="patient_name"
                    value={patientName}
                    onChange={(event) => setPatientName(event.target.value)}
                    onBlur={() => setPatientName((current) => normalizePatientNameInput(current))}
                    placeholder="Nome completo"
                    autoComplete="off"
                    autoCorrect="off"
                    spellCheck={false}
                    maxLength={200}
                    className={inputClass}
                  />
                </Field>

                {!noContactPhone ? (
                  <div className="mt-4">
                    <Field label="Telefone" icon={Phone}>
                      <input
                        name="patient_phone"
                        value={patientPhone}
                        onChange={(event) => setPatientPhone(formatBrazilPhone(event.target.value))}
                        placeholder="(11) 99999-9999"
                        className={inputClass}
                      />
                    </Field>
                  </div>
                ) : (
                  <input type="hidden" name="patient_phone" value="" />
                )}

                <label className="mt-3 flex cursor-pointer items-start gap-2.5 rounded-xl border border-outline-variant/30 bg-surface-container-high/40 px-3 py-2.5">
                  <input
                    type="checkbox"
                    checked={noContactPhone}
                    onChange={(event) => {
                      setNoContactPhone(event.target.checked)
                      if (event.target.checked) setPatientPhone('')
                    }}
                    className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer rounded border-outline-variant/50 text-primary focus:ring-primary/70"
                  />
                  <span className="text-[12px] leading-snug text-on-surface-variant">
                    Paciente sem telefone. O agendamento será registrado, mas confirmações por WhatsApp não
                    serão enviadas ao paciente.
                  </span>
                </label>

                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <Field label="CPF (opcional)" icon={IdCard}>
                    <input
                      name="patient_cpf"
                      value={patientCpf}
                      onChange={(event) => setPatientCpf(formatCPF(event.target.value))}
                      placeholder="000.000.000-00"
                      inputMode="numeric"
                      className={inputClass}
                    />
                  </Field>

                  <Field label="Cidade (opcional)" icon={MapPin}>
                    <input
                      type="text"
                      name="patient_city"
                      autoComplete="address-level2"
                      value={patientCity}
                      onChange={(event) => setPatientCity(event.target.value)}
                      placeholder="São Paulo"
                      className={inputClass}
                    />
                  </Field>

                  <Field label="Convênio (opcional)" icon={IdCard}>
                    <input
                      type="text"
                      name="patient_convenio"
                      value={patientConvenio}
                      onChange={(event) => setPatientConvenio(event.target.value.slice(0, 200))}
                      placeholder="Ex.: Unimed, Tamio, VIP"
                      maxLength={200}
                      autoComplete="off"
                      className={inputClass}
                    />
                  </Field>
                </div>

                {digitsOnly(patientCpf).length === 11 ? (
                  <div className="mt-3">
                    <CpfUnifyBanner
                      cpf={patientCpf}
                      patientPhone={patientPhone}
                      patientName={patientName}
                    />
                  </div>
                ) : null}

                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  {locations.length > 0 ? (
                    <Field label="Unidade" icon={MapPin}>
                      <select
                        value={selectedLocationId}
                        onChange={(event) => setSelectedLocationId(event.target.value)}
                        className={inputClass}
                      >
                        {locations.map((location) => (
                          <option key={location.id} value={location.id}>{location.name}</option>
                        ))}
                      </select>
                    </Field>
                  ) : null}

                  {professionals.length > 0 ? (
                    <Field label="Profissional" icon={UserCircle2}>
                      <select
                        value={selectedProfessionalId}
                        onChange={(event) => setSelectedProfessionalId(event.target.value)}
                        className={inputClass}
                      >
                        <option value="">Selecione</option>
                        {locationFilteredProfessionals.map((professional) => (
                          <option key={professional.id} value={professional.id}>{professional.name}</option>
                        ))}
                      </select>
                    </Field>
                  ) : null}
                </div>

                <div className="mt-4 grid gap-4">
                  <Field label="Serviço" >
                    {noServicesForProfessional ? (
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
                      onChange={(event) => setSelectedServiceId(event.target.value)}
                      className={
                        noServicesForProfessional
                          ? `${inputClass} border-amber-500/50`
                          : inputClass
                      }
                    >
                      {noServicesForProfessional ? (
                        <option value="">Nenhum serviço disponível</option>
                      ) : (
                        <>
                          <option value="">Selecione</option>
                          {effectiveServices.map((service) => (
                            <option key={service.id} value={service.id}>
                              {service.name} · {service.duration_min} min
                            </option>
                          ))}
                        </>
                      )}
                    </select>
                  </Field>

                  <Field label="Observações" icon={AlertCircle}>
                    <textarea
                      name="notes"
                      value={notes}
                      onChange={(event) => setNotes(event.target.value.slice(0, 200))}
                      rows={4}
                      placeholder="Observações internas ou preferências do paciente"
                      className={`${inputClass} resize-none`}
                    />
                  </Field>
                </div>

                {state && 'error' in state ? (
                  <div className="mt-4 rounded-2xl border border-error/20 bg-error-container px-4 py-3 text-sm text-on-error-container">
                    {state.error}
                  </div>
                ) : null}

                {state && 'success' in state ? (
                  <div className="mt-4 flex items-center gap-2 rounded-2xl border border-primary/20 bg-primary/10 px-4 py-3 text-sm text-primary">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    Agendamento criado com sucesso.
                  </div>
                ) : null}
              </div>

              <div className="p-5 sm:p-6 lg:flex-[0.95] lg:min-h-0 lg:overflow-y-auto">
                <div className="mb-4 flex items-center gap-2 text-sm font-bold text-on-surface">
                  <CalendarDays className="h-4 w-4 text-primary" />
                  Data e horário
                </div>

                {calendarDayClosed && manualOverrideTier !== 'skipAll' ? (
                  <div className="mb-3 rounded-2xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-on-surface">
                    <p className="font-semibold text-amber-900 dark:text-amber-100">Dia fechado na configuração.</p>
                    <p className="mt-1 text-xs text-on-surface-variant leading-snug">
                      Os horários normais não são exibidos. Você pode carregar a grade como se o dia estivesse aberto e confirmar ao salvar.
                    </p>
                    <button
                      type="button"
                      onClick={() => setManualOverrideTier('skipAll')}
                      className="mt-3 inline-flex cursor-pointer items-center rounded-xl border border-amber-600/50 bg-surface-container-lowest px-3 py-2 text-xs font-bold text-amber-900 dark:text-amber-100"
                    >
                      Carregar horários (ignorar fechamento)
                    </button>
                  </div>
                ) : null}

                {blockBypassSuggested && manualOverrideTier !== 'skipBlocks' && manualOverrideTier !== 'skipAll' && !calendarDayClosed ? (
                  <div className="mb-3 rounded-2xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-on-surface">
                    <p className="font-semibold text-amber-900 dark:text-amber-100">Bloqueio de agenda neste dia.</p>
                    <p className="mt-1 text-xs text-on-surface-variant leading-snug">
                      Há horários livres apenas se ignorarmos os intervalos bloqueados cadastrados.
                    </p>
                    <button
                      type="button"
                      onClick={() => setManualOverrideTier('skipBlocks')}
                      className="mt-3 inline-flex cursor-pointer items-center rounded-xl border border-amber-600/50 bg-surface-container-lowest px-3 py-2 text-xs font-bold text-amber-900 dark:text-amber-100"
                    >
                      Mostrar horários (ignorar bloqueios)
                    </button>
                  </div>
                ) : null}

                {manualTimeOnNonWorkingDay || secretariaOffUnitDay ? (
                  <div className="mb-3 rounded-2xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-on-surface">
                    <p className="font-semibold text-amber-900 dark:text-amber-100">
                      Sem agenda em {selectedPlaceLabel}
                    </p>
                    <p className="mt-1 text-xs text-on-surface-variant leading-snug">
                      {isTempProfessional
                        ? 'Escolha um dia em que essa unidade está configurada para a secretaria.'
                        : 'Não há expediente configurado para esta data. Marque a confirmação abaixo para registrar mesmo assim.'}
                    </p>
                  </div>
                ) : null}

                {manualTimeOutsideSchedule ? (
                  <div className="mb-3 rounded-2xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-on-surface">
                    <p className="font-semibold text-amber-900 dark:text-amber-100">
                      Horário fora do expediente configurado
                    </p>
                    <p className="mt-1 text-xs text-on-surface-variant leading-snug">
                      {selectedTimeHm} não está na grade de horários disponíveis deste dia
                      {manualScheduleHoursHint ? ` (${manualScheduleHoursHint})` : ''}. Confirme abaixo para
                      registrar mesmo assim.
                    </p>
                  </div>
                ) : null}

                {otherLocationConflict ? (
                  <div className="mb-3 rounded-2xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-on-surface">
                    <p className="font-semibold text-amber-900 dark:text-amber-100">Agenda em outra unidade neste dia</p>
                    <p className="mt-1 text-xs text-on-surface-variant leading-snug">
                      {otherLocationWarningText.charAt(0).toUpperCase() + otherLocationWarningText.slice(1)}.
                      Confirme abaixo para registrar a consulta em {selectedPlaceLabel} mesmo assim.
                    </p>
                  </div>
                ) : null}

                {requiresOverrideConfirm ? (
                  <label className="mb-4 flex cursor-pointer items-start gap-3 rounded-2xl border border-error/25 bg-error/5 px-4 py-3 text-sm leading-snug text-on-surface">
                    <input
                      type="checkbox"
                      checked={riskAccepted}
                      onChange={(e) => setRiskAccepted(e.target.checked)}
                      className="mt-0.5 size-4 shrink-0 rounded border-outline-variant accent-primary cursor-pointer"
                    />
                    <span>
                      Confirmo que desejo registrar este agendamento mesmo assim, pois{' '}
                      {overrideConfirmDescription}.
                    </span>
                  </label>
                ) : null}

                <WeekPicker
                  selectedDate={selectedDate}
                  onSelect={handleWeekDateSelect}
                  slots={slots}
                  loadingSlots={loadingSlots}
                  selectedTime={selectedTime}
                  onSelectTime={handleWeekTimeSelect}
                  onManualTimeUsed={handleWeekManualTimeUsed}
                  closedWeekdays={effectiveClosedWeekdays}
                  closedDates={effectiveClosedDates}
                  rotation={effectiveRotation}
                  allowManualTimeInput
                  allowAnyFutureDay={manualOverrideTier !== 'none'}
                  isConfiguredDate={isTempProfessional ? secretariaConfiguredDate : undefined}
                />
              </div>
              </div>

              <div className="flex-none border-t border-outline-variant/20 px-5 pt-4 pb-[max(1rem,env(safe-area-inset-bottom,0px))] sm:px-6">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="text-xs text-on-surface-variant">
                    {selectedService
                      ? `${selectedService.name} · ${selectedService.duration_min} min`
                      : noServicesForProfessional
                        ? serviceSetupAccess.canManageCatalog ||
                          serviceSetupAccess.canEnableProfessionalServices
                          ? 'Cadastre ou habilite um serviço para este profissional'
                          : 'Peça ao dono do negócio para habilitar um serviço'
                        : 'Selecione um serviço para carregar os horários'}
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setOpen(false)}
                      className="inline-flex items-center justify-center rounded-2xl px-4 py-3 text-sm font-semibold text-on-surface-variant transition-colors hover:bg-surface-container-high"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={!canSubmit}
                      className="inline-flex min-w-[170px] items-center justify-center gap-2 rounded-2xl bg-primary px-5 py-3 text-sm font-bold text-on-primary transition-all hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                      Criar agendamento
                    </button>
                  </div>
                </div>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </>
  )
}