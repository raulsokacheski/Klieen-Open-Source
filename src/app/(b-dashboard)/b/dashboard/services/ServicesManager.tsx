'use client'

import {
  useActionState,
  useState,
  useEffect,
  useRef,
  forwardRef,
  useImperativeHandle,
  useTransition,
  type ChangeEvent,
} from 'react'
import { useRouter } from 'next/navigation'
import {
  saveService,
  deleteService,
  toggleService,
  type ServiceFormState,
} from '@/lib/actions/services'
import { getSignedUploadUrl } from '@/lib/actions/storage'
import {
  BUSINESS_RASTER_CONTENT_TYPE,
  BUSINESS_RASTER_EXTENSION,
  prepareBusinessRasterUpload,
} from '@/lib/storage/prepare-business-raster-upload'
import Image from 'next/image'
import {
  AlertTriangle,
  BriefcaseBusiness,
  Camera,
  CheckCircle2,
  ImagePlus,
  Loader2,
  Power,
  Save,
  Trash2,
  X,
} from 'lucide-react'
import { BModuleQuickLinks } from '@/components/dashboard/BModuleQuickLinks'
import { DashboardPageContainer } from '@/components/dashboard/DashboardPageContainer'
import { BSetupWizardStepBannerGate } from '@/components/dashboard/b-setup-wizard/BSetupWizardStepBannerGate'
import { ServicesDashboardPanel } from './ServicesDashboardPanel'
import { ServiceLocationPicker } from './ServiceLocationPicker'
import type { Location } from '@/lib/actions/locations'
import { discardUncommittedBusinessAsset } from '@/lib/storage/pending-business-asset-client'
import { toast } from '@/lib/toast'
import { ServiceFieldError } from './ServiceFieldError'
import {
  SERVICE_FIELD_IDS,
  useServiceFormErrorFeedback,
} from './service-form-error-feedback'

export interface Service {
  id: string
  name: string
  duration_min: number
  price_cents: number | null
  is_active: boolean
  image_url: string | null
  location_id: string | null
  location_ids: string[]
  is_campaign_only: boolean
  /** false = só agenda interna; some da página pública e dos links ao paciente. */
  show_on_public_page: boolean
  /** Profissionais distintos vinculados em `professional_services`. */
  professional_count: number
}

/* ── Style constants ─────────────────────────────────────────────── */

const inputClass =
  'w-full px-3 py-2.5 rounded-xl bg-surface-container-high dark:bg-surface-container-high text-on-surface dark:text-on-surface placeholder-on-surface-variant/40 dark:placeholder-on-surface-variant/40 focus:outline-none focus:ring-2 focus:ring-primary/40 focus:bg-surface-container-lowest dark:focus:bg-surface-container-lowest transition text-sm'

const labelClass =
  'block text-xs font-semibold text-on-surface-variant dark:text-on-surface-variant mb-1.5 uppercase tracking-wide'

const sectionPrimaryClass =
  'rounded-2xl border border-outline-variant/40 dark:border-outline-variant/25 bg-surface-container-low/95 dark:bg-surface-container-low/45 p-5 sm:p-6 shadow-[0_2px_12px_rgba(0,80,97,0.06)]'

/* ── Helpers ─────────────────────────────────────────────────────── */

function centsToInput(cents: number | null): string {
  if (cents === null) return ''
  return (cents / 100).toFixed(2).replace('.', ',')
}

function formatCurrencyInput(value: string): string {
  const digits = value.replace(/\D/g, '')
  if (!digits) return ''
  const cents = Number(digits)
  return (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

function currencyInputToDecimal(value: string): string {
  const digits = value.replace(/\D/g, '')
  if (!digits) return ''
  return (Number(digits) / 100).toFixed(2)
}

/* ── Service image upload ─────────────────────────────────────────── */

interface ServiceImageHandle {
  getUrl(): Promise<string | null>
}

const SERVICE_IMAGE_MAX_INPUT_BYTES = 12 * 1024 * 1024

const ServiceImageUploadField = forwardRef<
  ServiceImageHandle,
  { businessId: string; defaultUrl?: string | null }
>(function ServiceImageUploadField({ businessId, defaultUrl }, ref) {
  const [preview, setPreview] = useState<string | null>(defaultUrl ?? null)
  const [pendingFile, setPendingFile] = useState<File | null>(null)
  const [error, setError] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useImperativeHandle(ref, () => ({
    async getUrl(): Promise<string | null> {
      if (!pendingFile) return preview
      const prepared = await prepareBusinessRasterUpload(pendingFile, 'service')
      if (!prepared.ok) throw new Error(prepared.error)
      const path = `services/${businessId}/${Date.now()}.${BUSINESS_RASTER_EXTENSION}`
      const result = await getSignedUploadUrl('business-assets', path, { upsert: true })
      if ('error' in result) throw new Error(result.error)
      const res = await fetch(result.signedUrl, {
        method: 'PUT',
        body: prepared.file,
        headers: { 'Content-Type': BUSINESS_RASTER_CONTENT_TYPE },
      })
      if (!res.ok) throw new Error('Falha no envio da imagem.')
      if (preview?.startsWith('blob:')) URL.revokeObjectURL(preview)
      setPreview(result.publicUrl)
      setPendingFile(null)
      return result.publicUrl
    },
  }))

  function handleFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    if (!file.type.startsWith('image/')) { setError('Escolha um arquivo de imagem (JPG, PNG, etc.).'); return }
    if (file.size > SERVICE_IMAGE_MAX_INPUT_BYTES) { setError('Arquivo muito grande (máx 12 MB).'); return }
    setError(null)
    if (preview?.startsWith('blob:')) URL.revokeObjectURL(preview)
    setPreview(URL.createObjectURL(file))
    setPendingFile(file)
    if (inputRef.current) inputRef.current.value = ''
  }

  return (
    <div>
      <label className={labelClass}>
        Foto do serviço{' '}
        <span className="text-on-surface-variant/60 font-normal normal-case">(opcional)</span>
      </label>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <div
          className="relative w-16 h-16 rounded-2xl bg-surface-container-high dark:bg-surface-container-high overflow-hidden cursor-pointer group shrink-0"
          onClick={() => inputRef.current?.click()}
          style={{ boxShadow: '0 2px 8px rgba(0,80,97,0.10)' }}
        >
          {preview ? (
            <>
              <Image src={preview} alt="Foto do serviço" fill className="object-cover" unoptimized />
              <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                <Camera className="w-4 h-4 text-white" />
              </div>
            </>
          ) : (
            <div className="absolute inset-0 flex items-center justify-center text-on-surface-variant/50">
              <ImagePlus className="w-5 h-5" />
            </div>
          )}
        </div>
        <div className="space-y-1">
          <button type="button" onClick={() => inputRef.current?.click()}
            className="text-sm font-semibold text-primary hover:opacity-80 cursor-pointer">
            {preview ? 'Alterar foto' : 'Adicionar foto'}
          </button>
          {preview && (
            <button type="button" onClick={() => { if (preview?.startsWith('blob:')) URL.revokeObjectURL(preview); setPreview(null); setPendingFile(null) }}
              className="flex items-center gap-1 text-xs text-error hover:opacity-80 cursor-pointer">
              <X className="w-3 h-3" /> Remover
            </button>
          )}
          {pendingFile && <p className="text-xs text-on-surface-variant/60">Selecionada · será enviada ao salvar</p>}
          <p className="text-xs text-on-surface-variant/60 leading-relaxed">
            Recomendado: <strong className="text-on-surface-variant">800×800 px</strong>. JPG ou PNG. Máx. <strong className="text-on-surface-variant">1 MB</strong>.
          </p>
          {error && <p className="text-xs text-error">{error}</p>}
        </div>
        <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={handleFile} />
      </div>
    </div>
  )
})

/* ── SaveButton primário (padrão LocationFormPanel) ─────────────── */

function PrimarySubmitButton({ busy, isAdd, uploadingImage, formId }: { busy: boolean; isAdd: boolean; uploadingImage: boolean; formId?: string }) {
  const primaryGradient = { background: 'linear-gradient(135deg, #005061, #18697d)' } as const
  return (
    <button
      type="submit"
      form={formId}
      disabled={busy}
      className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold text-on-primary transition-opacity hover:opacity-90 disabled:opacity-50 cursor-pointer shadow-md"
      style={primaryGradient}
    >
      {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : (isAdd ? <CheckCircle2 className="h-4 w-4" aria-hidden /> : <Save className="h-4 w-4" aria-hidden />)}
      {busy ? (uploadingImage ? 'Enviando imagem…' : 'Salvando…') : (isAdd ? 'Criar serviço' : 'Salvar')}
    </button>
  )
}

/* ── ServiceFormPanel (edit + add) ───────────────────────────────── */

function ServiceFormPanel({
  service,
  businessId,
  locations,
  mode,
  onCancel,
  onSaved,
  onDeleted,
}: {
  service?: Service
  businessId: string
  locations: Location[]
  mode: 'add' | 'edit'
  onCancel: () => void
  onSaved: () => void
  onDeleted?: () => void
}) {
  const isAdd = mode === 'add'
  const [priceInput, setPriceInput] = useState(() =>
    isAdd ? '' : formatCurrencyInput(centsToInput(service?.price_cents ?? null))
  )
  const [priceError, setPriceError] = useState<string | null>(null)
  const [locationError, setLocationError] = useState<string | null>(null)
  const [allLocations, setAllLocations] = useState(() =>
    isAdd ? true : !(service?.location_ids?.length ?? service?.location_id)
  )
  const [selectedLocationIds, setSelectedLocationIds] = useState<string[]>(() =>
    isAdd ? [] : service?.location_ids?.length
      ? [...service.location_ids]
      : service?.location_id
        ? [service.location_id]
        : []
  )
  const [campaignOnly, setCampaignOnly] = useState(() => service?.is_campaign_only ?? false)
  const [showOnPublicPage, setShowOnPublicPage] = useState(
    () => service?.show_on_public_page !== false,
  )
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [uploadingImage, setUploadingImage] = useState(false)
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false)
  const [deletePending, setDeletePending] = useState(false)
  const [togglePending, setTogglePending] = useState(false)
  const imageRef = useRef<ServiceImageHandle>(null)
  const router = useRouter()
  const [, startTransition] = useTransition()
  const [, startDeleteTransition] = useTransition()
  const [, startToggleTransition] = useTransition()
  const [saveState, saveAction, saving] = useActionState<ServiceFormState, FormData>(saveService, undefined)
  const uncommittedImageRef = useRef<{
    saved: string | null
    uploaded: string | null
  } | null>(null)
  const lastHandledSuccessRef = useRef<ServiceFormState | undefined>(undefined)

  const serverError = saveState && 'error' in saveState ? saveState.error : null

  const { fieldErrors, generalError, clearFieldError, clearFormErrors } = useServiceFormErrorFeedback({
    serverError,
    priceError,
    locationError,
    uploadError,
  })

  useEffect(() => {
    if (saveState && 'error' in saveState) {
      const pending = uncommittedImageRef.current
      if (pending) {
        discardUncommittedBusinessAsset(pending.saved, pending.uploaded)
        uncommittedImageRef.current = null
      }
    }
    if (saveState && 'success' in saveState) {
      uncommittedImageRef.current = null
    }
  }, [saveState])

  useEffect(() => {
    if (!isAdd) {
      setPriceInput(formatCurrencyInput(centsToInput(service?.price_cents ?? null)))
      setPriceError(null)
      setAllLocations(!(service?.location_ids?.length ?? service?.location_id))
      setSelectedLocationIds(
        service?.location_ids?.length
          ? [...service.location_ids]
          : service?.location_id
            ? [service.location_id]
            : []
      )
      setCampaignOnly(service?.is_campaign_only ?? false)
      setShowOnPublicPage(service?.show_on_public_page !== false)
      setLocationError(null)
    }
  }, [service?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!saveState || !('success' in saveState)) return
    if (lastHandledSuccessRef.current === saveState) return
    lastHandledSuccessRef.current = saveState
    const nameEl = document.getElementById(SERVICE_FIELD_IDS.name) as HTMLInputElement | null
    const savedName = nameEl?.value.trim() || service?.name || 'Serviço'
    toast.success(isAdd ? 'Serviço criado!' : 'Serviço salvo!', { description: savedName })
    onSaved()
  }, [saveState, onSaved, isAdd, service?.name])

  useEffect(() => { setDeleteConfirmOpen(false) }, [service?.id])

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    clearFormErrors()
    setPriceError(null)
    setLocationError(null)
    setUploadError(null)
    const activeLocationCount = locations.filter(l => l.is_active).length
    if (activeLocationCount > 1 && !allLocations && selectedLocationIds.length === 0) {
      setLocationError('Selecione ao menos uma unidade ou marque "Todas as unidades".')
      return
    }
    setLocationError(null)
    const form = e.currentTarget
    setUploadError(null)
    setUploadingImage(true)
    let imageUrl: string | null = service?.image_url ?? null
    try {
      const result = await imageRef.current?.getUrl()
      imageUrl = result !== undefined ? result : (service?.image_url ?? null)
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Erro ao enviar imagem.')
      setUploadingImage(false)
      return
    }
    setUploadingImage(false)
    uncommittedImageRef.current = {
      saved: service?.image_url ?? null,
      uploaded: imageUrl,
    }
    const formData = new FormData(form)
    formData.set('image_url', imageUrl ?? '')
    formData.set('all_locations', allLocations ? '1' : '0')
    formData.set('campaign_only', campaignOnly ? '1' : '0')
    formData.set('show_on_public_page', showOnPublicPage ? '1' : '0')
    formData.delete('location_ids')
    for (const locId of selectedLocationIds) {
      formData.append('location_ids', locId)
    }
    startTransition(() => saveAction(formData))
  }

  const busy = saving || uploadingImage

  return (
    <div className="relative w-full min-w-0 flex flex-col py-4 md:py-6 lg:pb-10">
      {/* Header — padrão LocationFormPanel */}
      <div className="relative mb-6 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4 xl:mb-7">
        <div className="min-w-0 flex-1">
          <h3 className="text-lg sm:text-xl font-bold text-on-surface">
            {isAdd ? 'Novo serviço' : 'Editar serviço'}
          </h3>
          {isAdd ? (
            <p className="text-sm text-on-surface-variant mt-1.5 leading-relaxed max-w-prose">
              Defina nome, duração e preço. Marque uma ou mais unidades — continua um único serviço no catálogo. Use &quot;Todas as unidades&quot; quando valer para qualquer clínica.
            </p>
          ) : (
            <p className="mt-2 inline-flex max-w-full flex-wrap items-center gap-2 rounded-xl border border-primary/25 bg-primary/10 px-3 py-2 text-sm font-semibold text-primary">
              <span className="text-on-surface-variant font-medium">Editando:</span>
              <span className="truncate text-on-surface">{service?.name ?? ''}</span>
            </p>
          )}
        </div>
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 sm:pt-0.5">
          {/* type="submit" com form="service-form" submete o formulário principal abaixo */}
          <PrimarySubmitButton busy={busy} isAdd={isAdd} uploadingImage={uploadingImage} formId="service-form" />
          <button
            type="button"
            onClick={onCancel}
            aria-label="Fechar formulário"
            className="w-9 h-9 shrink-0 rounded-xl flex items-center justify-center text-on-surface-variant hover:bg-surface-container transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden />
          </button>
        </div>
      </div>

      {/* Feedback */}
      {generalError && (
        <div
          data-svc-form-error-banner
          tabIndex={-1}
          className="mb-5 text-sm bg-error-container text-on-error-container px-4 py-3 rounded-xl flex items-center gap-2"
        >
          <X className="w-4 h-4 shrink-0" /> {generalError}
        </div>
      )}

      {/* Formulário principal */}
      <form id="service-form" onSubmit={handleSubmit} key={service?.id ?? 'new'} className="space-y-6">
        {!isAdd && <input type="hidden" name="id" value={service?.id} />}

        <section className={sectionPrimaryClass}>
          <fieldset className="flex flex-col gap-5 min-w-0">
            <legend className="text-[11px] font-bold uppercase tracking-widest text-primary/90 mb-1 flex items-center gap-2">
              <span className="h-1 w-7 rounded-full bg-primary/60 shrink-0" aria-hidden />
              Dados do serviço
            </legend>

            <div>
              <label htmlFor={SERVICE_FIELD_IDS.name} className={labelClass}>Nome *</label>
              <input
                id={SERVICE_FIELD_IDS.name}
                name="name"
                type="text"
                required
                defaultValue={service?.name}
                placeholder="Ex: Consulta, Retorno, Exame…"
                className={inputClass}
                onInput={() => clearFieldError(SERVICE_FIELD_IDS.name)}
                aria-invalid={fieldErrors[SERVICE_FIELD_IDS.name] ? true : undefined}
              />
              <ServiceFieldError message={fieldErrors[SERVICE_FIELD_IDS.name]} />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor={SERVICE_FIELD_IDS.duration} className={labelClass}>Duração (min) *</label>
                <div className="relative">
                  <BriefcaseBusiness className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-on-surface-variant/50" aria-hidden />
                  <input
                    id={SERVICE_FIELD_IDS.duration}
                    name="duration_min"
                    type="number"
                    required
                    min={5}
                    step={5}
                    defaultValue={service?.duration_min ?? 30}
                    className={inputClass + ' pl-9'}
                    onInput={() => clearFieldError(SERVICE_FIELD_IDS.duration)}
                    aria-invalid={fieldErrors[SERVICE_FIELD_IDS.duration] ? true : undefined}
                  />
                </div>
                <p className="mt-1.5 text-[11px] text-on-surface-variant">
                  De 5 em 5 minutos. Ex.: 5, 15, 20 ou 25.
                </p>
                <ServiceFieldError message={fieldErrors[SERVICE_FIELD_IDS.duration]} />
              </div>
              <div>
                <label htmlFor={SERVICE_FIELD_IDS.price} className={labelClass}>Preço</label>
                <input type="hidden" name="price" value={currencyInputToDecimal(priceInput)} />
                <input
                  id={SERVICE_FIELD_IDS.price}
                  type="text"
                  inputMode="numeric"
                  value={priceInput}
                  onChange={e => {
                    setPriceInput(formatCurrencyInput(e.target.value))
                    setPriceError(null)
                    clearFieldError(SERVICE_FIELD_IDS.price)
                  }}
                  placeholder="Opcional"
                  className={inputClass + (fieldErrors[SERVICE_FIELD_IDS.price] ? ' ring-2 ring-error/60' : '')}
                  aria-invalid={fieldErrors[SERVICE_FIELD_IDS.price] ? true : undefined}
                />
                <p className="mt-1.5 text-[11px] text-on-surface-variant">
                  Deixe em branco para não exibir valor (sob consulta).
                </p>
                <ServiceFieldError message={fieldErrors[SERVICE_FIELD_IDS.price]} />
              </div>
            </div>

            {locations.filter(l => l.is_active).length > 1 ? (
              <div id={SERVICE_FIELD_IDS.locations}>
                <label className={labelClass}>Unidades</label>
                <ServiceLocationPicker
                  locations={locations}
                  allLocations={allLocations}
                  selectedIds={selectedLocationIds}
                  onAllLocationsChange={setAllLocations}
                  onSelectedIdsChange={ids => {
                    setSelectedLocationIds(ids)
                    setLocationError(null)
                    clearFieldError(SERVICE_FIELD_IDS.locations)
                  }}
                  disabled={busy}
                  showValidation={Boolean(fieldErrors[SERVICE_FIELD_IDS.locations] || locationError)}
                />
                <ServiceFieldError message={fieldErrors[SERVICE_FIELD_IDS.locations] || locationError} />
                {!fieldErrors[SERVICE_FIELD_IDS.locations] && !locationError ? (
                  <p className="mt-1.5 text-xs text-on-surface-variant leading-relaxed">
                    {isAdd
                      ? 'Um serviço no catálogo pode estar em várias unidades ao mesmo tempo.'
                      : 'Altere as unidades vinculadas sem duplicar o serviço na lista.'}
                  </p>
                ) : null}
              </div>
            ) : null}

            <div className="rounded-xl border border-outline-variant/40 bg-surface-container-low/60 px-4 py-3.5">
              <label className="flex cursor-pointer items-start gap-3">
                <input
                  type="checkbox"
                  name="hide_from_public_page"
                  checked={!showOnPublicPage}
                  onChange={(e) => {
                    const hide = e.target.checked
                    setShowOnPublicPage(!hide)
                    if (hide) setCampaignOnly(false)
                  }}
                  className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer rounded border-outline-variant text-primary focus:ring-primary/40"
                />
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-on-surface">
                    Não exibir no link de agendamento
                  </span>
                  <span className="mt-1 block text-xs leading-relaxed text-on-surface-variant">
                    O serviço continua na agenda do consultório. Pacientes não veem na página
                    pública nem em links enviados, inclusive de campanha.
                  </span>
                </span>
              </label>
            </div>

            <div className="rounded-xl border border-outline-variant/40 bg-surface-container-low/60 px-4 py-3.5">
              <label className={`flex items-start gap-3 ${showOnPublicPage ? 'cursor-pointer' : 'cursor-not-allowed opacity-60'}`}>
                <input
                  type="checkbox"
                  name="campaign_only"
                  checked={campaignOnly}
                  disabled={!showOnPublicPage}
                  onChange={(e) => setCampaignOnly(e.target.checked)}
                  value="1"
                  className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer rounded border-outline-variant text-primary focus:ring-primary/40 disabled:cursor-not-allowed"
                />
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-on-surface">
                    Exclusivo para link de campanha
                  </span>
                  <span className="mt-1 block text-xs leading-relaxed text-on-surface-variant">
                    Não aparece no agendamento normal nem precisa estar vinculado ao profissional.
                    Use para preços promocionais em links de campanha.
                  </span>
                </span>
              </label>
            </div>

            <div id={SERVICE_FIELD_IDS.image} data-svc-form-image>
              <ServiceImageUploadField
                ref={imageRef}
                businessId={businessId}
                defaultUrl={service?.image_url}
              />
              <ServiceFieldError message={fieldErrors[SERVICE_FIELD_IDS.image]} />
            </div>
          </fieldset>
        </section>

        {/* Footer: salvar / cancelar — padrão LocationFormPanel */}
        <div className="pt-6 mt-2 border-t border-outline-variant/25 dark:border-outline-variant/20">
          <p className="text-xs font-semibold text-on-surface mb-2">
            {isAdd ? 'Criar serviço' : 'Publicar alterações'}
          </p>
          <div className="flex flex-row flex-wrap items-center gap-3">
            <PrimarySubmitButton busy={busy} isAdd={isAdd} uploadingImage={uploadingImage} formId="service-form" />
            <button
              type="button"
              onClick={onCancel}
              className="inline-flex shrink-0 items-center justify-center rounded-xl border border-outline-variant/55 px-4 py-2.5 text-sm font-medium text-on-surface-variant hover:bg-surface-container transition-colors cursor-pointer"
            >
              {isAdd ? 'Cancelar' : 'Voltar'}
            </button>
          </div>
        </div>
      </form>

      {!isAdd && service ? (
        <div className="rounded-xl border border-outline-variant/25 bg-surface-container-lowest/80 dark:bg-surface-container-lowest/35 p-4 sm:p-5">
          <p className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant/85 mb-3">
            Gestão do serviço
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={togglePending}
              onClick={() => {
                startToggleTransition(async () => {
                  setTogglePending(true)
                  const fd = new FormData()
                  fd.set('id', service.id)
                  fd.set('is_active', String(service.is_active))
                  const res = await toggleService(fd)
                  setTogglePending(false)
                  if ('error' in res) {
                    toast.error(res.error)
                    return
                  }
                  const nextActive = !service.is_active
                  toast.success(
                    nextActive ? 'Serviço ativado' : 'Serviço desativado',
                    { description: service.name },
                  )
                  router.refresh()
                })
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2.5 sm:py-1.5 text-xs font-semibold cursor-pointer transition-colors disabled:opacity-50 ${
                service.is_active
                  ? 'border-outline-variant/40 text-on-surface-variant hover:border-error/30 hover:text-error hover:bg-error/5'
                  : 'border-primary/30 text-primary hover:bg-primary/8'
              }`}
            >
              <Power className="h-3.5 w-3.5 shrink-0" />
              {togglePending ? 'Salvando…' : service.is_active ? 'Desativar serviço' : 'Ativar serviço'}
            </button>
            <button
              type="button"
              onClick={() => setDeleteConfirmOpen(true)}
              disabled={deletePending}
              className="inline-flex items-center gap-1.5 rounded-xl border border-outline-variant/25 px-3 py-2.5 sm:py-1.5 text-xs font-semibold text-error/80 hover:bg-error/8 hover:text-error disabled:opacity-50 cursor-pointer transition-colors"
            >
              <Trash2 className="h-3.5 w-3.5 shrink-0" />
              Excluir permanentemente
            </button>
          </div>
        </div>
      ) : null}

      {/* Modal excluir */}
      {deleteConfirmOpen && service && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-service-title"
          className="fixed inset-0 z-[100] flex items-center justify-center bg-inverse-surface/50 p-4 backdrop-blur-sm"
          onClick={e => { if (e.target === e.currentTarget && !deletePending) setDeleteConfirmOpen(false) }}
        >
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-outline-variant/40 bg-surface-container-lowest shadow-xl dark:bg-surface-container-lowest">
            <div className="flex items-start gap-3 border-b border-outline-variant/20 p-5">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-error/15 text-error">
                <AlertTriangle className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1 pt-0.5">
                <h2 id="delete-service-title" className="text-base font-bold text-on-surface">Excluir serviço?</h2>
                <p className="mt-2 text-sm leading-relaxed text-on-surface-variant">
                  Esta ação é <strong className="text-on-surface">irreversível</strong>. O serviço{' '}
                  <strong className="text-on-surface">{service.name}</strong> será removido da agenda pública.
                </p>
              </div>
              <button type="button" onClick={() => setDeleteConfirmOpen(false)} disabled={deletePending}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-on-surface-variant hover:bg-surface-container disabled:opacity-50 cursor-pointer" aria-label="Fechar">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex flex-col-reverse gap-3 p-5 sm:flex-row sm:justify-end">
              <button type="button" onClick={() => setDeleteConfirmOpen(false)} disabled={deletePending}
                className="w-full sm:w-auto rounded-xl border border-outline-variant px-4 py-3 sm:py-2.5 text-sm font-semibold text-on-surface hover:bg-surface-container disabled:opacity-50 cursor-pointer">
                Cancelar
              </button>
              <button type="button" disabled={deletePending}
                onClick={() => {
                  setDeletePending(true)
                  startDeleteTransition(async () => {
                    const fd = new FormData()
                    fd.set('id', service.id)
                    const res = await deleteService(fd)
                    setDeletePending(false)
                    setDeleteConfirmOpen(false)
                    if ('error' in res) {
                      toast.error(res.error)
                      return
                    }
                    toast.success('Serviço excluído', { description: service.name })
                    onDeleted?.()
                  })
                }}
                className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-error px-4 py-3 sm:py-2.5 text-sm font-semibold text-on-error hover:opacity-90 disabled:opacity-50 cursor-pointer">
                {deletePending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                {deletePending ? 'Excluindo…' : 'Sim, excluir'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

/* ── Main orchestrator ────────────────────────────────────────────── */

type Mode = 'idle' | 'add' | 'edit'

export function ServicesManager({
  services,
  businessId,
  locations,
}: {
  services: Service[]
  businessId: string
  locations: Location[]
}) {
  const router = useRouter()
  const [mode, setMode] = useState<Mode>('idle')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  const [dashDeactivateService, setDashDeactivateService] = useState<Service | null>(null)
  const [dashDeleteService, setDashDeleteService] = useState<Service | null>(null)

  const activeCount = services.filter(s => s.is_active).length
  const isFormOpen = mode === 'add' || mode === 'edit'
  const editingService = services.find(s => s.id === editingId) ?? null

  useEffect(() => {
    if (mode === 'edit' && !editingService) {
      setMode('idle')
      setEditingId(null)
    }
  }, [services, mode, editingService])

  const openAdd = () => { setMode('add'); setEditingId(null) }
  const openEdit = (s: Service) => { setMode('edit'); setEditingId(s.id) }
  const cancel = () => { setMode('idle'); setEditingId(null) }

  const handleToggleActive = (id: string, currentActive: boolean) => {
    const svc = services.find(s => s.id === id)
    startTransition(async () => {
      const fd = new FormData()
      fd.set('id', id)
      fd.set('is_active', String(currentActive))
      const res = await toggleService(fd)
      if ('error' in res) {
        toast.error(res.error)
        return
      }
      router.refresh()
      const nextActive = !currentActive
      toast.success(
        nextActive ? 'Serviço ativado' : 'Serviço desativado',
        { description: svc?.name },
      )
    })
  }

  const handleDelete = (id: string) => {
    const svc = services.find(s => s.id === id)
    startTransition(async () => {
      const fd = new FormData()
      fd.set('id', id)
      const res = await deleteService(fd)
      if ('error' in res) {
        toast.error(res.error)
        return
      }
      router.refresh()
      toast.success('Serviço excluído', { description: svc?.name })
      if (editingId === id) cancel()
    })
  }

  return (
    <>
      <DashboardPageContainer className="min-w-0 gap-5">
        <BSetupWizardStepBannerGate />
        {/* Dashboard quando idle */}
        {!isFormOpen && (
          <ServicesDashboardPanel
            services={services}
            locations={locations}
            activeCount={activeCount}
            pending={pending}
            pageTitle="Serviços"
            pageDescription="Cadastre os serviços oferecidos pela clínica. A duração de cada serviço define os blocos disponíveis na agenda."
            onAdd={openAdd}
            onEdit={openEdit}
            onRequestDeactivate={s => setDashDeactivateService(s)}
            onRequestDelete={s => setDashDeleteService(s)}
            onActivate={id => handleToggleActive(id, false)}
          />
        )}

        {/* Formulário (add ou edit) */}
        {isFormOpen && (
          <ServiceFormPanel
            key={`${mode}-${editingId ?? 'new'}`}
            mode={mode === 'add' ? 'add' : 'edit'}
            service={editingService ?? undefined}
            businessId={businessId}
            locations={locations}
            onCancel={cancel}
            onSaved={() => { router.refresh(); cancel() }}
            onDeleted={() => { router.refresh(); cancel() }}
          />
        )}

        {!isFormOpen && <BModuleQuickLinks context="services" />}
      </DashboardPageContainer>

      {/* Modal: desativar do dashboard */}
      {dashDeactivateService && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="dash-deactivate-service-title"
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-inverse-surface/50 backdrop-blur-sm"
          onClick={e => { if (e.target === e.currentTarget) setDashDeactivateService(null) }}
        >
          <div className="bg-surface-container-lowest dark:bg-surface-container-lowest rounded-2xl shadow-xl w-full max-w-md border border-outline-variant/40 overflow-hidden">
            <div className="flex items-start gap-3 p-5 border-b border-outline-variant/20">
              <span className="flex items-center justify-center w-10 h-10 rounded-xl bg-secondary-container shrink-0 text-on-secondary-container">
                <AlertTriangle className="w-5 h-5" aria-hidden />
              </span>
              <div className="min-w-0 flex-1 pt-0.5">
                <h2 id="dash-deactivate-service-title" className="font-bold text-on-surface text-base">Desativar serviço?</h2>
                <p className="mt-2 text-sm text-on-surface-variant leading-relaxed">
                  O serviço <strong className="text-on-surface">{dashDeactivateService.name}</strong> deixará de aparecer na agenda.{' '}
                  Os dados permanecem — você pode <strong className="text-on-surface">reativar quando quiser</strong>.
                </p>
              </div>
              <button type="button" onClick={() => setDashDeactivateService(null)} disabled={pending}
                className="w-9 h-9 shrink-0 rounded-xl flex items-center justify-center text-on-surface-variant hover:bg-surface-container transition-colors cursor-pointer disabled:opacity-50" aria-label="Fechar">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 flex flex-col-reverse sm:flex-row gap-3 sm:justify-end">
              <button type="button" onClick={() => setDashDeactivateService(null)} disabled={pending}
                className="w-full sm:w-auto px-4 py-3 sm:py-2.5 rounded-xl border border-outline-variant text-on-surface font-semibold text-sm hover:bg-surface-container transition-colors cursor-pointer disabled:opacity-50">
                Cancelar
              </button>
              <button type="button" disabled={pending}
                onClick={() => {
                  handleToggleActive(dashDeactivateService.id, dashDeactivateService.is_active)
                  setDashDeactivateService(null)
                }}
                className="w-full sm:w-auto inline-flex justify-center items-center gap-2 px-4 py-3 sm:py-2.5 rounded-xl bg-primary text-on-primary font-semibold text-sm hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-50">
                {pending ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                {pending ? 'Aplicando…' : 'Sim, desativar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: excluir do dashboard */}
      {dashDeleteService && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="dash-delete-service-title"
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-inverse-surface/50 backdrop-blur-sm"
          onClick={e => { if (e.target === e.currentTarget) setDashDeleteService(null) }}
        >
          <div className="bg-surface-container-lowest dark:bg-surface-container-lowest rounded-2xl shadow-xl w-full max-w-md border border-outline-variant/40 overflow-hidden">
            <div className="flex items-start gap-3 p-5 border-b border-outline-variant/20">
              <span className="flex items-center justify-center w-10 h-10 rounded-xl bg-error/15 text-error shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </span>
              <div className="min-w-0 flex-1 pt-0.5">
                <h2 id="dash-delete-service-title" className="font-bold text-on-surface text-base">Excluir serviço permanentemente?</h2>
                <p className="mt-2 text-sm text-on-surface-variant leading-relaxed">
                  Esta ação é <strong className="text-on-surface">irreversível</strong>. O serviço{' '}
                  <strong className="text-on-surface">{dashDeleteService.name}</strong> será removido da agenda pública.
                </p>
              </div>
              <button type="button" onClick={() => setDashDeleteService(null)} disabled={pending}
                className="w-9 h-9 shrink-0 rounded-xl flex items-center justify-center text-on-surface-variant hover:bg-surface-container transition-colors cursor-pointer disabled:opacity-50" aria-label="Fechar">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 flex flex-col-reverse sm:flex-row gap-3 sm:justify-end">
              <button type="button" onClick={() => setDashDeleteService(null)} disabled={pending}
                className="w-full sm:w-auto px-4 py-3 sm:py-2.5 rounded-xl border border-outline-variant text-on-surface font-semibold text-sm hover:bg-surface-container transition-colors cursor-pointer disabled:opacity-50">
                Cancelar
              </button>
              <button type="button" disabled={pending}
                onClick={() => {
                  handleDelete(dashDeleteService.id)
                  setDashDeleteService(null)
                }}
                className="w-full sm:w-auto inline-flex justify-center items-center gap-2 px-4 py-3 sm:py-2.5 rounded-xl bg-error text-on-error font-semibold text-sm hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-50">
                {pending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                {pending ? 'Excluindo…' : 'Sim, excluir'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
