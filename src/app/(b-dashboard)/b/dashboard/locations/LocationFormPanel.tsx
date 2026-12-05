'use client'

import {
  useEffect,
  useRef,
  useState,
  type RefObject,
} from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  Facebook,
  Globe,
  Instagram,
  Link2,
  Loader2,
  MapPin,
  MessageCircle,
  Star,
  Trash2,
  X,
  XCircle,
} from 'lucide-react'
import { BrazilStateCityFields } from '@/components/BrazilStateCityFields'
import { lookupCEP } from '@/lib/actions/business'
import { formatBrazilPhoneInput } from '@/lib/phone/format-brazil-phone-input'
import { LocationCoverUpload, type LocationCoverUploadHandle } from './LocationCoverUpload'
import { LocationMapEmbedSection } from './LocationMapEmbedSection'
import { LocationNotificationLock } from './LocationNotificationLock'
import type { FormFields } from './location-form-fields'
import type { Location } from '@/lib/actions/locations'
import {
  formAddressSnippet,
  formCompletenessPercent,
  inputClass,
  labelClass,
  primaryGradientClass,
  primarySaveButtonClass,
  mobileFormScrollPaddingClass,
  sectionPrimaryClass,
  sectionSecondaryClass,
  type MobileFormStepIndex,
} from './location-form-shared'
import {
  LocationFormMobileActionBar,
  LocationFormMobileHeader,
  LocationFormMobilePreview,
  LocationFormMobileSteps,
  mobileStepPanelClass,
} from './LocationFormMobileShell'
import { LocationFieldError } from './LocationFieldError'
import {
  LOCATION_FIELD_IDS,
  useLocationFormErrorFeedback,
} from './location-form-error-feedback'

export type { FormFields } from './location-form-fields'

function formatCEP(value: string) {
  const d = value.replace(/\D/g, '').slice(0, 8)
  if (d.length <= 5) return d
  return `${d.slice(0, 5)}-${d.slice(5)}`
}

type CepAsyncStatus = 'idle' | 'loading' | 'valid' | 'invalid'

function PrimarySaveButton({
  mode,
  pending,
  onSubmit,
}: {
  mode: 'add' | 'edit'
  pending: boolean
  onSubmit: () => void
}) {
  return (
    <button
      type="button"
      onClick={onSubmit}
      disabled={pending}
      aria-label={mode === 'add' ? 'Criar unidade' : 'Salvar alterações da unidade'}
      className={primarySaveButtonClass}
    >
      {pending ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden /> : <CheckCircle2 className="w-4 h-4" aria-hidden />}
      {pending ? 'Salvando…' : mode === 'add' ? 'Criar unidade' : 'Salvar'}
    </button>
  )
}

export const emptyForm: FormFields = {
  name: '',
  phone: '',
  street: '',
  number: '',
  complement: '',
  district: '',
  city: '',
  state: '',
  zip: '',
  isMain: false,
  instagram: '',
  facebook: '',
  website: '',
  whatsapp: '',
  coverUrl: null,
  googleMapsUrl: '',
  mapLat: null,
  mapLng: null,
  resetCoordsOnNextSave: false,
  pinAdjustedThisSession: false,
  storedCoordinatesManual: false,
  publicBookingRedirectEnabled: false,
  publicBookingRedirectUrl: '',
  bookingNotificationsEnabled: true,
}

export function locationToForm(loc: Location): FormFields {
  const contactPhone = formatBrazilPhoneInput(loc.phone ?? loc.whatsapp ?? '')
  return {
    name: loc.name,
    phone: contactPhone,
    street: loc.address_street ?? '',
    number: loc.address_number ?? '',
    complement: loc.address_complement ?? '',
    district: loc.address_district ?? '',
    city: loc.address_city ?? '',
    state: loc.address_state ?? '',
    zip: loc.address_zip ?? '',
    isMain: loc.is_main,
    instagram: loc.instagram ?? '',
    facebook: loc.facebook ?? '',
    website: loc.website ?? '',
    whatsapp: contactPhone,
    coverUrl: loc.cover_url ?? null,
    googleMapsUrl: loc.google_maps_url ?? '',
    mapLat: (loc as unknown as { latitude?: number | null }).latitude ?? null,
    mapLng: (loc as unknown as { longitude?: number | null }).longitude ?? null,
    resetCoordsOnNextSave: false,
    pinAdjustedThisSession: false,
    storedCoordinatesManual: (loc as unknown as { coordinates_manual?: boolean | null }).coordinates_manual ?? false,
    publicBookingRedirectEnabled: loc.public_booking_redirect_enabled ?? false,
    publicBookingRedirectUrl: loc.public_booking_redirect_url ?? '',
    bookingNotificationsEnabled: loc.booking_notifications_enabled !== false,
  }
}

interface Props {
  mode: 'add' | 'edit'
  userId: string
  form: FormFields
  setForm: (updater: (prev: FormFields) => FormFields) => void
  formError: string | null
  pending: boolean
  editingLoc: Location | null
  totalLocations: number
  onSubmit: () => void
  onCancel: () => void
  onSetMain: (id: string) => void
  onToggleActive: (id: string, current: boolean) => void
  onDelete: (id: string) => void
  coverUploadRef?: RefObject<LocationCoverUploadHandle | null>
}

export function LocationFormPanel({
  mode, userId, form, setForm, formError, pending, editingLoc, totalLocations,
  onSubmit, onCancel, onSetMain, onToggleActive, onDelete, coverUploadRef,
}: Props) {
  const editingId = editingLoc?.id ?? null

  const [cepStatus, setCepStatus] = useState<CepAsyncStatus>('idle')
  const [cepMsg, setCepMsg] = useState('')
  const cepTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false)
  const [mobileStep, setMobileStep] = useState<MobileFormStepIndex>(0)

  useEffect(() => {
    return () => {
      if (cepTimer.current) clearTimeout(cepTimer.current)
    }
  }, [])

  useEffect(() => {
    setDeleteConfirmOpen(false)
    setMobileStep(0)
  }, [editingId, mode])

  const completeness = formCompletenessPercent(form)
  const isLastMobileStep = mobileStep === 2

  const [mobileStepError, setMobileStepError] = useState<string | null>(null)

  const { fieldErrors, generalError, clearFieldError } = useLocationFormErrorFeedback({
    formError,
    mobileStepError,
  })

  const handleMobileNext = () => {
    if (mobileStep === 0 && !form.name.trim()) {
      setMobileStepError('Nome é obrigatório.')
      return
    }
    setMobileStepError(null)
    if (mobileStep < 2) {
      setMobileStep((mobileStep + 1) as MobileFormStepIndex)
    }
  }

  const handleMobileBack = () => {
    if (mobileStep > 0) {
      setMobileStep((mobileStep - 1) as MobileFormStepIndex)
    }
  }

  const runCEPLookup = async (raw: string) => {
    if (raw.length !== 8) {
      setCepStatus('invalid')
      setCepMsg('CEP deve ter 8 dígitos.')
      return
    }
    setCepStatus('loading')
    setCepMsg('Buscando endereço...')
    const result = await lookupCEP(raw)
    if (result.found) {
      setCepStatus('valid')
      setCepMsg('Endereço encontrado ✓')
      setForm(prev => ({
        ...prev,
        street: result.data.street || prev.street,
        district: result.data.neighborhood || prev.district,
        city: result.data.city,
        state: result.data.state,
      }))
    } else {
      setCepStatus('invalid')
      setCepMsg(result.message)
    }
  }

  const handleCEPChange = (value: string) => {
    const formatted = formatCEP(value)
    setForm(prev => ({ ...prev, zip: formatted }))

    if (cepTimer.current) clearTimeout(cepTimer.current)

    const raw = formatted.replace(/\D/g, '')
    if (raw.length < 8) {
      setCepStatus('idle')
      setCepMsg('')
      return
    }

    cepTimer.current = setTimeout(() => void runCEPLookup(raw), 600)
  }

  const rawCepDigits = form.zip.replace(/\D/g, '')
  const showCepRetry =
    cepStatus !== 'loading' && rawCepDigits.length === 8

  const summaryAddress = formAddressSnippet(form)

  const setContactPhone = (raw: string) => {
    const formatted = formatBrazilPhoneInput(raw)
    clearFieldError(LOCATION_FIELD_IDS.phone)
    setForm(prev => ({ ...prev, phone: formatted, whatsapp: formatted }))
  }

  return (
    <div
      className={`relative w-full min-w-0 flex flex-col py-2 md:py-6 lg:pb-10 ${mobileFormScrollPaddingClass}`}
    >
      <LocationFormMobileHeader
        mode={mode}
        editingName={editingLoc?.name}
        completeness={completeness}
        onBack={onCancel}
      />
      <LocationFormMobileSteps
        currentStep={mobileStep}
        form={form}
        onStepClick={setMobileStep}
      />
      {mobileStep > 0 && <LocationFormMobilePreview form={form} />}

      {generalError && (
        <div
          data-loc-form-error-banner
          tabIndex={-1}
          className="md:hidden bg-error-container text-on-error-container text-sm px-4 py-3 rounded-xl mb-4"
        >
          {generalError}
        </div>
      )}

      <div className="relative mb-6 hidden md:flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4 xl:mb-7">
        <div className="min-w-0 flex-1">
          <h3 className="text-lg sm:text-xl font-bold text-on-surface dark:text-on-surface">
            {mode === 'add' ? 'Nova unidade' : 'Editar unidade'}
          </h3>
          {mode === 'add' ? (
            <p className="text-sm text-on-surface-variant dark:text-on-surface-variant mt-1.5 leading-relaxed max-w-prose">
              Preencha os dados da nova unidade de atendimento.
            </p>
          ) : (
            <p className="mt-2 inline-flex max-w-full flex-wrap items-center gap-2 rounded-xl border border-primary/25 bg-primary/10 px-3 py-2 text-sm font-semibold text-primary dark:text-primary">
              <span className="text-on-surface-variant dark:text-on-surface-variant font-medium">
                Editando:
              </span>
              <span className="truncate text-on-surface dark:text-on-surface">
                {editingLoc?.name ?? ''}
              </span>
            </p>
          )}
        </div>
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 sm:pt-0.5">
          <PrimarySaveButton mode={mode} pending={pending} onSubmit={onSubmit} />
          <button
            type="button"
            onClick={onCancel}
            aria-label="Fechar formulário"
            className="w-9 h-9 shrink-0 rounded-xl flex items-center justify-center text-on-surface-variant hover:bg-surface-container dark:hover:bg-surface-container transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden />
          </button>
        </div>
      </div>

      {generalError && (
        <div
          data-loc-form-error-banner
          tabIndex={-1}
          className="hidden md:block bg-error-container dark:bg-error-container text-on-error-container dark:text-on-error-container text-sm px-4 py-3 rounded-xl mb-6"
        >
          {generalError}
        </div>
      )}

      <div className="grid grid-cols-1 gap-y-6 lg:grid-cols-[minmax(0,1fr)_minmax(268px,20rem)] lg:gap-x-8 xl:gap-x-10 2xl:grid-cols-[minmax(0,1fr)_21rem]">
        {/* ── Principal: dados cadastrais + salvar ── */}
        <div
          className={`min-w-0 flex-col gap-6 ${
            mobileStep === 2 ? 'hidden md:flex' : 'flex'
          }`}
        >
          <section
            aria-labelledby="loc-identity-leg"
            className={sectionPrimaryClass}
          >
            <fieldset className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-5 min-w-0">
              <legend
                id="loc-identity-leg"
                className="text-[11px] font-bold uppercase tracking-widest text-primary/90 dark:text-primary/80 mb-1 col-span-full hidden md:flex items-center gap-2"
              >
                <span className="h-1 w-7 rounded-full bg-primary/60 shrink-0" aria-hidden />
                Identidade & endereço
              </legend>
              <p className="md:hidden col-span-full text-[11px] font-bold uppercase tracking-widest text-primary dark:text-primary-fixed-dim mb-1">
                {mobileStep === 0 && 'Essencial'}
                {mobileStep === 1 && 'Endereço & mapa'}
                {mobileStep === 2 && 'Página pública'}
              </p>

              <div className={`${mobileStepPanelClass(0, mobileStep)} col-span-full space-y-5`}>
              <div>
                <label htmlFor={LOCATION_FIELD_IDS.name} className={labelClass}>Nome da unidade *</label>
                <input
                  id={LOCATION_FIELD_IDS.name}
                  type="text"
                  value={form.name}
                  onChange={e => {
                    setMobileStepError(null)
                    clearFieldError(LOCATION_FIELD_IDS.name)
                    setForm(prev => ({ ...prev, name: e.target.value }))
                  }}
                  placeholder="Ex: Unidade Centro"
                  className={inputClass}
                  aria-invalid={fieldErrors[LOCATION_FIELD_IDS.name] ? true : undefined}
                />
                <LocationFieldError message={fieldErrors[LOCATION_FIELD_IDS.name]} />
              </div>

              <div>
                <label htmlFor={LOCATION_FIELD_IDS.phone} className={labelClass}>
                  <span className="inline-flex items-center gap-1.5">
                    <MessageCircle className="w-3 h-3 shrink-0" aria-hidden />
                    Telefone / WhatsApp
                  </span>
                </label>
                <input
                  id={LOCATION_FIELD_IDS.phone}
                  type="text"
                  value={form.phone}
                  onChange={e => setContactPhone(e.target.value)}
                  placeholder="(11) 99999-9999"
                  className={inputClass}
                  inputMode="tel"
                  autoComplete="tel"
                  aria-invalid={fieldErrors[LOCATION_FIELD_IDS.phone] ? true : undefined}
                />
                <LocationFieldError message={fieldErrors[LOCATION_FIELD_IDS.phone]} />
                <p className="mt-1.5 text-[10px] text-on-surface-variant/70 leading-snug">
                  Usado no cadastro da unidade e no botão WhatsApp da página pública. Se vazio, o botão WhatsApp fica oculto.
                </p>
              </div>

              <div className="md:hidden pt-1">
                <label className="inline-flex items-center gap-3 cursor-pointer group">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={form.isMain}
                    onClick={() => setForm(prev => ({ ...prev, isMain: !prev.isMain }))}
                    className={`relative w-10 h-6 rounded-full transition-colors cursor-pointer shrink-0 ${
                      form.isMain ? 'bg-primary' : 'bg-surface-container-highest'
                    }`}
                  >
                    <span
                      className={`absolute top-1 w-4 h-4 rounded-full bg-white shadow-sm transition-all ${
                        form.isMain ? 'left-5' : 'left-1'
                      }`}
                    />
                  </button>
                  <span className="text-sm text-on-surface font-medium select-none leading-snug">
                    Unidade principal
                  </span>
                </label>
              </div>
              </div>
            </fieldset>

            <div className={`${mobileStepPanelClass(1, mobileStep)} space-y-5`}>
              <div>
                <label htmlFor={LOCATION_FIELD_IDS.zip} className={labelClass}>
                  CEP <span className="font-normal normal-case text-on-surface-variant/80">(busca automática)</span>
                </label>
                <div className="relative">
                  <input
                    id={LOCATION_FIELD_IDS.zip}
                    type="text"
                    inputMode="numeric"
                    autoComplete="postal-code"
                    value={form.zip}
                    onChange={e => {
                      clearFieldError(LOCATION_FIELD_IDS.zip)
                      handleCEPChange(e.target.value)
                    }}
                    placeholder="00000-000"
                    maxLength={9}
                    className={`${inputClass} pr-24 ${
                      cepStatus === 'valid'
                        ? 'ring-2 ring-green-500/40'
                        : cepStatus === 'invalid'
                          ? 'ring-2 ring-error/40'
                          : ''
                    }`}
                  />
                  <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
                    {cepStatus === 'loading' && (
                      <Loader2 className="w-4 h-4 animate-spin text-primary" />
                    )}
                    {cepStatus === 'valid' && (
                      <CheckCircle2 className="w-4 h-4 text-green-500" />
                    )}
                    {cepStatus === 'invalid' && (
                      <XCircle className="w-4 h-4 text-error" />
                    )}
                    {showCepRetry && (
                      <button
                        type="button"
                        onClick={() => void runCEPLookup(rawCepDigits)}
                        className="text-xs font-semibold text-primary bg-primary/10 hover:bg-primary/20 px-2 py-1 rounded-lg transition-colors cursor-pointer"
                      >
                        Buscar
                      </button>
                    )}
                  </div>
                </div>
                {cepMsg && (
                  <p
                    className={`mt-1.5 text-xs px-0.5 ${
                      cepStatus === 'valid'
                        ? 'text-green-600 dark:text-green-400'
                        : cepStatus === 'invalid'
                          ? 'text-error'
                          : 'text-on-surface-variant'
                    }`}
                  >
                    {cepMsg}
                  </p>
                )}
                <p className="mt-1.5 text-xs text-on-surface-variant/85 leading-snug">
                  Ao completar 8 dígitos, rua, bairro, cidade e UF são preenchidos pelos Correios.
                </p>
                <LocationFieldError message={fieldErrors[LOCATION_FIELD_IDS.zip]} />
                <details className="group/cep mt-2 rounded-lg border border-outline-variant/15 bg-surface-container/30 dark:bg-surface-container/20 px-2.5 py-1.5">
                  <summary className="cursor-pointer list-none text-[11px] font-medium text-primary hover:underline [&::-webkit-details-marker]:hidden select-none">
                    Como isso afeta o mapa público?
                  </summary>
                  <p className="mt-2 pb-1 text-[10px] text-on-surface-variant/80 leading-relaxed border-t border-outline-variant/15 pt-2">
                    Depois ajuste logradouro, número e complemento. O cadastro atualiza coordenadas; na página pública o mapa usa o endereço completo ou GPS quando disponível.
                  </p>
                </details>
              </div>

              <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_5.75rem] gap-x-4 gap-y-4">
                <div className="min-w-0">
                  <label className={labelClass}>Logradouro</label>
                  <input
                    type="text"
                    value={form.street}
                    onChange={e => setForm(prev => ({ ...prev, street: e.target.value }))}
                    placeholder="Rua ou avenida"
                    className={inputClass}
                    autoComplete="street-address"
                  />
                </div>
                <div className="w-full">
                  <label className={labelClass}>Número</label>
                  <input
                    type="text"
                    value={form.number}
                    onChange={e => setForm(prev => ({ ...prev, number: e.target.value }))}
                    placeholder="123"
                    className={`${inputClass} font-medium`}
                  />
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className={labelClass}>
                  Complemento{' '}
                  <span className="font-normal normal-case text-on-surface-variant/80">(opcional)</span>
                </label>
                <input
                  type="text"
                  value={form.complement}
                  onChange={e => setForm(prev => ({ ...prev, complement: e.target.value }))}
                  placeholder="Sala, bloco, andar, loja..."
                  className={inputClass}
                />
                <p className="mt-1.5 text-xs text-on-surface-variant/75 leading-snug">
                  Aparece no endereço público com o logradouro; útil para o Google Maps sem coordenadas fixas.
                </p>
              </div>

              <div className="sm:col-span-2">
                <label className={labelClass}>Bairro</label>
                <input
                  type="text"
                  value={form.district}
                  onChange={e => setForm(prev => ({ ...prev, district: e.target.value }))}
                  placeholder="Centro"
                  className={inputClass}
                />
              </div>

              <BrazilStateCityFields
                key={`${editingId ?? 'add'}`}
                stateUf={form.state}
                city={form.city}
                onStateUfChange={uf => setForm(prev => ({ ...prev, state: uf, city: '' }))}
                onCityChange={c => setForm(prev => ({ ...prev, city: c }))}
                fieldClass={inputClass}
                labelClass={labelClass}
                errorTextClass="mt-1 block text-xs text-error dark:text-error"
                listboxId={`loc-municipios-${editingId ?? 'add'}`}
                suggestionListClass="absolute left-0 right-0 z-20 mt-1 max-h-56 overflow-y-auto rounded-xl border border-outline-variant/20 dark:border-outline-variant/20 bg-surface-container-lowest dark:bg-surface-container-lowest py-1 shadow-lg"
                suggestionItemHighlightClass="bg-primary/10 text-on-surface dark:text-on-surface"
                suggestionItemClass="text-on-surface dark:text-on-surface hover:bg-surface-container dark:hover:bg-surface-container"
                loaderIconClass="text-on-surface-variant dark:text-on-surface-variant"
              />

            <div className="mt-6 pt-5 border-t border-outline-variant/25 dark:border-outline-variant/15 min-w-0" id={LOCATION_FIELD_IDS.mapSection}>
              <p className="text-[10px] font-bold uppercase tracking-widest text-outline mb-2 px-0.5">
                Integração Maps
              </p>
              <LocationMapEmbedSection
                form={form}
                setForm={setForm}
                disabled={pending}
                className="rounded-2xl border-outline-variant/25"
                inputId={LOCATION_FIELD_IDS.googleMaps}
                fieldError={fieldErrors[LOCATION_FIELD_IDS.googleMaps] ?? fieldErrors[LOCATION_FIELD_IDS.mapSection]}
                onFieldChange={() => {
                  clearFieldError(LOCATION_FIELD_IDS.googleMaps)
                  clearFieldError(LOCATION_FIELD_IDS.mapSection)
                }}
              />
            </div>

            <LocationNotificationLock
              enabled={form.bookingNotificationsEnabled}
              setForm={setForm}
              disabled={pending}
            />

            <div className="mt-6 pt-5 border-t border-outline-variant/25 dark:border-outline-variant/15 hidden md:block">
              <label className="inline-flex items-center gap-3 cursor-pointer group">
                <button
                  type="button"
                  role="switch"
                  aria-checked={form.isMain}
                  onClick={() => setForm(prev => ({ ...prev, isMain: !prev.isMain }))}
                  className={`relative w-10 h-6 rounded-full transition-colors cursor-pointer shrink-0 ${
                    form.isMain ? 'bg-primary dark:bg-primary' : 'bg-surface-container-highest dark:bg-surface-container-highest'
                  }`}
                >
                  <span
                    className={`absolute top-1 w-4 h-4 rounded-full bg-white shadow-sm transition-all ${
                      form.isMain ? 'left-5' : 'left-1'
                    }`}
                  />
                </button>
                <span className="text-sm text-on-surface dark:text-on-surface font-medium group-hover:text-on-surface transition-colors select-none leading-snug">
                  Definir como unidade principal
                </span>
              </label>
              <p className="mt-2 text-[11px] text-on-surface-variant/75 leading-snug pl-[3.25rem] max-w-md">
                A unidade principal é usada como referência padrão quando o sistema precisa de um endereço principal do negócio.
              </p>
            </div>

            {mode === 'edit' && editingLoc && (
              <>
                <div className="mt-6 pt-5 border-t border-outline-variant/25 dark:border-outline-variant/15">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant/85 mb-2.5 px-0.5">
                    Organização
                  </p>
                  <div className="flex flex-row flex-wrap items-center gap-2">
                    {!editingLoc.is_main && (
                      <button
                        type="button"
                        onClick={() => onSetMain(editingLoc.id)}
                        disabled={pending}
                        aria-label="Definir esta unidade como principal"
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-900/20 transition-colors cursor-pointer disabled:opacity-50 border border-amber-500/25 bg-amber-500/5"
                      >
                        <Star className="w-3.5 h-3.5 shrink-0" />
                        Tornar principal
                      </button>
                    )}
                    {!editingLoc.is_active && (
                      <button
                        type="button"
                        onClick={() => onToggleActive(editingLoc.id, editingLoc.is_active)}
                        disabled={pending}
                        aria-label="Ativar unidade"
                        className="inline-flex shrink-0 items-center rounded-lg px-3 py-1.5 text-xs font-semibold text-primary border border-primary/30 hover:bg-primary/10 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        Ativar unidade
                      </button>
                    )}
                  </div>
                </div>

                {(editingLoc.is_active || totalLocations > 1) && (
                  <div className="mt-5 rounded-xl border border-error/35 bg-error-container/15 dark:bg-error-container/10 px-4 py-3.5">
                    <p className="text-[10px] font-bold uppercase tracking-widest text-error dark:text-error">
                      Impacto forte no cadastro
                    </p>
                    <p className="text-[11px] text-on-surface-variant dark:text-on-surface-variant mt-1.5 mb-3 leading-snug">
                      Use só quando precisar: desativar interrompe o uso dessa filial nos fluxos. Exclusão não pode ser desfeita.
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {editingLoc.is_active && (
                        <button
                          type="button"
                          onClick={() => onToggleActive(editingLoc.id, editingLoc.is_active)}
                          disabled={pending}
                          aria-label="Desativar unidade"
                          className="inline-flex shrink-0 items-center rounded-lg px-3.5 py-2 text-xs font-semibold text-error border-2 border-error/50 bg-transparent hover:bg-error/10 transition-colors cursor-pointer disabled:opacity-50"
                        >
                          Desativar unidade
                        </button>
                      )}
                      {totalLocations > 1 && (
                        <button
                          type="button"
                          onClick={() => setDeleteConfirmOpen(true)}
                          disabled={pending}
                          aria-label="Excluir unidade"
                          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold text-error underline-offset-2 hover:underline decoration-error/70 cursor-pointer disabled:opacity-50"
                        >
                          <Trash2 className="w-3.5 h-3.5 shrink-0" />
                          Excluir permanentemente
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </>
            )}
            </div>
          </section>

          <div className="hidden md:block pt-6 mt-2 border-t border-outline-variant/25 dark:border-outline-variant/20">
            <p className="text-xs font-semibold text-on-surface dark:text-on-surface mb-2">
              {mode === 'add' ? 'Criar unidade' : 'Publicar alterações'}
            </p>
            <div className="flex flex-row flex-wrap items-center gap-3">
              <PrimarySaveButton mode={mode} pending={pending} onSubmit={onSubmit} />
              <button
                type="button"
                onClick={onCancel}
                className="inline-flex shrink-0 items-center justify-center rounded-xl border border-outline-variant/55 px-4 py-2.5 text-sm font-medium text-on-surface-variant dark:text-on-surface-variant hover:bg-surface-container dark:hover:bg-surface-container transition-colors cursor-pointer"
              >
                {mode === 'add' ? 'Cancelar' : 'Voltar'}
              </button>
            </div>
          </div>
        </div>

        {/* ── Complementos: resumo + página pública ── */}
        <aside
          className={`min-w-0 flex-col gap-5 lg:sticky lg:top-4 lg:self-start lg:z-0 ${
            mobileStep === 2 ? 'flex' : 'hidden md:flex'
          }`}
        >
          <section
            className={`${sectionSecondaryClass} hidden md:block`}
            aria-label="Pré-visualização do cadastro"
          >
            <p className="text-[10px] font-bold uppercase tracking-widest text-outline mb-3">
              Como ficará registrado
            </p>
            <div className="flex gap-3">
              <span
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white shadow-sm ${primaryGradientClass}`}
                aria-hidden
              >
                <MapPin className="w-4 h-4" />
              </span>
              <div className="min-w-0 flex-1 space-y-1.5">
                <p className="text-sm font-bold text-on-surface dark:text-on-surface truncate">
                  {form.name.trim() || 'Nome da unidade'}
                </p>
                {form.isMain && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-700 dark:text-amber-300">
                    <Star className="w-3 h-3" fill="currentColor" aria-hidden />
                    Principal
                  </span>
                )}
                {summaryAddress ? (
                  <p className="text-xs text-on-surface-variant dark:text-on-surface-variant leading-relaxed line-clamp-3">
                    {summaryAddress}
                  </p>
                ) : (
                  <p className="text-xs text-on-surface-variant/60 italic">
                    Endereço aparece conforme você preenche os dados.
                  </p>
                )}
                {form.phone.trim() && (
                  <p className="flex items-center gap-1 text-xs font-medium text-on-surface-variant dark:text-on-surface-variant pt-0.5">
                    <MessageCircle className="w-3 h-3 shrink-0 opacity-70" aria-hidden />
                    {form.phone.trim()}
                  </p>
                )}
              </div>
            </div>
          </section>

          <section className={sectionSecondaryClass} aria-labelledby="loc-landing-leg">
            <fieldset className="flex flex-col gap-5 min-w-0">
              <legend
                id="loc-landing-leg"
                className="text-[10px] font-bold uppercase tracking-widest text-outline/90 mb-0"
              >
                Página pública — opcional
              </legend>
              <p className="-mt-1 text-xs text-on-surface-variant/75 leading-snug">
                Capa e redes sociais na landing da unidade. Tudo opcional.
              </p>

              <div className="w-full min-w-0" data-loc-form-cover id={LOCATION_FIELD_IDS.cover}>
                <LocationCoverUpload
                  ref={coverUploadRef}
                  userId={userId}
                  savedUrl={editingLoc?.cover_url ?? null}
                  value={form.coverUrl}
                  onChange={url => setForm(prev => ({ ...prev, coverUrl: url }))}
                  disabled={pending}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-4 min-w-0">
                <div className="min-w-0">
                  <label htmlFor={LOCATION_FIELD_IDS.instagram} className={labelClass}>
                    <span className="inline-flex items-center gap-1.5">
                      <Instagram className="w-3 h-3 shrink-0" />
                      Instagram
                    </span>
                  </label>
                  <input
                    id={LOCATION_FIELD_IDS.instagram}
                    type="text"
                    value={form.instagram}
                    onChange={e => {
                      clearFieldError(LOCATION_FIELD_IDS.instagram)
                      setForm(prev => ({ ...prev, instagram: e.target.value }))
                    }}
                    placeholder="@perfil"
                    className={inputClass}
                    aria-invalid={fieldErrors[LOCATION_FIELD_IDS.instagram] ? true : undefined}
                  />
                  <LocationFieldError message={fieldErrors[LOCATION_FIELD_IDS.instagram]} />
                  <p className="text-[10px] text-on-surface-variant/70 mt-1 leading-snug">
                    @, texto ou URL
                  </p>
                </div>

                <div className="min-w-0">
                  <label htmlFor={LOCATION_FIELD_IDS.facebook} className={labelClass}>
                    <span className="inline-flex items-center gap-1.5">
                      <Facebook className="w-3 h-3 shrink-0" />
                      Facebook
                    </span>
                  </label>
                  <input
                    id={LOCATION_FIELD_IDS.facebook}
                    type="text"
                    value={form.facebook}
                    onChange={e => {
                      clearFieldError(LOCATION_FIELD_IDS.facebook)
                      setForm(prev => ({ ...prev, facebook: e.target.value }))
                    }}
                    placeholder="URL"
                    className={inputClass}
                    aria-invalid={fieldErrors[LOCATION_FIELD_IDS.facebook] ? true : undefined}
                  />
                  <LocationFieldError message={fieldErrors[LOCATION_FIELD_IDS.facebook]} />
                </div>

                <div className="min-w-0 sm:col-span-2">
                  <label htmlFor={LOCATION_FIELD_IDS.website} className={labelClass}>
                    <span className="inline-flex items-center gap-1.5">
                      <Globe className="w-3 h-3 shrink-0" />
                      Site
                    </span>
                  </label>
                  <input
                    id={LOCATION_FIELD_IDS.website}
                    type="text"
                    value={form.website}
                    onChange={e => {
                      clearFieldError(LOCATION_FIELD_IDS.website)
                      setForm(prev => ({ ...prev, website: e.target.value }))
                    }}
                    placeholder="https://…"
                    className={inputClass}
                    aria-invalid={fieldErrors[LOCATION_FIELD_IDS.website] ? true : undefined}
                  />
                  <LocationFieldError message={fieldErrors[LOCATION_FIELD_IDS.website]} />
                </div>
              </div>
            </fieldset>
          </section>

          <section className={sectionSecondaryClass}>
            <fieldset className="min-w-0 space-y-4">
              <div className="flex items-start gap-3">
                <span
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/12 text-primary"
                  aria-hidden
                >
                  <Link2 className="h-5 w-5" />
                </span>
                <div>
                  <legend className="text-sm font-bold text-on-surface">Agendamento público desta unidade</legend>
                  <p className="mt-1 text-xs leading-relaxed text-on-surface-variant">
                    Ao ativar, quem escolher esta unidade no agendamento online será enviado ao link
                    abaixo, em vez da página de agendamento do seu negócio.
                  </p>
                </div>
              </div>

              <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-outline-variant/40 bg-surface-container-low px-3 py-3">
                <input
                  type="checkbox"
                  checked={form.publicBookingRedirectEnabled}
                  onChange={(e) => {
                    setForm((prev) => ({
                      ...prev,
                      publicBookingRedirectEnabled: e.target.checked,
                    }))
                  }}
                  className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-primary"
                />
                <span className="text-sm font-semibold text-on-surface">
                  Redirecionar agendamento online para outro link
                </span>
              </label>

              <div className="min-w-0">
                <label htmlFor={LOCATION_FIELD_IDS.publicBookingRedirectUrl} className={labelClass}>
                  Link de agendamento externo
                  <span className="ml-1.5 text-xs font-medium text-on-surface-variant/70">
                    (cole o link de Compartilhamento / campanha)
                  </span>
                </label>
                <input
                  id={LOCATION_FIELD_IDS.publicBookingRedirectUrl}
                  type="url"
                  value={form.publicBookingRedirectUrl}
                  onChange={(e) => {
                    clearFieldError(LOCATION_FIELD_IDS.publicBookingRedirectUrl)
                    setForm((prev) => ({ ...prev, publicBookingRedirectUrl: e.target.value }))
                  }}
                  placeholder="https://…/slug/schedule?…"
                  className={inputClass}
                  aria-invalid={
                    fieldErrors[LOCATION_FIELD_IDS.publicBookingRedirectUrl] ? true : undefined
                  }
                />
                <LocationFieldError message={fieldErrors[LOCATION_FIELD_IDS.publicBookingRedirectUrl]} />
              </div>
            </fieldset>
          </section>
        </aside>
      </div>

      <LocationFormMobileActionBar
        mode={mode}
        currentStep={mobileStep}
        pending={pending}
        isLastStep={isLastMobileStep}
        onBackStep={handleMobileBack}
        onNextStep={handleMobileNext}
        onSubmit={onSubmit}
        onCancel={onCancel}
      />
      <div
        className="md:hidden h-[calc(4.25rem+env(safe-area-inset-bottom,0px))] shrink-0"
        aria-hidden
      />

      {deleteConfirmOpen && editingLoc && totalLocations > 1 && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-location-title"
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-inverse-surface/50 backdrop-blur-sm"
          onClick={e => { if (e.target === e.currentTarget) setDeleteConfirmOpen(false) }}
        >
          <div className="bg-surface-container-lowest dark:bg-surface-container-lowest rounded-2xl shadow-xl w-full max-w-md border border-outline-variant/40 overflow-hidden">
            <div className="flex items-start gap-3 p-5 border-b border-outline-variant/20">
              <span className="flex items-center justify-center w-10 h-10 rounded-xl bg-error/15 text-error shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </span>
              <div className="min-w-0 flex-1 pt-0.5">
                <h2 id="delete-location-title" className="font-bold text-on-surface dark:text-on-surface text-base">
                  Excluir unidade?
                </h2>
                <p className="mt-2 text-sm text-on-surface-variant dark:text-on-surface-variant leading-relaxed">
                  Esta ação é <strong className="text-on-surface dark:text-on-surface">irreversível</strong>.
                  A unidade <strong className="text-on-surface dark:text-on-surface">{editingLoc.name}</strong> será
                  removida permanentemente. Tem certeza?
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDeleteConfirmOpen(false)}
                disabled={pending}
                className="w-9 h-9 shrink-0 rounded-xl flex items-center justify-center text-on-surface-variant hover:bg-surface-container dark:hover:bg-surface-container transition-colors cursor-pointer disabled:opacity-50"
                aria-label="Fechar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 flex flex-col-reverse sm:flex-row gap-3 sm:justify-end">
              <button
                type="button"
                onClick={() => setDeleteConfirmOpen(false)}
                disabled={pending}
                className="w-full sm:w-auto px-4 py-3 sm:py-2.5 rounded-xl border border-outline-variant text-on-surface font-semibold text-sm hover:bg-surface-container transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  onDelete(editingLoc.id)
                  setDeleteConfirmOpen(false)
                }}
                disabled={pending}
                className="w-full sm:w-auto inline-flex justify-center items-center gap-2 px-4 py-3 sm:py-2.5 rounded-xl bg-error text-on-error font-semibold text-sm hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-50"
              >
                {pending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                {pending ? 'Excluindo…' : 'Sim, excluir'}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  )
}
