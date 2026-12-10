'use client'

import { Fragment, useActionState, useState, useEffect, useTransition, useMemo, useRef } from 'react'
import { useRouter } from 'next/navigation'
import {
  submitBookingRequest,
  getAvailableSlots,
  type BookingRequestState,
  type SlotInfo,
} from '@/lib/actions/booking-request'
import {
  addPersonProfile,
  type PersonProfileState,
  type UserPersonProfile,
} from '@/lib/actions/user-person-profiles'
import type { ActiveBookingLock } from '@/lib/booking/duplicate-active-booking'
import { normalizePatientNameInput } from '@/lib/patients/normalize-patient-name'
import {
  locationsWithSchedulingAvailability,
  resolvePublicBookingRedirectUrl,
  shouldAutoSkipLocationStep,
  splitLocationsForPublicBooking,
} from '@/lib/booking/public-booking-redirect'
import {
  firstOpenBookingDate,
  isSelectableBookingDay,
  nextSelectableBookingDateAfter,
  pickBookingDate,
  previousSelectableBookingDateBefore,
  type ProfessionalRotationContext,
} from '@/lib/booking/selectable-booking-days'
import { resolveProfessionalClosedWeekdays } from '@/lib/booking/closed-weekdays'
import type { PublicProfessionalRotationEntry } from '@/lib/actions/professionals'
import {
  CalendarDays,
  Loader2,
  CheckCircle2,
  MessageCircle,
  Clock,
  BriefcaseBusiness,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  ChevronUp,
  UserCircle2,
  AlertCircle,
  MapPin,
  ExternalLink,
  User,
  Users,
  Plus,
  Pencil,
  X,
} from 'lucide-react'
import { PublicMediaImage, PublicMediaImageFill } from '@/components/booking/PublicMediaImage'
import { EmbeddedProfileForm, type ProfileInitialData } from './InlineProfileModal'
import { GuestBookingContactForm } from './GuestBookingContactForm'
import { AddPersonModal } from './AddPersonModal'

// ── Inline add-person form (used inside the info step, no modal overlay) ─────
function InlineAddPersonForm({
  onAdded,
  onCancel,
}: {
  onAdded: (person: UserPersonProfile) => void
  onCancel: () => void
}) {
  const router = useRouter()
  const [addState, addFormAction, addPending] = useActionState<PersonProfileState, FormData>(
    addPersonProfile,
    undefined,
  )
  const [phone, setPhone] = useState('')
  const successHandled = useRef(false)

  useEffect(() => {
    if (!addState || !('success' in addState) || !addState.person || successHandled.current) return
    successHandled.current = true
    onAdded(addState.person)
    router.refresh()
  }, [addState, onAdded, router])

  return (
    <div className="rounded-2xl border-2 border-primary/30 bg-primary/5 p-4 space-y-3">
      <div className="flex items-center justify-between mb-1">
        <p className="text-sm font-bold text-on-surface">Dados da nova pessoa</p>
        <button
          type="button"
          onClick={onCancel}
          className="w-7 h-7 flex items-center justify-center rounded-lg text-on-surface-variant hover:bg-surface-container-high transition-colors cursor-pointer"
          aria-label="Cancelar"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      <form action={addFormAction} className="space-y-3">
        <div>
          <label htmlFor="iapf-full_name" className="block text-xs font-semibold text-on-surface-variant mb-1">
            Nome completo <span className="text-red-500">*</span>
          </label>
          <input
            id="iapf-full_name"
            name="full_name"
            type="text"
            required
            autoComplete="name"
            placeholder="Ex: MARIA SILVA"
            onChange={e => { e.target.value = normalizePatientNameInput(e.target.value) }}
            className="w-full px-4 py-3 rounded-xl border border-outline-variant bg-surface-container-high text-on-surface placeholder-outline focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition text-sm uppercase"
          />
        </div>
        <div>
          <label htmlFor="iapf-phone" className="block text-xs font-semibold text-on-surface-variant mb-1">
            Telefone <span className="text-on-surface-variant/50 font-normal text-xs">(opcional)</span>
          </label>
          <input
            id="iapf-phone"
            name="phone"
            type="tel"
            inputMode="numeric"
            autoComplete="tel"
            value={phone}
            onChange={e => setPhone(formatBrazilPhoneInput(e.target.value))}
            placeholder="(00) 00000-0000"
            className="w-full px-4 py-3 rounded-xl border border-outline-variant bg-surface-container-high text-on-surface placeholder-outline focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition text-sm"
          />
        </div>
        <div>
          <label htmlFor="iapf-birth_date" className="block text-xs font-semibold text-on-surface-variant mb-1">
            Data de nascimento <span className="text-on-surface-variant/50 font-normal text-xs">(opcional)</span>
          </label>
          <input
            id="iapf-birth_date"
            name="birth_date"
            type="date"
            className="w-full px-4 py-3 rounded-xl border border-outline-variant bg-surface-container-high text-on-surface placeholder-outline focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition text-sm"
          />
        </div>
        <div>
          <label htmlFor="iapf-city" className="block text-xs font-semibold text-on-surface-variant mb-1">
            Cidade <span className="text-on-surface-variant/50 font-normal text-xs">(opcional)</span>
          </label>
          <input
            id="iapf-city"
            name="address_cidade"
            type="text"
            autoComplete="address-level2"
            placeholder="São Paulo"
            className="w-full px-4 py-3 rounded-xl border border-outline-variant bg-surface-container-high text-on-surface placeholder-outline focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition text-sm"
          />
        </div>
        {addState && 'error' in addState && (
          <p className="text-xs text-red-600 font-medium">{addState.error}</p>
        )}
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 text-sm font-semibold text-on-surface-variant bg-surface-container-high hover:bg-surface-container-highest px-4 py-2.5 rounded-xl transition-colors cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={addPending}
            className="flex-1 flex items-center justify-center gap-2 gradient-primary text-on-primary font-bold py-2.5 rounded-xl transition-all text-sm disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
          >
            {addPending && <Loader2 className="w-4 h-4 animate-spin" />}
            {addPending ? 'Salvando...' : 'Salvar'}
          </button>
        </div>
      </form>
    </div>
  )
}
import { ProfessionalProfileModal } from './ProfessionalProfileModal'
import {
  getLocationAddressParts,
  getLocationCityLabel,
  type PublicBusinessLocation,
} from './agenda/lib'
import { formatBrazilPhoneInput } from '@/lib/phone/format-brazil-phone-input'
import {
  computeBaseServicesForBookingWithLinks,
  computeEffectiveServicesAtLocation,
  isProfessionalLinkedToServiceAtLocation,
  normalizeProfessionalServiceLinks,
  type ProfessionalServiceLinkRow,
} from '@/lib/booking/effective-services'
import { getServiceLocationIds } from '@/lib/booking/service-location-scope'
import { ServicePriceHighlight } from '@/components/booking/ServicePriceHighlight'
import { formatServicePricePhrase, resolveServicePriceDisplay } from '@/lib/booking/service-price-display'

export interface BusinessService {
  id: string
  name: string
  duration_min: number
  price_cents: number | null
  image_url: string | null
  location_id?: string | null
  is_campaign_only?: boolean
}


export interface BusinessProfessional {
  id: string
  name: string
  profession?: string | null
  practice_areas?: string[]
  specialty: string | null
  avatar_url: string | null
  /** Texto opcional cadastrado no painel; exibido no modal Ver perfil. */
  public_description?: string | null
}

export type BusinessLocation = Pick<
  PublicBusinessLocation,
  | 'id'
  | 'name'
  | 'is_main'
  | 'address_street'
  | 'address_number'
  | 'address_complement'
  | 'address_district'
  | 'address_zip'
  | 'address_city'
  | 'address_state'
  | 'public_booking_redirect_enabled'
  | 'public_booking_redirect_url'
>

interface BookingFormProps {
  businessId: string
  businessName: string
  businessAvatarUrl?: string | null
  whatsappUrl: string | null
  services: BusinessService[]
  professionals: BusinessProfessional[]
  locations: BusinessLocation[]
  closedWeekdays?: number[]
  closedDates?: { date: string; reason: string | null; professional_id?: string | null }[]
  locationSchedules?: Record<string, { closedWeekdays: number[]; closedDates: { date: string; reason: string | null; professional_id?: string | null }[] }>
  /** Vínculos profissional–serviço (com location_id opcional) */
  professionalServiceLinks?: ProfessionalServiceLinkRow[]
  /** @deprecated Use professionalServiceLinks */
  professionalServices?: Record<string, string[]>
  /** professionalId → weekday numbers the professional does NOT work (global / fallback) */
  professionalClosedWeekdays?: Record<string, number[]>
  /** locationId → professionalId → weekday numbers the professional does NOT work at that location */
  locationProfessionalClosedWeekdays?: Record<string, Record<string, number[]>>
  /** locationId → professionalIds[] that have working schedule rows at that location */
  locationProfessionals?: Record<string, string[]>
  /** professionalId → YYYY-MM-DD dates with temporary schedule override */
  professionalOverrideDates?: Record<string, string[]>
  /** locationId → professionalId → override dates (prioritário ao escolher unidade) */
  professionalOverrideDatesByLocation?: Record<string, Record<string, string[]>>
  /** locationId → profIds que só têm temporário na unidade (sem agenda recorrente local) */
  professionalOverrideOnlyAtLocation?: Record<string, string[]>
  /** professionalId → agenda rotativa + âncora para filtrar dias no calendário */
  professionalRotationContext?: Record<string, PublicProfessionalRotationEntry>
  /**
   * When a logged-in user has already saved their profile data (name + phone)
   * the info step is skipped and replaced with a confirmation card.
   */
  prefillProfile?: { name: string; phone: string }
  /**
   * When a logged-in user hasn't completed their profile yet, this provides
   * the partial data (email + any saved fields) for the embedded profile form.
   */
  initialProfileData?: ProfileInitialData
  /** Whether the current visitor is authenticated. Unauthenticated users see a login/register gate. */
  isLoggedIn: boolean
  /** When true, the business does not allow a new booking if the patient already has an active one */
  blockMultipleActiveBookings?: boolean
  /** Active bookings per person + professional for logged-in duplicate UI */
  activeBookingLocks?: ActiveBookingLock[]
  /** Person profiles saved by the user — when present, shown as booking-for options */
  personProfiles?: UserPersonProfile[]
  /** Pré-seleção via link de campanha (query params validados no servidor) */
  initialProfessionalId?: string
  initialLocationId?: string
  initialServiceId?: string
  /** Data sugerida via link (YYYY-MM-DD, validada no servidor) */
  initialPreferredDate?: string
  /** Quando true (com initialPreferredDate), impede trocar a data no agendamento */
  lockPreferredDate?: boolean
  /** Slots pré-buscados no RSC para a data inicial (reduz cascata no first paint). */
  initialAvailableSlots?: string[]
  /** Quando true, o resumo compacto no formulário fica oculto (hero da página já mostra os detalhes). */
  hidePrefillSummary?: boolean
  /** `false` quando o link traz `preco=0`. Padrão: mostrar se o serviço tiver preço. */
  showServicePrice?: boolean
}

/** Referências estáveis — evita recriar [] / {} a cada render (quebrava deps de useEffect). */
const EMPTY_WEEKDAYS: number[] = []
const EMPTY_CLOSED_DATES: {
  date: string
  reason: string | null
  professional_id?: string | null
}[] = []
const EMPTY_LOCATION_SCHEDULES: NonNullable<BookingFormProps['locationSchedules']> = {}
const EMPTY_PROFESSIONAL_SERVICES: Record<string, string[]> = {}

const EMPTY_PROFESSIONAL_ROTATION: Record<string, PublicProfessionalRotationEntry> = {}

function toRotationContext(
  entry: PublicProfessionalRotationEntry | undefined,
  locationId: string | null | undefined,
): ProfessionalRotationContext | undefined {
  if (!entry || entry.rows.length === 0) return undefined
  return {
    rows: entry.rows,
    anchorYmd: entry.anchorYmd,
    locationId: locationId ?? null,
  }
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function todayISO() {
  const d = new Date()
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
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

function formatPrice(cents: number) {
  return (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

function CampaignPrefillSummary({
  professional,
  location,
  service,
  businessAvatarUrl,
  businessName,
  showServicePrice = true,
}: {
  professional: BusinessProfessional | null
  location: BusinessLocation | null
  service: BusinessService | null
  businessAvatarUrl?: string | null
  businessName?: string
  showServicePrice?: boolean
}) {
  const [expanded, setExpanded] = useState(false)

  if (!professional && !location && !service) return null

  const addressLine = location ? getLocationAddressParts(location).join(', ') : ''
  const cityLabel = location ? getLocationCityLabel(location) : null
  const servicePricePhrase = formatServicePricePhrase(
    resolveServicePriceDisplay({
      priceCents: service?.price_cents,
      isCampaignOnly: service?.is_campaign_only,
      showPrice: showServicePrice,
    }),
  )

  return (
    <div className="mb-4 sm:mb-5" aria-label="Resumo do agendamento selecionado">
      <div className="rounded-xl border border-primary/20 bg-primary/5 px-3 py-2.5 text-xs sm:text-sm">
        <div className="flex items-center gap-2.5 sm:gap-3">
          {professional?.avatar_url ? (
            <div className="relative h-9 w-9 shrink-0 overflow-hidden rounded-lg ring-2 ring-primary/10 sm:h-10 sm:w-10">
              <PublicMediaImageFill
                src={professional.avatar_url}
                alt=""
                displayWidth={40}
                className="object-cover"
              />
            </div>
          ) : businessAvatarUrl ? (
            <div className="relative h-9 w-9 shrink-0 overflow-hidden rounded-lg ring-2 ring-primary/10 sm:h-10 sm:w-10">
              <PublicMediaImageFill
                src={businessAvatarUrl}
                alt=""
                displayWidth={40}
                className="object-cover"
              />
            </div>
          ) : service?.image_url ? (
            <div className="relative h-9 w-9 shrink-0 overflow-hidden rounded-lg ring-2 ring-primary/10 sm:h-10 sm:w-10">
              <PublicMediaImageFill
                src={service.image_url}
                alt=""
                displayWidth={40}
                className="object-cover"
              />
            </div>
          ) : null}

          <div className="min-w-0 flex-1">
            {(professional?.name ?? service?.name) ? (
              <p className="truncate font-semibold leading-snug text-on-surface sm:text-sm">
                {professional?.name ?? service?.name}
              </p>
            ) : null}
            {location ? (
              <div className="mt-0.5 min-w-0">
                <p className="flex min-w-0 items-center gap-1 truncate text-[11px] leading-snug text-on-surface-variant sm:text-xs">
                  <MapPin className="h-3 w-3 shrink-0 opacity-70" aria-hidden />
                  <span className="truncate">{location.name}</span>
                </p>
                {cityLabel ? (
                  <p className="mt-0.5 truncate pl-4 text-[10px] leading-snug text-outline sm:text-[11px]">
                    {cityLabel}
                  </p>
                ) : null}
              </div>
            ) : null}
            {servicePricePhrase ? (
              <p className="mt-1 text-xs font-bold text-primary">{servicePricePhrase}</p>
            ) : null}
          </div>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              aria-expanded={expanded}
              className="inline-flex cursor-pointer items-center gap-0.5 rounded-lg px-2 py-1 text-xs font-semibold text-primary transition-colors hover:bg-primary/10"
            >
              {expanded ? (
                <>
                  <ChevronUp className="h-3.5 w-3.5" aria-hidden />
                  <span className="hidden sm:inline">Ocultar</span>
                </>
              ) : (
                <>
                  <ChevronDown className="h-3.5 w-3.5" aria-hidden />
                  <span>Detalhes</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {expanded ? (
        <div className="mt-2 overflow-hidden rounded-2xl border border-primary/20 bg-surface-container-lowest divide-y divide-outline-variant/20">
          {professional ? (
            <div className="flex gap-3 px-3 py-3 sm:gap-3.5 sm:px-4 sm:py-3.5">
              {professional.avatar_url ? (
                <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-xl ring-1 ring-outline-variant/30">
                  <PublicMediaImageFill
                    src={professional.avatar_url}
                    alt=""
                    displayWidth={48}
                    className="object-cover"
                  />
                </div>
              ) : (
                <div
                  className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary/12 text-sm font-bold text-primary"
                  aria-hidden
                >
                  {professional.name.trim().charAt(0).toUpperCase() || '?'}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-on-surface-variant">
                  Profissional
                </p>
                <p className="text-sm font-bold leading-snug text-on-surface">{professional.name}</p>
                {professional.specialty ? (
                  <p className="mt-0.5 text-xs leading-snug text-on-surface-variant">
                    {professional.specialty}
                  </p>
                ) : null}
              </div>
            </div>
          ) : null}

          {location ? (
            <div className="flex gap-3 px-3 py-3 sm:gap-3.5 sm:px-4 sm:py-3.5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <MapPin className="h-5 w-5" aria-hidden />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-on-surface-variant">
                  Unidade
                </p>
                <p className="text-sm font-bold leading-snug text-on-surface">{location.name}</p>
                {addressLine ? (
                  <p className="mt-0.5 text-xs leading-snug text-on-surface-variant">{addressLine}</p>
                ) : null}
                {cityLabel ? (
                  <p className="mt-0.5 text-[11px] font-medium text-outline">{cityLabel}</p>
                ) : null}
              </div>
            </div>
          ) : null}

          {service ? (
            <div className="flex gap-3 px-3 py-3 sm:gap-3.5 sm:px-4 sm:py-3.5">
              {service.image_url ? (
                <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-xl ring-1 ring-outline-variant/30">
                  <PublicMediaImageFill
                    src={service.image_url}
                    alt=""
                    displayWidth={48}
                    className="object-cover"
                  />
                </div>
              ) : (
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <BriefcaseBusiness className="h-5 w-5" aria-hidden />
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-on-surface-variant">
                  Serviço
                </p>
                <p className="text-sm font-bold leading-snug text-on-surface">{service.name}</p>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-on-surface-variant">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3 w-3 shrink-0 opacity-70" aria-hidden />
                    {service.duration_min} min
                  </span>
                  {servicePricePhrase ? (
                    <>
                      <span className="text-outline" aria-hidden>
                        ·
                      </span>
                      <span className="font-semibold text-primary">{servicePricePhrase}</span>
                    </>
                  ) : null}
                </p>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

function pickDefaultBusinessLocation(locations: BusinessLocation[]): BusinessLocation | null {
  if (locations.length === 0) return null
  return locations.find((l) => l.is_main) ?? locations[0]
}

const inputClass =
  'w-full px-4 py-3 rounded-xl border border-outline-variant bg-surface-container-high text-on-surface placeholder-outline focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition text-sm'

function Field({
  label,
  id,
  hint,
  children,
}: {
  label: string
  id: string
  hint?: string
  children: React.ReactNode
}) {
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-semibold text-on-surface-variant mb-1.5">
        {label}
        {hint && <span className="text-slate-400 font-normal ml-1 text-xs">({hint})</span>}
      </label>
      {children}
    </div>
  )
}

function locationsForProfessional(
  locations: BusinessLocation[],
  locationProfessionals: Record<string, string[]>,
  professionalId: string,
): BusinessLocation[] {
  return locationsWithSchedulingAvailability(locations, locationProfessionals).filter((loc) =>
    (locationProfessionals[loc.id] ?? []).includes(professionalId),
  )
}

function filterLocationsByService<T extends BusinessLocation>(
  locations: T[],
  service: BusinessService | null | undefined,
): T[] {
  if (!service) return locations
  const locIds = getServiceLocationIds(service)
  if (locIds.length === 0) return locations
  return locations.filter((loc) => locIds.includes(loc.id))
}

function filterProfessionalsByServiceAndLocation(
  professionals: BusinessProfessional[],
  links: ProfessionalServiceLinkRow[],
  serviceId: string | null | undefined,
  locationId: string | null | undefined,
  campaignServiceIds?: Set<string>,
): BusinessProfessional[] {
  if (!serviceId) return professionals
  if (campaignServiceIds?.has(serviceId)) return professionals
  return professionals.filter((p) =>
    isProfessionalLinkedToServiceAtLocation(p.id, serviceId, locationId ?? null, links),
  )
}

const WEEK_PICKER_MAX_AUTO_SKIP = 13

function weekOffsetForDate(iso: string, todayDate: Date): number {
  const [y, m, day] = iso.split('-').map(Number)
  const sel = new Date(y, m - 1, day)
  sel.setHours(0, 0, 0, 0)
  const todayDow = todayDate.getDay()
  const weekStart = new Date(todayDate)
  weekStart.setHours(0, 0, 0, 0)
  weekStart.setDate(todayDate.getDate() - todayDow)
  const diffDays = Math.round((sel.getTime() - weekStart.getTime()) / 86_400_000)
  return Math.max(0, Math.floor(diffDays / 7))
}

function weekDaysForOffset(todayDate: Date, offset: number): Date[] {
  const todayDow = todayDate.getDay()
  const weekStart = new Date(todayDate)
  weekStart.setHours(0, 0, 0, 0)
  weekStart.setDate(todayDate.getDate() - todayDow + offset * 7)
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(weekStart)
    d.setDate(weekStart.getDate() + i)
    return d
  })
}

function toPickerIso(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function filterSelectableWeekDays(
  weekDays: Date[],
  closedWeekdays: number[],
  closedDateStrSet: Set<string>,
  overrideDateSet: Set<string>,
  overrideOnlyMode: boolean,
  rotation?: ProfessionalRotationContext,
): Date[] {
  return weekDays.filter((d) =>
    isSelectableBookingDay(
      toPickerIso(d),
      closedWeekdays,
      closedDateStrSet,
      overrideDateSet,
      overrideOnlyMode,
      rotation,
    ),
  )
}

// ── Week Picker ───────────────────────────────────────────────────────────────

function WeekPicker({
  selectedDate,
  onSelect,
  slots,
  loadingSlots,
  selectedTime,
  onSelectTime,
  closedWeekdays = [],
  closedDates = [],
  overrideDates = [],
  overrideOnlyMode = false,
  rotation,
  lockedDate,
  showSlots = true,
  onSlotsActiveChange,
}: {
  selectedDate: string
  onSelect: (date: string) => void
  slots: SlotInfo[]
  loadingSlots: boolean
  selectedTime: string | null
  onSelectTime: (time: string | null) => void
  closedWeekdays?: number[]
  closedDates?: { date: string; reason: string | null; professional_id?: string | null }[]
  overrideDates?: string[]
  overrideOnlyMode?: boolean
  rotation?: ProfessionalRotationContext
  /** Data fixa via link de campanha — oculta navegação e impede trocar o dia */
  lockedDate?: string
  showSlots?: boolean
  /** false quando há 2+ dias na semana e o usuário ainda não escolheu um dia visível. */
  onSlotsActiveChange?: (active: boolean) => void
}) {
  const closedDateMap    = new Map(closedDates.map(cd => [cd.date, cd.reason]))
  const overrideDateSet = new Set(overrideDates)
  const todayDate = new Date()
  todayDate.setHours(0, 0, 0, 0)
  const dateLocked = !!lockedDate
  const closedDateStrSet = useMemo(() => new Set(closedDateMap.keys()), [closedDates])
  const rotationKey = rotation
    ? `${rotation.anchorYmd ?? ''}:${rotation.locationId ?? ''}:${rotation.rows.length}`
    : ''

  const [weekOffset, setWeekOffset] = useState(() =>
    weekOffsetForDate(lockedDate ?? selectedDate, todayDate),
  )
  const [noWeeksAvailable, setNoWeeksAvailable] = useState(false)
  const prevSelectedDateForWeekSyncRef = useRef(selectedDate)

  const todayDow = todayDate.getDay()
  const weekStart = new Date(todayDate)
  weekStart.setDate(todayDate.getDate() - todayDow + weekOffset * 7)
  const weekDays = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(weekStart)
    d.setDate(weekStart.getDate() + i)
    return d
  })

  const canGoPrev = useMemo(
    () =>
      previousSelectableBookingDateBefore(
        selectedDate,
        closedWeekdays,
        closedDateStrSet,
        overrideDateSet,
        overrideOnlyMode,
        rotation,
      ) !== null,
    [
      selectedDate,
      closedWeekdays,
      closedDateStrSet,
      overrideDateSet,
      overrideOnlyMode,
      rotationKey,
    ],
  )
  const canGoNext = useMemo(
    () =>
      nextSelectableBookingDateAfter(
        selectedDate,
        closedWeekdays,
        closedDateStrSet,
        overrideDateSet,
        overrideOnlyMode,
        rotation,
      ) !== null,
    [
      selectedDate,
      closedWeekdays,
      closedDateStrSet,
      overrideDateSet,
      overrideOnlyMode,
      rotationKey,
    ],
  )
  const dayAbbrs = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']
  const monthAbbrs = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']

  const selectableDaysInWeek = filterSelectableWeekDays(
    weekDays,
    closedWeekdays,
    closedDateStrSet,
    overrideDateSet,
    overrideOnlyMode,
    rotation,
  )
  const displayDays = dateLocked && lockedDate
    ? [new Date(`${lockedDate}T12:00:00`)]
    : selectableDaysInWeek

  const selectableInWeekKey = useMemo(
    () => selectableDaysInWeek.map((d) => toPickerIso(d)).join(','),
    [selectableDaysInWeek],
  )

  /** Semana vazia (ex.: rotação A/B/C/D) → pula para a próxima com dia útil. */
  useEffect(() => {
    if (dateLocked) return

    const isDayOpen = (iso: string) =>
      isSelectableBookingDay(
        iso,
        closedWeekdays,
        closedDateStrSet,
        overrideDateSet,
        overrideOnlyMode,
        rotation,
      )

    const selectedDateChanged = prevSelectedDateForWeekSyncRef.current !== selectedDate
    prevSelectedDateForWeekSyncRef.current = selectedDate

    if (isDayOpen(selectedDate)) {
      if (selectableDaysInWeek.length === 0) {
        const nextIso = nextSelectableBookingDateAfter(
          selectedDate,
          closedWeekdays,
          closedDateStrSet,
          overrideDateSet,
          overrideOnlyMode,
          rotation,
        )
        if (nextIso) {
          setNoWeeksAvailable(false)
          setWeekOffset(weekOffsetForDate(nextIso, todayDate))
          if (selectedDate !== nextIso) onSelect(nextIso)
        } else {
          setNoWeeksAvailable(true)
        }
        return
      }

      const targetOffset = weekOffsetForDate(selectedDate, todayDate)
      setNoWeeksAvailable(false)
      // Só alinha a semana visível quando a data selecionada muda — não ao navegar com as setas.
      if (selectedDateChanged) {
        setWeekOffset(targetOffset)
      }
      return
    }

    for (let off = 0; off < WEEK_PICKER_MAX_AUTO_SKIP; off++) {
      const selectable = filterSelectableWeekDays(
        weekDaysForOffset(todayDate, off),
        closedWeekdays,
        closedDateStrSet,
        overrideDateSet,
        overrideOnlyMode,
        rotation,
      )
      if (selectable.length > 0) {
        setNoWeeksAvailable(false)
        setWeekOffset(off)
        const firstIso = toPickerIso(selectable[0]!)
        if (selectedDate !== firstIso) onSelect(firstIso)
        return
      }
    }

    setNoWeeksAvailable(true)
  }, [
    dateLocked,
    selectedDate,
    weekOffset,
    selectableInWeekKey,
    closedWeekdays,
    closedDateStrSet,
    overrideDateSet,
    overrideOnlyMode,
    rotationKey,
    onSelect,
  ])

  const selectedDayIdx = displayDays.findIndex((d) => toPickerIso(d) === selectedDate)
  const selectedInView = selectedDayIdx >= 0
  const soleDayKey =
    !dateLocked && selectableDaysInWeek.length === 1 ? toPickerIso(selectableDaysInWeek[0]!) : null
  const soleOverrideKey =
    overrideOnlyMode && overrideDates.length === 1 ? overrideDates[0]! : null

  /** Ao mudar de semana, seleciona o primeiro dia disponível (evita clique extra). */
  useEffect(() => {
    if (dateLocked) return
    if (selectableDaysInWeek.length === 0) return

    const firstIso = toPickerIso(selectableDaysInWeek[0]!)
    const selectedInCurrentWeek = selectableDaysInWeek.some((d) => toPickerIso(d) === selectedDate)
    if (selectedInCurrentWeek) return

    onSelect(firstIso)
  }, [dateLocked, weekOffset, selectableInWeekKey, selectableDaysInWeek, selectedDate, onSelect])

  /** Auto-seleciona quando há um único dia na semana ou um único temporário (sem loop). */
  useEffect(() => {
    const target = soleOverrideKey ?? soleDayKey
    if (!target || selectedDate === target) return
    onSelect(target)
  }, [soleOverrideKey, soleDayKey, selectedDate, onSelect])

  const selectedIsSelectable = isSelectableBookingDay(
    selectedDate,
    closedWeekdays,
    closedDateStrSet,
    overrideDateSet,
    overrideOnlyMode,
    rotation,
  )
  const multipleDaysInWeek = !dateLocked && selectableDaysInWeek.length > 1
  const slotsActive =
    selectedIsSelectable &&
    (dateLocked || selectableDaysInWeek.length === 1 ? true : multipleDaysInWeek ? selectedInView : false)
  const showSlotsPanel = showSlots && slotsActive

  const slotsActiveSyncedRef = useRef(slotsActive)
  useEffect(() => {
    if (slotsActiveSyncedRef.current === slotsActive) return
    slotsActiveSyncedRef.current = slotsActive
    onSlotsActiveChange?.(slotsActive)
  }, [slotsActive, onSlotsActiveChange])

  useEffect(() => {
    if (multipleDaysInWeek && !selectedInView && selectedTime) {
      onSelectTime(null)
    }
  }, [multipleDaysInWeek, selectedInView, selectedTime, onSelectTime])

  const slotsPanelDayIdx = selectedInView ? selectedDayIdx : -1

  const dayGridStyle =
    displayDays.length > 0
      ? { gridTemplateColumns: `repeat(${displayDays.length}, minmax(0, 1fr))` } as const
      : { gridTemplateColumns: '1fr' } as const

  return (
    <div className="select-none">
      {/* Week navigation + day cards */}
      <div className="grid items-center gap-1.5 sm:gap-2" style={{ gridTemplateColumns: dateLocked ? '1fr' : '32px 1fr 32px' }}>
        {/* Prev week arrow */}
        {!dateLocked ? (
          <button
            type="button"
            disabled={!canGoPrev}
            onClick={() => {
              const prevIso = previousSelectableBookingDateBefore(
                selectedDate,
                closedWeekdays,
                closedDateStrSet,
                overrideDateSet,
                overrideOnlyMode,
                rotation,
              )
              if (!prevIso) return
              onSelect(prevIso)
              setWeekOffset(weekOffsetForDate(prevIso, todayDate))
            }}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl text-on-surface-variant transition-colors hover:bg-surface-container-high disabled:cursor-not-allowed disabled:opacity-30 sm:h-9 sm:w-9"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
        ) : null}

        {/* Somente dias em que é possível agendar */}
        <div className="grid min-h-0 gap-1.5 [grid-auto-rows:1fr]" style={dayGridStyle}>
          {displayDays.length === 0 ? (
            noWeeksAvailable ? (
              <div className="flex items-center justify-center rounded-2xl border border-dashed border-outline-variant/40 bg-surface-container-low/50 px-3 py-4 text-center text-xs text-on-surface-variant">
                {dateLocked
                  ? 'A data deste link não está disponível para agendamento.'
                  : 'Nenhum dia disponível nesta semana.'}
              </div>
            ) : (
              <div className="flex items-center justify-center rounded-2xl border border-outline-variant/25 bg-surface-container-low/30 px-3 py-4">
                <Loader2 className="h-4 w-4 animate-spin text-on-surface-variant" aria-hidden />
              </div>
            )
          ) : (
            displayDays.map((d) => {
              const iso = toPickerIso(d)
              const isToday = iso === toPickerIso(todayDate)
              const selected = iso === selectedDate
              return (
                <button
                  key={iso}
                  type="button"
                  disabled={dateLocked}
                  onClick={() => !dateLocked && onSelect(iso)}
                  className={[
                    'relative flex flex-col items-center justify-center rounded-xl border-2 px-1 py-1.5 text-center transition-all sm:rounded-2xl sm:py-2',
                    dateLocked ? 'cursor-default' : 'cursor-pointer',
                    selected
                      ? 'border-primary bg-primary text-on-primary shadow-md'
                      : isToday
                        ? 'border-primary/30 bg-primary/8 text-primary'
                        : 'border-outline-variant/30 bg-surface-container-lowest text-on-surface hover:border-primary/30 hover:bg-primary/5',
                  ].join(' ')}
                >
                  <span
                    className={[
                      'text-[9px] font-bold uppercase leading-none tracking-wide sm:text-[10px]',
                      selected ? 'text-on-primary/75' : isToday ? 'text-primary/75' : 'text-outline',
                    ].join(' ')}
                  >
                    {dayAbbrs[d.getDay()]}
                  </span>
                  <span className="my-0.5 text-lg font-bold leading-none tabular-nums sm:my-0.5 sm:text-xl">
                    {d.getDate()}
                  </span>
                  <span
                    className={[
                      'text-[9px] leading-none sm:text-[10px]',
                      selected ? 'text-on-primary/75' : 'text-outline',
                    ].join(' ')}
                  >
                    {monthAbbrs[d.getMonth()]}
                  </span>
                </button>
              )
            })
          )}
        </div>

        {/* Next week arrow */}
        {!dateLocked ? (
          <button
            type="button"
            disabled={!canGoNext}
            onClick={() => {
              const nextIso = nextSelectableBookingDateAfter(
                selectedDate,
                closedWeekdays,
                closedDateStrSet,
                overrideDateSet,
                overrideOnlyMode,
                rotation,
              )
              if (!nextIso) return
              onSelect(nextIso)
              setWeekOffset(weekOffsetForDate(nextIso, todayDate))
            }}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl text-on-surface-variant transition-colors hover:bg-surface-container-high disabled:cursor-not-allowed disabled:opacity-30 sm:h-9 sm:w-9"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        ) : null}
      </div>

      {multipleDaysInWeek && !selectedInView && selectableDaysInWeek.length > 0 && (
        <p className="mt-4 text-center text-sm text-on-surface-variant">
          Selecione um dos dias acima para ver os horários disponíveis.
        </p>
      )}

      {/* Arrow pointer + slots panel aligned to selected day */}
      {showSlotsPanel && (
        <>
          {/* Triangle indicator row — alinhado à grade de dias acima */}
          <div className="grid" style={{ gridTemplateColumns: dateLocked ? '1fr' : '32px 1fr 32px' }}>
            {!dateLocked ? <div /> : null}
            <div className="grid gap-1.5" style={dayGridStyle}>
              {displayDays.map((_, i) => (
                <div key={i} className="flex justify-center h-3">
                  {i === slotsPanelDayIdx && (
                    <div className="w-3 h-3 bg-surface-container-lowest border-l border-t border-outline-variant rotate-45 translate-y-1.5" />
                  )}
                </div>
              ))}
            </div>
            {!dateLocked ? <div /> : null}
          </div>

          {/* Time slots panel */}
          <div className="rounded-2xl bg-surface-container-lowest border border-outline-variant p-4 shadow-ambient">
            <p className="text-xs font-semibold text-on-surface-variant mb-3 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-primary" />
              {formatDateLabel(selectedDate)} — horários
            </p>
            {loadingSlots ? (
              <div className="flex min-h-[11rem] items-center gap-2 py-2 text-slate-400 text-sm">
                <Loader2 className="w-4 h-4 animate-spin" />
                Buscando horários…
              </div>
            ) : slots.length === 0 ? (
              <p className="min-h-[11rem] text-sm text-slate-400 py-2">
                Nenhum horário disponível. Tente outro dia.
              </p>
            ) : (
              <div className="flex min-h-[11rem] flex-col divide-y divide-outline-variant/20">
                {Object.entries(
                  slots.reduce<Record<string, SlotInfo[]>>((acc, slot) => {
                    const hour = slot.time.split(':')[0]
                    if (!acc[hour]) acc[hour] = []
                    acc[hour].push(slot)
                    return acc
                  }, {}),
                )
                  .sort(([a], [b]) => parseInt(a) - parseInt(b))
                  .map(([hour, slotInfos]) => (
                  <div key={hour} className="flex items-center gap-3 py-3">
                    <span className="text-xs font-bold text-outline w-7 shrink-0">{hour}h</span>
                    <div className="flex flex-1 flex-wrap gap-1.5">
                      {slotInfos.map((slot) => (
                        <button
                          key={slot.time}
                          type="button"
                          onClick={() => onSelectTime(slot.time)}
                          className={[
                            'flex-1 flex flex-col items-center justify-center min-w-[4rem] py-1.5 rounded-lg text-sm font-bold border-2 transition-all text-center',
                            selectedTime === slot.time
                              ? 'bg-primary text-on-primary border-primary shadow-md cursor-pointer'
                              : 'bg-surface-container-low text-on-surface border-outline-variant/20 hover:border-primary/40 hover:bg-primary/5 cursor-pointer',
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
          </div>
        </>
      )}
    </div>
  )
}

// ── Main Component ────────────────────────────────────────────────────────────

type StepKey = 'location' | 'professional' | 'service' | 'datetime' | 'info'

function computeFirstStepKey(
  hasLocationStep: boolean,
  hasProfs: boolean,
  includeServiceStep: boolean,
  lockedLocationId?: string,
  lockedProfessionalId?: string,
  lockedServiceId?: string,
): StepKey {
  if (hasLocationStep && !lockedLocationId) return 'location'
  if (hasProfs && !lockedProfessionalId) return 'professional'
  if (includeServiceStep && !lockedServiceId) return 'service'
  return 'datetime'
}

export function BookingForm({
  businessId,
  businessName,
  businessAvatarUrl,
  whatsappUrl,
  services,
  professionals,
  locations,
  closedWeekdays = EMPTY_WEEKDAYS,
  closedDates = EMPTY_CLOSED_DATES,
  locationSchedules = EMPTY_LOCATION_SCHEDULES,
  professionalServiceLinks: professionalServiceLinksProp,
  professionalServices = EMPTY_PROFESSIONAL_SERVICES,
  professionalClosedWeekdays = {},
  locationProfessionalClosedWeekdays = {},
  locationProfessionals = {},
  professionalOverrideDates = {},
  professionalOverrideDatesByLocation = {},
  professionalOverrideOnlyAtLocation = {},
  professionalRotationContext = EMPTY_PROFESSIONAL_ROTATION,
  prefillProfile,
  initialProfileData,
  isLoggedIn,
  blockMultipleActiveBookings = true,
  activeBookingLocks = [],
  personProfiles = [],
  initialProfessionalId,
  initialLocationId,
  initialServiceId,
  initialPreferredDate,
  lockPreferredDate = false,
  initialAvailableSlots,
  hidePrefillSummary = false,
  showServicePrice = true,
}: BookingFormProps) {
  const hasInitialPrefill = !!(initialProfessionalId || initialLocationId || initialServiceId)
  const prefillActive = hasInitialPrefill
  const preferredDateFromLinkRef = useRef(initialPreferredDate)
  const lockedPreferredDate =
    lockPreferredDate && initialPreferredDate ? initialPreferredDate : undefined

  const lockedProfessionalId = prefillActive ? initialProfessionalId : undefined
  const lockedLocationId = prefillActive ? initialLocationId : undefined
  const lockedServiceId = prefillActive ? initialServiceId : undefined

  const profileComplete = !!(prefillProfile?.name && prefillProfile?.phone)

  // Tracks whether the profile is complete — can become true after the user saves via the embedded form
  const [savedProfile, setSavedProfile] = useState(prefillProfile)
  const localProfileComplete = !!(savedProfile?.name && savedProfile?.phone)
  const hasProfs     = professionals.length > 0
  const hasLocationStep = locations.length > 0

  const professionalServiceLinks = useMemo(
    () => normalizeProfessionalServiceLinks(professionalServiceLinksProp, professionalServices),
    [professionalServiceLinksProp, professionalServices]
  )

  const campaignServiceIds = useMemo(
    () => new Set(services.filter((s) => s.is_campaign_only).map((s) => s.id)),
    [services],
  )

  const lockedService = useMemo(
    () => (lockedServiceId ? services.find((s) => s.id === lockedServiceId) ?? null : null),
    [lockedServiceId, services],
  )

  const locationSplit = useMemo(
    () => splitLocationsForPublicBooking(locations, locationProfessionals),
    [locations, locationProfessionals],
  )

  const scopedLocations = useMemo(() => {
    let list = locationSplit.internal
    if (lockedProfessionalId) {
      list = list.filter((loc) =>
        (locationProfessionals[loc.id] ?? []).includes(lockedProfessionalId),
      )
    }
    list = filterLocationsByService(list, lockedService)
    return list
  }, [locationSplit.internal, locationProfessionals, lockedProfessionalId, lockedService])

  const redirectLocations = useMemo(() => locationSplit.redirect, [locationSplit.redirect])

  const pickableLocationsForStep = useMemo(() => {
    const internalIds = new Set(scopedLocations.map((l) => l.id))
    const redirectIds = new Set(redirectLocations.map((l) => l.id))
    return locations.filter((l) => internalIds.has(l.id) || redirectIds.has(l.id))
  }, [locations, scopedLocations, redirectLocations])

  const hasPickableLocation = pickableLocationsForStep.length > 0

  const [selectedProfessional, setSelectedProfessional] = useState<BusinessProfessional | null>(
    () =>
      initialProfessionalId
        ? professionals.find((p) => p.id === initialProfessionalId) ?? null
        : null,
  )
  const [selectedService, setSelectedService] = useState<BusinessService | null>(() =>
    initialServiceId ? services.find((s) => s.id === initialServiceId) ?? null : null,
  )
  const [selectedLocationId, setSelectedLocationId] = useState<string | null>(() => {
    if (initialLocationId) return initialLocationId
    if (locations.length === 0) return null
    const split = splitLocationsForPublicBooking(locations, locationProfessionals)
    const pool = initialProfessionalId
      ? split.internal.filter((loc) =>
          (locationProfessionals[loc.id] ?? []).includes(initialProfessionalId),
        )
      : split.internal
    const def = pickDefaultBusinessLocation(pool)
    return def?.id ?? null
  })

  const selectedLocation = useMemo((): BusinessLocation | null => {
    if (scopedLocations.length === 0) return null
    if (selectedLocationId) {
      const found = scopedLocations.find((l) => l.id === selectedLocationId)
      if (found) return found
    }
    return pickDefaultBusinessLocation(scopedLocations)
  }, [scopedLocations, selectedLocationId])

  const baseServices = useMemo(() => {
    const linked = computeBaseServicesForBookingWithLinks(
      services,
      professionalServiceLinks,
      selectedLocation?.id ?? lockedLocationId ?? null,
    )
    if (
      lockedServiceId &&
      lockedService &&
      !linked.some((s) => s.id === lockedServiceId)
    ) {
      return [lockedService, ...linked]
    }
    return linked
  }, [services, professionalServiceLinks, selectedLocation?.id, lockedLocationId, lockedServiceId, lockedService])

  const includeServiceStepRaw = useMemo(() => {
    if (lockedServiceId && lockedService) return false
    if (baseServices.length === 0) return false
    if (!hasProfs) return true
    if (!selectedProfessional && !lockedProfessionalId) return true
    const prof = selectedProfessional ?? professionals.find((p) => p.id === lockedProfessionalId) ?? null
    if (!prof) return true
    return (
      computeEffectiveServicesAtLocation(
        prof,
        selectedLocation?.id ?? lockedLocationId ?? null,
        baseServices,
        professionalServiceLinks,
      ).length > 0
    )
  }, [
    baseServices,
    hasProfs,
    selectedProfessional,
    lockedProfessionalId,
    professionals,
    selectedLocation?.id,
    lockedLocationId,
    professionalServiceLinks,
    lockedServiceId,
    lockedService,
  ])

  const showLocationStep = hasLocationStep && !lockedLocationId
  const showProfessionalStep = hasProfs && !lockedProfessionalId
  const showServiceStep = includeServiceStepRaw && !lockedServiceId

  const [currentStep, setCurrentStep] = useState<StepKey>(() =>
    computeFirstStepKey(
      hasLocationStep,
      hasProfs,
      includeServiceStepRaw,
      lockedLocationId,
      lockedProfessionalId,
      lockedServiceId,
    ),
  )

  const [patientName, setPatientName]   = useState('')
  const [patientPhone, setPatientPhone] = useState('')
  const [patientCity, setPatientCity]   = useState(initialProfileData?.address_cidade ?? '')
  const [notes, setNotes]               = useState('')
  const [convenio, setConvenio]          = useState('')

  // Which profile to book for: 'self' = main account, or a person profile id
  const [selectedPersonId, setSelectedPersonId] = useState<'self' | string>('self')
  /** Pessoas adicionadas nesta sessão (até o servidor repassar a lista em `personProfiles`). */
  const [extraPersonProfiles, setExtraPersonProfiles] = useState<UserPersonProfile[]>([])

  const mergedPersonProfiles = useMemo(() => {
    const serverIds = new Set(personProfiles.map(p => p.id))
    const extras = extraPersonProfiles.filter(p => !serverIds.has(p.id))
    return [...personProfiles, ...extras]
  }, [personProfiles, extraPersonProfiles])

  useEffect(() => {
    setExtraPersonProfiles(prev => prev.filter(p => !personProfiles.some(pp => pp.id === p.id)))
  }, [personProfiles])

  const selectedPerson = selectedPersonId !== 'self'
    ? mergedPersonProfiles.find(p => p.id === selectedPersonId) ?? null
    : null
  const effectivePatientName  = selectedPerson ? selectedPerson.full_name : patientName
  const effectivePatientPhone = selectedPerson
    ? (selectedPerson.phone ?? patientPhone).replace(/\D/g, '')
    : patientPhone.replace(/\D/g, '')
  const effectivePatientCity = selectedPerson
    ? (selectedPerson.address_cidade?.trim() || patientCity)
    : patientCity

  useEffect(() => {
    if (selectedPersonId === 'self') {
      setPatientCity(initialProfileData?.address_cidade ?? '')
      return
    }
    const person = mergedPersonProfiles.find(p => p.id === selectedPersonId)
    if (person?.address_cidade?.trim()) {
      setPatientCity(person.address_cidade)
    }
  }, [selectedPersonId, mergedPersonProfiles, initialProfileData?.address_cidade])

  useEffect(() => {
    if (profileComplete) {
      setPatientName(prefillProfile!.name)
      setPatientPhone(formatBrazilPhoneInput(prefillProfile!.phone))
    }
  }, [])

  const effectiveSchedule = useMemo(
    () =>
      selectedLocation
        ? (locationSchedules[selectedLocation.id] ?? { closedWeekdays, closedDates })
        : { closedWeekdays, closedDates },
    [selectedLocation?.id, locationSchedules, closedWeekdays, closedDates],
  )

  const [selectedDate, setSelectedDate] = useState(() => {
    const locId = initialLocationId
    const sched = locId ? locationSchedules[locId] : undefined
    const closedWeekdaysForInit = sched?.closedWeekdays ?? closedWeekdays
    const closedDatesForInit = new Set(
      (sched?.closedDates ?? closedDates).map((cd) => cd.date),
    )
    return pickBookingDate(initialPreferredDate, closedWeekdaysForInit, closedDatesForInit)
  })
  const [selectedTime, setSelectedTime] = useState<string | null>(null)
  const [addingInlinePerson, setAddingInlinePerson] = useState(false)
  const [professionalProfileModalProf, setProfessionalProfileModalProf] =
    useState<BusinessProfessional | null>(null)

  const [slots, setSlots] = useState<SlotInfo[]>(() =>
    (initialAvailableSlots ?? []).map((time) => ({ time, status: 'available' as const })),
  )
  const [slotsActiveInView, setSlotsActiveInView] = useState(true)
  const [loadingSlots, startSlotTransition] = useTransition()
  const prefetchSlotsAppliedRef = useRef(
    Boolean(initialAvailableSlots && initialAvailableSlots.length > 0),
  )

  const [state, formAction, isPending] = useActionState<BookingRequestState, FormData>(
    submitBookingRequest,
    undefined
  )

  // Auto-submit booking form after profile is saved via EmbeddedProfileForm
  const bookingFormRef     = useRef<HTMLFormElement>(null)
  const pendingAutoSubmit  = useRef(false)

  useEffect(() => {
    if (pendingAutoSubmit.current && localProfileComplete) {
      pendingAutoSubmit.current = false
      bookingFormRef.current?.requestSubmit()
    }
  }, [localProfileComplete])

  const bookingService = lockedService ?? selectedService
  const duration = bookingService?.duration_min ?? 30

  const effectiveProfessional = useMemo(
    () =>
      selectedProfessional ??
      (lockedProfessionalId
        ? professionals.find((p) => p.id === lockedProfessionalId) ?? null
        : null),
    [selectedProfessional, lockedProfessionalId, professionals],
  )

  const effectiveLocationId = selectedLocation?.id ?? lockedLocationId ?? null

  const effectiveServices = useMemo(() => {
    const atLocation = computeEffectiveServicesAtLocation(
      effectiveProfessional,
      effectiveLocationId,
      baseServices,
      professionalServiceLinks,
    )
    if (
      lockedServiceId &&
      lockedService &&
      !atLocation.some((s) => s.id === lockedServiceId)
    ) {
      return [lockedService, ...atLocation]
    }
    return atLocation
  }, [
    effectiveProfessional,
    effectiveLocationId,
    baseServices,
    professionalServiceLinks,
    lockedServiceId,
    lockedService,
  ])

  const steps: { key: StepKey; label: string }[] = useMemo(() => {
    const out: { key: StepKey; label: string }[] = []
    if (showLocationStep) out.push({ key: 'location', label: 'Unidade' })
    if (showProfessionalStep) out.push({ key: 'professional', label: 'Profissional' })
    if (showServiceStep) out.push({ key: 'service', label: 'Serviço' })
    out.push({ key: 'datetime', label: 'Horário' })
    out.push({ key: 'info', label: 'Seus dados' })
    return out
  }, [showLocationStep, showProfessionalStep, showServiceStep])

  const pickableProfessionals = useMemo(() => {
    let list = professionals
    if (effectiveLocationId && Object.keys(locationProfessionals).length > 0) {
      const ids = locationProfessionals[effectiveLocationId] ?? []
      list = list.filter((p) => ids.includes(p.id))
    }
    // Igual ao agendamento normal: na etapa Profissional ainda não filtra por serviço
    // (serviço vem depois ou está só pré-selecionado no link).
    const serviceFilterId =
      currentStep === 'professional' && !lockedProfessionalId
        ? null
        : lockedServiceId ?? selectedService?.id
    list = filterProfessionalsByServiceAndLocation(
      list,
      professionalServiceLinks,
      serviceFilterId,
      effectiveLocationId,
      campaignServiceIds,
    )
    return list
  }, [
    professionals,
    effectiveLocationId,
    locationProfessionals,
    lockedServiceId,
    lockedProfessionalId,
    selectedService?.id,
    professionalServiceLinks,
    campaignServiceIds,
    currentStep,
  ])

  const autoSkipRef = useRef<string | null>(null)
  const prefillRedirectDoneRef = useRef(false)

  useEffect(() => {
    if (!initialLocationId || prefillRedirectDoneRef.current) return
    const loc = locations.find((l) => l.id === initialLocationId)
    const url = loc ? resolvePublicBookingRedirectUrl(loc) : null
    if (!url) return
    prefillRedirectDoneRef.current = true
    window.location.assign(url)
  }, [initialLocationId, locations])

  useEffect(() => {
    // Auto-skip só em links de campanha (query params). Link genérico sempre percorre as etapas.
    if (!prefillActive) return

    const signature = [
      currentStep,
      pickableLocationsForStep.map((l) => l.id).join(','),
      pickableProfessionals.map((p) => p.id).join(','),
      effectiveServices.map((s) => s.id).join(','),
    ].join('|')
    if (autoSkipRef.current === signature) return

    if (
      currentStep === 'location' &&
      shouldAutoSkipLocationStep(locations, locationProfessionals) &&
      scopedLocations.length === 1
    ) {
      autoSkipRef.current = signature
      setSelectedLocationId(scopedLocations[0]!.id)
      const idx = steps.findIndex((s) => s.key === 'location')
      setCurrentStep(steps[idx + 1]?.key ?? 'datetime')
      return
    }

    if (currentStep === 'professional' && pickableProfessionals.length === 1) {
      autoSkipRef.current = signature
      const p = pickableProfessionals[0]!
      setSelectedProfessional(p)
      if (!lockedServiceId) {
        setSelectedService(null)
      } else if (lockedService) {
        setSelectedService(lockedService)
      }
      const eff = computeEffectiveServicesAtLocation(
        p,
        effectiveLocationId,
        baseServices,
        professionalServiceLinks,
      )
      if (hasProfs && eff.length === 0) {
        setCurrentStep('datetime')
      } else {
        const idx = steps.findIndex((s) => s.key === 'professional')
        setCurrentStep(steps[idx + 1]?.key ?? 'datetime')
      }
      return
    }

    if (currentStep === 'service' && effectiveServices.length === 1) {
      autoSkipRef.current = signature
      setSelectedService(lockedService ?? effectiveServices[0]!)
      const idx = steps.findIndex((s) => s.key === 'service')
      setCurrentStep(steps[idx + 1]?.key ?? 'datetime')
    }
  }, [
    currentStep,
    locations,
    pickableLocationsForStep,
    scopedLocations,
    pickableProfessionals,
    effectiveServices,
    steps,
    effectiveLocationId,
    baseServices,
    professionalServiceLinks,
    hasProfs,
    prefillActive,
    lockedServiceId,
    lockedService,
  ])

  const effectiveOverrideDates = useMemo(() => {
    const pid = selectedProfessional?.id
    const locId = selectedLocation?.id
    if (!pid) return []
    if (locId && professionalOverrideDatesByLocation[locId]?.[pid]) {
      return professionalOverrideDatesByLocation[locId][pid]!
    }
    return professionalOverrideDates[pid] ?? []
  }, [
    selectedProfessional?.id,
    selectedLocation?.id,
    professionalOverrideDates,
    professionalOverrideDatesByLocation,
  ])

  const effectiveOverrideDateSet = useMemo(
    () => new Set(effectiveOverrideDates),
    [effectiveOverrideDates],
  )

  const soleBookingDate = effectiveOverrideDates.length === 1 ? effectiveOverrideDates[0]! : null

  const isOverrideOnlyAtLocation = useMemo(() => {
    const pid = selectedProfessional?.id
    const locId = selectedLocation?.id
    if (!pid || !locId) return false
    return (professionalOverrideOnlyAtLocation[locId] ?? []).includes(pid)
  }, [selectedProfessional?.id, selectedLocation?.id, professionalOverrideOnlyAtLocation])

  const effectiveClosedWeekdays = useMemo(
    () =>
      resolveProfessionalClosedWeekdays({
        professionalId: selectedProfessional?.id,
        businessClosedWeekdays: effectiveSchedule.closedWeekdays,
        professionalClosedWeekdays,
        locationProfessionalClosedWeekdays,
        locationId: selectedLocation?.id,
      }),
    [
      selectedProfessional?.id,
      selectedLocation?.id,
      effectiveSchedule.closedWeekdays,
      locationProfessionalClosedWeekdays,
      professionalClosedWeekdays,
    ],
  )

  const effectiveRotation = useMemo(
    () =>
      selectedProfessional
        ? toRotationContext(
            professionalRotationContext[selectedProfessional.id],
            selectedLocation?.id ?? null,
          )
        : undefined,
    [selectedProfessional?.id, selectedLocation?.id, professionalRotationContext],
  )

  const effectiveRotationKey = useMemo(
    () =>
      effectiveRotation
        ? `${effectiveRotation.anchorYmd ?? ''}:${effectiveRotation.locationId ?? ''}:${effectiveRotation.rows.length}`
        : '',
    [effectiveRotation],
  )

  const effectiveClosedDates = useMemo(() => {
    const raw = effectiveSchedule.closedDates
    const pid = selectedProfessional?.id
    if (!pid) return raw.filter((cd) => cd.professional_id == null)
    return raw.filter(
      (cd) => cd.professional_id == null || cd.professional_id === pid,
    )
  }, [effectiveSchedule.closedDates, selectedProfessional?.id])

  const effectiveClosedDatesKey = useMemo(
    () =>
      effectiveClosedDates
        .map((cd) => `${cd.date}:${cd.professional_id ?? ''}`)
        .sort()
        .join('|'),
    [effectiveClosedDates],
  )

  const effectiveClosedWeekdaysKey = effectiveClosedWeekdays.join(',')

  const effectiveOverrideDateSetKey = useMemo(
    () => [...effectiveOverrideDateSet].sort().join(','),
    [effectiveOverrideDateSet],
  )

  const slotsFetchKey = useMemo(
    () =>
      [
        businessId,
        selectedDate,
        String(duration),
        currentStep,
        selectedProfessional?.id ?? '',
        selectedLocation?.id ?? '',
        slotsActiveInView ? '1' : '0',
        effectiveClosedDatesKey,
      ].join('\0'),
    [
      businessId,
      selectedDate,
      duration,
      currentStep,
      selectedProfessional?.id,
      selectedLocation?.id,
      slotsActiveInView,
      effectiveClosedDatesKey,
    ],
  )

  const lastSlotsFetchKeyRef = useRef<string | null>(null)

  useEffect(() => {
    if (lockedPreferredDate) return
    const closedSet = new Set(effectiveClosedDates.map((cd) => cd.date))
    const preferred = preferredDateFromLinkRef.current
    const nextDate = pickBookingDate(
      preferred,
      effectiveClosedWeekdays,
      closedSet,
      effectiveOverrideDateSet,
      isOverrideOnlyAtLocation,
      effectiveRotation,
    )
    if (preferred && nextDate === preferred) {
      preferredDateFromLinkRef.current = undefined
    }
    setSelectedDate(nextDate)
    setSelectedTime(null)
  }, [selectedLocation?.id, lockedPreferredDate])

  /** Mantém a data alinhada quando profissional/unidade/regras mudam (não a cada clique no calendário). */
  useEffect(() => {
    if (lockedPreferredDate) {
      if (selectedDate !== lockedPreferredDate) {
        setSelectedDate(lockedPreferredDate)
        setSelectedTime(null)
      }
      return
    }

    const closedSet = new Set(effectiveClosedDates.map((cd) => cd.date))
    let next = selectedDate

    if (currentStep === 'datetime' && isOverrideOnlyAtLocation && soleBookingDate) {
      next = soleBookingDate
    } else if (
      !isSelectableBookingDay(
        selectedDate,
        effectiveClosedWeekdays,
        closedSet,
        effectiveOverrideDateSet,
        isOverrideOnlyAtLocation,
        effectiveRotation,
      )
    ) {
      next = firstOpenBookingDate(
        effectiveClosedWeekdays,
        closedSet,
        effectiveOverrideDateSet,
        isOverrideOnlyAtLocation,
        effectiveRotation,
      )
    }

    if (next !== selectedDate) {
      setSelectedDate(next)
      setSelectedTime(null)
    }
  }, [
    currentStep,
    selectedProfessional?.id,
    selectedLocation?.id,
    effectiveClosedWeekdaysKey,
    effectiveClosedDatesKey,
    effectiveOverrideDateSetKey,
    isOverrideOnlyAtLocation,
    soleBookingDate,
    lockedPreferredDate,
    effectiveRotationKey,
  ])

  // Reload slots whenever date, service, or professional changes (while on datetime step)
  useEffect(() => {
    if (currentStep !== 'datetime') {
      lastSlotsFetchKeyRef.current = null
      return
    }
    if (!slotsActiveInView) {
      lastSlotsFetchKeyRef.current = null
      setSlots((prev) => (prev.length === 0 ? prev : []))
      setSelectedTime((prev) => (prev === null ? prev : null))
      return
    }
    // Don't fetch slots for holidays — show the closed notice instead
    if (effectiveClosedDates.some((cd) => cd.date === selectedDate)) {
      lastSlotsFetchKeyRef.current = null
      setSlots((prev) => (prev.length === 0 ? prev : []))
      setSelectedTime((prev) => (prev === null ? prev : null))
      return
    }
    if (lastSlotsFetchKeyRef.current === slotsFetchKey) return

    if (
      prefetchSlotsAppliedRef.current &&
      initialAvailableSlots &&
      initialAvailableSlots.length > 0
    ) {
      prefetchSlotsAppliedRef.current = false
      lastSlotsFetchKeyRef.current = slotsFetchKey
      return
    }

    let cancelled = false
    startSlotTransition(async () => {
      const times = await getAvailableSlots(
        businessId,
        selectedDate,
        duration,
        selectedProfessional?.id,
        selectedLocation?.id,
      )
      if (cancelled) return
      lastSlotsFetchKeyRef.current = slotsFetchKey
      setSlots(times.map((time) => ({ time, status: 'available' as const })))
      setSelectedTime(null)
    })

    return () => {
      cancelled = true
    }
  }, [slotsFetchKey])

  // Helper: go to next step
  const goNext = () => {
    const idx = steps.findIndex(s => s.key === currentStep)
    if (idx >= 0 && idx < steps.length - 1) setCurrentStep(steps[idx + 1].key)
  }

  // Helper: go to specific step (only if it's already completed)
  const goTo = (key: StepKey) => {
    const targetIdx  = steps.findIndex(s => s.key === key)
    const currentIdx = steps.findIndex(s => s.key === currentStep)
    if (targetIdx >= 0 && targetIdx < currentIdx) setCurrentStep(key)
  }

  // Helper: go to previous step
  const goBack = () => {
    const idx = steps.findIndex(s => s.key === currentStep)
    if (idx > 0) {
      setCurrentStep(steps[idx - 1].key)
    }
  }

  // ── Duplicate booking block (per person + professional) ────────────────────
  const selectedProfessionalId = selectedProfessional?.id ?? lockedProfessionalId ?? null
  const isPersonBlocked = (personKey: 'self' | string) =>
    blockMultipleActiveBookings &&
    activeBookingLocks.some(
      l => l.personKey === personKey && l.professionalId === selectedProfessionalId,
    )
  const isCurrentPersonBlocked = isPersonBlocked(selectedPersonId)

  // isCurrentPersonBlocked is used inline inside the form render (not as an early return)
  // so the user can switch to another profile that isn't blocked.

  // ── Success screen ──────────────────────────────────────────────────────
  if (state && 'success' in state) {
    const autoAccepted = state.autoAccepted
    return (
      <div className="bg-surface-container-lowest rounded-3xl border border-outline-variant shadow-ambient p-10 text-center">
        <div className={`w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-6 ${autoAccepted ? 'bg-green-50' : 'bg-primary/10'}`}>
          <CheckCircle2 className={`w-10 h-10 ${autoAccepted ? 'text-green-500' : 'text-primary'}`} />
        </div>
        <h2 className="text-2xl font-bold text-on-surface mb-3">
          {autoAccepted ? `Agendamento confirmado, ${state.name}!` : `Solicitação enviada, ${state.name}!`}
        </h2>
        <p className="text-on-surface-variant mb-8 leading-relaxed max-w-sm mx-auto">
          {autoAccepted ? (
            <>
              Seu horário com <strong>{businessName}</strong> foi <strong className="text-green-600">confirmado automaticamente</strong>.
              {' '}Nos vemos na data escolhida!
            </>
          ) : (
            <>
              A clínica <strong>{businessName}</strong> recebeu sua solicitação e entrará em contato
              em breve para confirmar o agendamento.
            </>
          )}
        </p>
        {whatsappUrl && (
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2.5 bg-green-500 hover:bg-green-600 text-white font-bold px-6 py-3 rounded-2xl transition-colors"
          >
            <MessageCircle className="w-5 h-5" />
            {autoAccepted ? 'Falar pelo WhatsApp' : 'Também falar pelo WhatsApp'}
          </a>
        )}
      </div>
    )
  }

  const currentIdx = steps.findIndex(s => s.key === currentStep)

  const prefillLocation =
    selectedLocation ??
    (lockedLocationId ? locations.find((l) => l.id === lockedLocationId) ?? null : null)
  const effectiveService = bookingService
  const submitService = bookingService

  return (
    <div className="touch-manipulation bg-surface-container-lowest rounded-3xl border border-outline-variant shadow-ambient">
      {/* Header + step bar — sem overflow-hidden no card: evita cortar rótulos no mobile */}
      <div className="rounded-t-3xl border-b border-outline-variant bg-surface-container-low px-3 pt-4 pb-4 sm:px-6 md:px-8 sm:pt-8 sm:pb-6">
        <div className="mb-3 flex items-center justify-between gap-2 sm:mb-6">
          <h2 className="min-w-0 pr-1 text-base font-bold leading-tight text-on-surface sm:text-xl">
            Agendar um horário
          </h2>
          {currentIdx > 0 && (
            <button
              type="button"
              onClick={goBack}
              aria-label="Voltar para a etapa anterior"
              className="flex min-h-10 min-w-10 shrink-0 cursor-pointer items-center justify-center gap-1 rounded-xl border border-outline-variant/60 bg-surface-container-high px-2 py-2 text-on-surface-variant transition-colors hover:bg-surface-container-highest hover:text-primary sm:min-h-11 sm:min-w-0 sm:justify-start sm:gap-1.5 sm:px-3 sm:text-sm sm:font-semibold"
            >
              <ChevronLeft className="h-4 w-4 shrink-0" />
              <span className="hidden sm:inline">Voltar</span>
            </button>
          )}
        </div>

        {prefillActive && hasInitialPrefill && !hidePrefillSummary ? (
          <CampaignPrefillSummary
            professional={effectiveProfessional}
            location={prefillLocation}
            service={effectiveService}
            businessAvatarUrl={businessAvatarUrl}
            businessName={businessName}
            showServicePrice={showServicePrice}
          />
        ) : null}

        <p className="sr-only" aria-live="polite">
          Etapa {currentIdx + 1} de {steps.length}: {steps[currentIdx]?.label ?? ''}
        </p>

        {/* Mobile: cabe na largura — resumo + só círculos (rótulos no texto acima) */}
        <div className="sm:hidden">
          <p className="mb-3 text-center text-[11px] leading-snug text-on-surface-variant">
            <span className="tabular-nums">
              Etapa {currentIdx + 1} de {steps.length}
            </span>
            <span className="font-semibold text-on-surface"> · {steps[currentIdx]?.label}</span>
          </p>
          <div className="flex w-full min-w-0 items-center">
            {steps.map((s, i) => {
              const active = s.key === currentStep
              const stepDone = i < currentIdx
              return (
                <Fragment key={s.key}>
                  <button
                    type="button"
                    disabled={!stepDone}
                    aria-label={
                      stepDone
                        ? `Ir para etapa ${i + 1}: ${s.label}`
                        : `Etapa ${i + 1}: ${s.label} (indisponível)`
                    }
                    aria-current={active ? 'step' : undefined}
                    onClick={() => {
                      if (stepDone) goTo(s.key as StepKey)
                    }}
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-bold transition-all disabled:cursor-default disabled:opacity-100 ${
                      stepDone ? 'cursor-pointer' : ''
                    } ${
                      [
                        stepDone && !active ? 'bg-primary text-on-primary' : '',
                        active ? 'bg-primary text-on-primary ring-2 ring-primary/30' : '',
                        !active && !stepDone ? 'bg-surface-container-high text-outline' : '',
                      ]
                        .filter(Boolean)
                        .join(' ')
                    }`}
                  >
                    {stepDone && !active ? (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    ) : (
                      <span>{i + 1}</span>
                    )}
                  </button>
                  {i < steps.length - 1 && (
                    <div
                      aria-hidden
                      className={[
                        'mx-1.5 h-0.5 min-w-[6px] flex-1 rounded-full',
                        i < currentIdx ? 'bg-primary' : 'bg-outline-variant/45',
                      ].join(' ')}
                    />
                  )}
                </Fragment>
              )
            })}
          </div>
        </div>

        {/* Tablet/desktop: rótulos sob cada etapa + linhas proporcionais */}
        <div className="hidden min-w-0 items-start sm:flex">
          {steps.map((s, i) => {
            const active = s.key === currentStep
            const done = i < currentIdx
            return (
              <div key={s.key} className="flex min-w-0 flex-1 basis-0 items-start">
                <button
                  type="button"
                  onClick={() => {
                    if (done) goTo(s.key as StepKey)
                  }}
                  className={`flex w-full flex-col items-center gap-1.5 px-0.5 ${
                    done ? 'cursor-pointer' : 'cursor-default'
                  }`}
                >
                  <div
                    className={[
                      'flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold transition-all md:h-9 md:w-9',
                      done && !active ? 'bg-primary text-on-primary' : '',
                      active ? 'bg-primary text-on-primary ring-4 ring-primary/20' : '',
                      !done && !active ? 'bg-surface-container-high text-outline' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                  >
                    {done && !active ? <CheckCircle2 className="h-4 w-4" /> : <span>{i + 1}</span>}
                  </div>
                  <span
                    className={[
                      'w-full text-center text-[11px] font-semibold leading-tight text-on-surface md:text-xs',
                      active ? 'text-primary' : done ? 'text-on-surface-variant' : 'text-outline',
                    ].join(' ')}
                  >
                    {s.label}
                  </span>
                </button>
                {i < steps.length - 1 && (
                  <div
                    aria-hidden
                    className={[
                      'mx-2 mt-[1.125rem] h-0.5 min-w-[8px] flex-1 rounded md:mx-3',
                      done && !active ? 'bg-primary' : 'bg-outline-variant/40',
                    ].join(' ')}
                  />
                )}
              </div>
            )
          })}
        </div>
      </div>

      <div className="rounded-b-3xl px-3 py-5 sm:px-6 md:px-8 sm:py-7">

        {/* ── Location selection ───────────────────────────────────────── */}
        {currentStep === 'location' && hasLocationStep && (
          <div>
            <p className="mb-4 text-sm leading-snug text-on-surface-variant sm:mb-6">
              {lockedProfessionalId ? (
                <>
                  Em qual unidade você deseja ser atendido por{' '}
                  <strong className="font-semibold text-on-surface">
                    {professionals.find((p) => p.id === lockedProfessionalId)?.name ?? 'este profissional'}
                  </strong>
                  ?
                </>
              ) : (
                'Em qual unidade você deseja ser atendido?'
              )}
            </p>
            {!hasPickableLocation ? (
              <div className="text-center py-8">
                <div className="w-14 h-14 rounded-2xl bg-amber-50 flex items-center justify-center mx-auto mb-4">
                  <AlertCircle className="w-7 h-7 text-amber-400" />
                </div>
                <h3 className="text-base font-semibold text-on-surface mb-2">
                  Nenhuma unidade com disponibilidade
                </h3>
                <p className="text-sm text-on-surface-variant max-w-xs mx-auto leading-relaxed">
                  Não há profissionais com horários configurados em nenhuma unidade no momento. Entre em contato com o estabelecimento.
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {pickableLocationsForStep.map((location) => {
                  const redirectUrl = resolvePublicBookingRedirectUrl(location)
                  const cityLabel = getLocationCityLabel(location)
                  const parts = getLocationAddressParts(location)
                  const addressLine =
                    cityLabel && parts.includes(cityLabel)
                      ? parts.filter((p) => p !== cityLabel).join(', ')
                      : parts.join(', ')

                  if (redirectUrl) {
                    return (
                      <button
                        key={location.id}
                        type="button"
                        onClick={() => {
                          window.location.assign(redirectUrl)
                        }}
                        className="flex cursor-pointer items-center gap-3 rounded-2xl border-2 border-secondary/30 bg-secondary-container/20 p-3 text-left transition-all group hover:border-secondary/50 hover:bg-secondary-container/35 sm:gap-4 sm:p-4"
                      >
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-secondary/15 text-secondary group-hover:bg-secondary/25 transition-colors">
                          <ExternalLink className="h-5 w-5" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="font-bold leading-snug text-on-surface">{location.name}</p>
                          {addressLine ? (
                            <p className="mt-1 text-xs leading-snug text-on-surface-variant">
                              {addressLine}
                            </p>
                          ) : null}
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          {cityLabel ? (
                            <span className="max-w-[9rem] text-right text-[11px] font-semibold leading-snug text-on-surface-variant tabular-nums sm:max-w-[11rem] sm:text-xs">
                              {cityLabel}
                            </span>
                          ) : null}
                          <ChevronRight className="h-5 w-5 shrink-0 text-outline-variant group-hover:text-secondary transition-colors" />
                        </div>
                      </button>
                    )
                  }

                  return (
                    <button
                      key={location.id}
                      type="button"
                      onClick={() => {
                        setSelectedLocationId(location.id)
                        setSelectedService(null)
                        goNext()
                      }}
                      className="flex cursor-pointer items-center gap-3 rounded-2xl border-2 border-outline-variant bg-surface-container-low p-3 text-left transition-all group hover:border-primary/40 hover:bg-primary/5 sm:gap-4 sm:p-4"
                    >
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary group-hover:bg-primary/20 transition-colors">
                        <MapPin className="h-5 w-5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-bold leading-snug text-on-surface">{location.name}</p>
                        {addressLine ? (
                          <p className="mt-1 text-xs leading-snug text-on-surface-variant">{addressLine}</p>
                        ) : null}
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        {cityLabel ? (
                          <span className="max-w-[9rem] text-right text-[11px] font-semibold leading-snug text-on-surface-variant tabular-nums sm:max-w-[11rem] sm:text-xs">
                            {cityLabel}
                          </span>
                        ) : null}
                        <ChevronRight className="h-5 w-5 shrink-0 text-outline-variant group-hover:text-primary transition-colors" />
                      </div>
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        )}

        {/* ── Professional selection ────────────────────────────────────── */}
        {currentStep === 'professional' && (
          <div>
            {pickableProfessionals.length === 0 ? (
              <div className="text-center py-8">
                <div className="w-14 h-14 rounded-2xl bg-amber-50 flex items-center justify-center mx-auto mb-4">
                  <AlertCircle className="w-7 h-7 text-amber-400" />
                </div>
                <h3 className="text-base font-semibold text-on-surface mb-2">
                  Sem disponibilidade nesta unidade
                </h3>
                <p className="text-sm text-on-surface-variant max-w-xs mx-auto mb-6">
                  Nenhum profissional possui horários configurados para esta unidade no momento.
                </p>
                {hasLocationStep && (
                  <button
                    type="button"
                    onClick={() => setCurrentStep('location')}
                    className="inline-flex items-center gap-2 text-sm font-semibold text-primary hover:text-primary-container transition-colors cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    Escolher outra unidade
                  </button>
                )}
              </div>
            ) : (
              <>
                <p className="mb-4 text-sm leading-snug text-on-surface-variant sm:mb-6">
                  Com qual profissional você deseja ser atendido?
                </p>
                <div className="flex flex-col gap-2">
                  {pickableProfessionals.map((p) => (
                    <div
                      key={p.id}
                      className="flex min-h-[4rem] items-stretch overflow-hidden rounded-2xl border-2 border-outline-variant bg-surface-container-low transition-all hover:border-primary/30 sm:min-h-[4.5rem]"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedProfessional(p)
                          setSelectedService(null)
                          const locId = selectedLocation?.id ?? null
                          const base = computeBaseServicesForBookingWithLinks(
                            services,
                            professionalServiceLinks,
                            locId
                          )
                          const eff = computeEffectiveServicesAtLocation(
                            p,
                            locId,
                            base,
                            professionalServiceLinks
                          )
                          if (hasProfs && eff.length === 0) {
                            setCurrentStep('datetime')
                          } else {
                            goNext()
                          }
                        }}
                        className="group flex min-w-0 flex-1 cursor-pointer items-center gap-3 p-3 text-left transition-colors hover:bg-primary/5 sm:gap-4 sm:p-4"
                      >
                        <div className="flex h-10 w-10 shrink-0 select-none items-center justify-center overflow-hidden rounded-xl bg-primary/10 text-xs font-bold text-primary transition-colors group-hover:bg-primary/20 sm:h-11 sm:w-11 sm:text-sm">
                          {p.avatar_url ? (
                            <PublicMediaImage
                              src={p.avatar_url}
                              alt={p.name}
                              width={44}
                              height={44}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            p.name
                              .split(' ')
                              .map((w: string) => w[0])
                              .slice(0, 2)
                              .join('')
                              .toUpperCase()
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="line-clamp-2 text-sm font-bold leading-snug text-on-surface sm:text-base">
                            {p.name}
                          </p>
                        </div>
                        <ChevronRight className="h-4 w-4 shrink-0 text-outline-variant transition-colors group-hover:text-primary sm:h-5 sm:w-5" />
                      </button>
                      <div className="my-2 w-px shrink-0 self-stretch bg-outline-variant/30 sm:my-3" aria-hidden />
                      <button
                        type="button"
                        onClick={() => setProfessionalProfileModalProf(p)}
                        className="shrink-0 cursor-pointer px-2 py-3 text-xs font-semibold text-primary transition-colors hover:bg-primary/5 sm:px-4 sm:text-sm"
                      >
                        Ver perfil
                      </button>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        {/* ── Service selection ─────────────────────────────────────────── */}
        {currentStep === 'service' && showServiceStep && (
          <div>
            <p className="mb-4 text-sm leading-snug text-on-surface-variant sm:mb-6">
              Qual serviço você deseja agendar?
            </p>
            {effectiveServices.length === 0 ? (
              <p className="text-sm text-on-surface-variant py-4 text-center">
                Nenhum serviço disponível para este profissional.
              </p>
            ) : (
            <div className="flex flex-col gap-2">
              {effectiveServices.map(service => (
                <button
                  key={service.id}
                  type="button"
                  onClick={() => {
                    setSelectedService(service)
                    goNext()
                  }}
                  className="group flex cursor-pointer items-center gap-3 rounded-2xl border-2 border-outline-variant bg-surface-container-low p-3 text-left transition-all hover:border-primary/40 hover:bg-primary/5 sm:gap-4 sm:p-4"
                >
                  <div className="w-11 h-11 rounded-xl overflow-hidden bg-primary/10 text-primary flex items-center justify-center shrink-0 group-hover:bg-primary/20 transition-colors">
                    {service.image_url ? (
                      <PublicMediaImage
                        src={service.image_url}
                        alt={service.name}
                        width={44}
                        height={44}
                        className="object-cover w-full h-full"
                      />
                    ) : (
                      <BriefcaseBusiness className="w-5 h-5" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-on-surface leading-snug">{service.name}</p>
                    <div className="flex items-center gap-3 mt-1">
                      <span className="flex items-center gap-1 text-sm text-on-surface-variant">
                        <BriefcaseBusiness className="w-3.5 h-3.5" />
                        {service.duration_min} min
                      </span>
                      {service.price_cents !== null && (
                        <span className="text-sm text-green-600 font-semibold">
                          {formatPrice(service.price_cents)}
                        </span>
                      )}
                    </div>
                  </div>
                  <ChevronRight className="w-5 h-5 text-outline-variant group-hover:text-primary shrink-0 transition-colors" />
                </button>
              ))}
            </div>
            )}
          </div>
        )}

        {/* ── Date + time slots ─────────────────────────────────────────── */}
        {currentStep === 'datetime' && (
          <div>
            <p className="text-sm font-semibold text-on-surface-variant mb-4 flex items-center gap-2">
              <CalendarDays className="w-4 h-4 text-primary" />
              {lockedPreferredDate ? 'Data do agendamento' : 'Escolha uma data'}
            </p>
            {lockedPreferredDate ? (
              <p className="mb-4 text-xs leading-relaxed text-on-surface-variant">
                Esta data foi definida no link de campanha e não pode ser alterada.
              </p>
            ) : null}

            <WeekPicker
              selectedDate={selectedDate}
              onSelect={setSelectedDate}
              slots={slots}
              loadingSlots={loadingSlots}
              selectedTime={selectedTime}
              onSelectTime={(time) => {
                setSelectedTime(time)
                if (time) goNext()
              }}
              closedWeekdays={effectiveClosedWeekdays}
              closedDates={effectiveClosedDates}
              overrideDates={effectiveOverrideDates}
              overrideOnlyMode={isOverrideOnlyAtLocation}
              rotation={effectiveRotation}
              lockedDate={lockedPreferredDate}
              onSlotsActiveChange={setSlotsActiveInView}
            />
          </div>
        )}

        {/* ── Personal info ─────────────────────────────────────────────── */}
        {currentStep === 'info' && (
          <div>
            {/* Booking summary — lista compacta (mobile + desktop) */}
            <div className="mb-5 overflow-hidden rounded-2xl border border-outline-variant/45 bg-surface-container-low shadow-sm sm:mb-6">
              <div className="flex flex-col gap-2 border-b border-outline-variant/30 bg-surface-container-low px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:px-4 sm:py-3">
                <div className="min-w-0">
                  <h3 className="text-xs font-bold tracking-tight text-on-surface sm:text-sm">
                    Resumo do agendamento
                  </h3>
                  <p className="mt-0.5 hidden text-[11px] leading-snug text-on-surface-variant sm:block sm:text-xs">
                    Confira unidade, profissional e horário antes de concluir.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => goTo('datetime')}
                  className="group inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-primary/30 bg-surface-container-highest px-3 py-2 text-xs font-semibold text-primary transition hover:border-primary/50 hover:bg-primary/10 sm:justify-start sm:rounded-xl sm:px-3.5 sm:text-sm"
                >
                  <Pencil className="h-3.5 w-3.5 opacity-80 transition group-hover:opacity-100 sm:h-4 sm:w-4" aria-hidden />
                  Alterar horário
                </button>
              </div>

              <div className="divide-y divide-outline-variant/25">
                {selectedLocation && (
                  <div className="flex gap-2.5 px-3 py-2.5 sm:gap-3 sm:px-4 sm:py-3">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
                    <div className="min-w-0 flex-1">
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-on-surface-variant">
                        Unidade
                      </p>
                      <p className="text-sm font-semibold leading-snug text-on-surface">{selectedLocation.name}</p>
                      {(() => {
                        const line = getLocationAddressParts(selectedLocation).join(', ')
                        return line ? (
                          <p className="mt-0.5 text-[11px] leading-snug text-on-surface-variant sm:text-xs">{line}</p>
                        ) : null
                      })()}
                    </div>
                  </div>
                )}
                {selectedProfessional && (
                  <div className="flex gap-2.5 px-3 py-2.5 sm:gap-3 sm:px-4 sm:py-3">
                    <UserCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
                    <div className="min-w-0 flex-1">
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-on-surface-variant">
                        Profissional
                      </p>
                      <p className="text-sm font-semibold leading-snug text-on-surface">
                        {selectedProfessional.name}
                      </p>
                    </div>
                  </div>
                )}
                {selectedService && (
                  <div className="flex gap-2.5 px-3 py-2.5 sm:gap-3 sm:px-4 sm:py-3">
                    <BriefcaseBusiness className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
                    <div className="min-w-0 flex-1">
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-on-surface-variant">
                        Serviço
                      </p>
                      <p className="text-sm font-semibold leading-snug text-on-surface">{selectedService.name}</p>
                      <ServicePriceHighlight
                        variant="inline"
                        priceCents={selectedService.price_cents}
                        isCampaignOnly={selectedService.is_campaign_only}
                        showPrice={showServicePrice}
                      />
                    </div>
                  </div>
                )}
              </div>

              <ServicePriceHighlight
                variant="banner"
                priceCents={selectedService?.price_cents}
                isCampaignOnly={selectedService?.is_campaign_only}
                showPrice={showServicePrice}
              />

              <div className="grid min-w-0 grid-cols-2 divide-x divide-outline-variant/25 border-t border-outline-variant/30 bg-primary/[0.06]">
                <div className="flex min-w-0 items-start gap-2 px-3 py-2.5 sm:gap-2.5 sm:px-4 sm:py-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary sm:h-9 sm:w-9">
                    <CalendarDays className="h-4 w-4" aria-hidden />
                  </div>
                  <div className="min-w-0 pt-0.5">
                    <p className="text-[9px] font-semibold uppercase tracking-wide text-on-surface-variant sm:text-[10px]">
                      Data
                    </p>
                    <p className="mt-0.5 break-words text-sm font-bold leading-tight text-on-surface sm:text-base">
                      {formatDateLabel(selectedDate)}
                    </p>
                  </div>
                </div>
                <div className="flex min-w-0 items-start gap-2 px-3 py-2.5 sm:gap-2.5 sm:px-4 sm:py-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary sm:h-9 sm:w-9">
                    <Clock className="h-4 w-4" aria-hidden />
                  </div>
                  <div className="min-w-0 pt-0.5">
                    <p className="text-[9px] font-semibold uppercase tracking-wide text-on-surface-variant sm:text-[10px]">
                      Horário
                    </p>
                    <p className="mt-0.5 text-sm font-bold tabular-nums leading-tight text-on-surface sm:text-base">
                      {selectedTime}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {state && 'error' in state && (
              <div className="mb-5 p-4 rounded-2xl bg-red-50 border border-red-100 text-red-600 text-sm">
                {state.error}
              </div>
            )}

            {!isLoggedIn ? (
              <GuestBookingContactForm
                businessId={businessId}
                businessName={businessName}
                formAction={formAction}
                isPending={isPending}
                selectedDate={selectedDate}
                selectedTime={selectedTime}
                selectedService={submitService}
                selectedLocation={selectedLocation}
                selectedProfessional={selectedProfessional}
                convenio={convenio}
                onConvenioChange={setConvenio}
                notes={notes}
                onNotesChange={setNotes}
              />
            ) : localProfileComplete ? (
              /* ── Profile already filled (server or just saved): show summary + notes + submit ── */
              <div className="space-y-5">
                {/* Hidden booking inputs live in a dedicated <form> so that InlineAddPersonForm
                    can render its own <form> outside this one — nested <form> is invalid HTML. */}
                <form ref={bookingFormRef} id="booking-request-form" action={formAction} className="hidden" aria-hidden="true">
                  <input type="hidden" name="business_id"          value={businessId} />
                  <input type="hidden" name="preferred_date"       value={selectedDate} />
                  <input type="hidden" name="preferred_time"       value={selectedTime ?? ''} />
                  <input type="hidden" name="service_id"           value={submitService?.id ?? ''} />
                  <input type="hidden" name="service_name"         value={submitService?.name ?? ''} />
                  <input type="hidden" name="service_duration_min" value={submitService?.duration_min ?? 30} />
                  <input type="hidden" name="location_id"          value={selectedLocation?.id ?? ''} />
                  <input type="hidden" name="location_name"        value={selectedLocation?.name ?? ''} />
                  <input type="hidden" name="professional_id"      value={selectedProfessional?.id ?? ''} />
                  <input type="hidden" name="professional_name"    value={selectedProfessional ? selectedProfessional.name : ''} />
                  <input type="hidden" name="patient_name"  value={effectivePatientName} />
                  <input type="hidden" name="patient_phone" value={effectivePatientPhone} />
                  <input type="hidden" name="patient_city" value={effectivePatientCity} />
                  <input type="hidden" name="person_profile_id" value={selectedPerson?.id ?? ''} />
                </form>

                {/* Person selector — outside any <form> to avoid nested form violation */}
                <div className="space-y-2">
                  <p className="text-xs font-bold uppercase tracking-widest text-on-surface-variant">
                    Este agendamento é para
                  </p>

                  <button
                    type="button"
                    onClick={() => setSelectedPersonId('self')}
                    className={[
                      'w-full flex items-center gap-3 px-4 py-3 rounded-2xl border-2 text-sm font-semibold transition-colors cursor-pointer text-left',
                      selectedPersonId === 'self'
                        ? 'border-primary bg-primary/5 text-primary'
                        : 'border-outline-variant/50 text-on-surface-variant hover:border-primary/40 hover:bg-surface-container-low',
                    ].join(' ')}
                  >
                    <User className="w-4 h-4 shrink-0" />
                    <div className="flex-1 min-w-0">
                      <span className="block leading-tight">{patientName}</span>
                      <span className="block text-xs font-normal opacity-70">{patientPhone}</span>
                    </div>
                    {isPersonBlocked('self') && (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-700 shrink-0">Ativo</span>
                    )}
                    {selectedPersonId === 'self' && !isPersonBlocked('self') && <CheckCircle2 className="w-4 h-4 shrink-0" />}
                  </button>

                  {mergedPersonProfiles.map(person => {
                    const isBlocked = isPersonBlocked(person.id)
                    return (
                    <button
                      key={person.id}
                      type="button"
                      onClick={() => setSelectedPersonId(person.id)}
                      className={[
                        'w-full flex items-center gap-3 px-4 py-3 rounded-2xl border-2 text-sm font-semibold transition-colors cursor-pointer text-left',
                        selectedPersonId === person.id
                          ? 'border-primary bg-primary/5 text-primary'
                          : 'border-outline-variant/50 text-on-surface-variant hover:border-primary/40 hover:bg-surface-container-low',
                      ].join(' ')}
                    >
                      <Users className="w-4 h-4 shrink-0" />
                      <div className="flex-1 min-w-0">
                        <span className="block leading-tight">{person.full_name}</span>
                        {person.phone && (
                          <span className="block text-xs font-normal opacity-70">{person.phone}</span>
                        )}
                      </div>
                      {isBlocked && (
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-700 shrink-0">Ativo</span>
                      )}
                      {selectedPersonId === person.id && !isBlocked && <CheckCircle2 className="w-4 h-4 shrink-0" />}
                    </button>
                  )})}

                  {addingInlinePerson ? (
                    <InlineAddPersonForm
                      onAdded={person => {
                        setExtraPersonProfiles(prev => {
                          if (prev.some(p => p.id === person.id)) return prev
                          return [...prev, person]
                        })
                        setSelectedPersonId(person.id)
                        setAddingInlinePerson(false)
                      }}
                      onCancel={() => setAddingInlinePerson(false)}
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => setAddingInlinePerson(true)}
                      className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-2xl border-2 border-dashed border-outline-variant/50 text-sm font-semibold text-on-surface-variant hover:border-primary/50 hover:text-primary hover:bg-primary/5 transition-colors cursor-pointer"
                    >
                      <Plus className="w-4 h-4 shrink-0" />
                      Adicionar pessoa
                    </button>
                  )}
                </div>

                {/* Inline blocked warning */}
                {isCurrentPersonBlocked && (
                  <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3">
                    <CalendarDays className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-amber-800">Agendamento ativo</p>
                      <p className="text-xs text-amber-700 mt-0.5">
                        Esta pessoa já possui um agendamento pendente ou confirmado com este profissional.
                      </p>
                      {whatsappUrl && (
                        <a
                          href={whatsappUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 mt-2 text-xs font-semibold text-green-700 hover:text-green-800 transition-colors"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          Falar pelo WhatsApp
                        </a>
                      )}
                    </div>
                  </div>
                )}

                {/* Convenio and notes — associated with the booking form via the form= attribute */}
                <Field label="Cidade" id="patient_city" hint="opcional">
                  <input
                    id="patient_city"
                    type="text"
                    autoComplete="address-level2"
                    value={patientCity}
                    onChange={e => setPatientCity(e.target.value)}
                    placeholder="São Paulo"
                    className={inputClass}
                  />
                </Field>

                <Field label="Convênio" id="patient_convenio" hint="opcional">
                  <input
                    id="patient_convenio"
                    name="patient_convenio"
                    form="booking-request-form"
                    type="text"
                    autoComplete="off"
                    maxLength={200}
                    value={convenio}
                    onChange={e => setConvenio(e.target.value)}
                    placeholder="Ex.: Unimed, particular..."
                    className={inputClass}
                  />
                  <p className={`text-xs mt-1 text-right ${convenio.length >= 200 ? 'text-red-500 font-semibold' : 'text-slate-400'}`}>
                    {convenio.length}/200
                  </p>
                </Field>

                <Field label="Mensagem" id="notes" hint="opcional">
                  <textarea
                    id="notes" name="notes" rows={3}
                    form="booking-request-form"
                    placeholder="Ex: Primeira consulta, tenho dificuldade para enxergar de longe..."
                    className={inputClass + ' resize-none'}
                    maxLength={200}
                    value={notes}
                    onChange={e => setNotes(e.target.value)}
                  />
                  <p className={`text-xs mt-1 text-right ${notes.length >= 200 ? 'text-red-500 font-semibold' : 'text-slate-400'}`}>
                    {notes.length}/200
                  </p>
                </Field>

                <p className="text-xs text-center text-on-surface-variant/70 px-2">
                  Ao solicitar o agendamento, você concorda em compartilhar seus dados pessoais (nome, telefone, convênio e demais dados do seu perfil quando aplicável) com <span className="font-semibold text-on-surface-variant">{businessName}</span> para fins de contato e atendimento.
                </p>

                <button
                  type="submit"
                  form="booking-request-form"
                  disabled={isPending || isCurrentPersonBlocked}
                  className="w-full flex items-center justify-center gap-2 gradient-primary hover:brightness-110 disabled:opacity-60 disabled:cursor-not-allowed text-on-primary font-bold py-4 rounded-2xl transition-all text-base mt-1"
                >
                  {isPending && <Loader2 className="w-5 h-5 animate-spin" />}
                  {isPending ? 'Enviando...' : 'Solicitar agendamento'}
                </button>
              </div>
            ) : initialProfileData ? (
              /* ── Logged-in but no profile: show embedded profile form ── */
              <EmbeddedProfileForm
                initialData={initialProfileData}
                onSaved={(name, phone) => {
                  pendingAutoSubmit.current = true
                  setSavedProfile({ name, phone })
                  setPatientName(name)
                  setPatientPhone(formatBrazilPhoneInput(phone))
                }}
              />
            ) : null}
          </div>
        )}

      </div>



      {professionalProfileModalProf && (
        <ProfessionalProfileModal
          professional={professionalProfileModalProf}
          onClose={() => setProfessionalProfileModalProf(null)}
        />
      )}
    </div>
  )
}
