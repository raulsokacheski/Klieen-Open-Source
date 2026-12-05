'use client'

import { useRouter, useSearchParams } from 'next/navigation'
import {
  useActionState, useState, useEffect, useMemo, useRef, forwardRef,
  useImperativeHandle,   useTransition, startTransition, type ChangeEvent, type ReactNode,
} from 'react'
import {
  saveProfessional,
  deleteProfessionalById,
  toggleProfessionalById,
  toggleProfessionalPublicVisibilityById,
  sendProfessionalInvite,
  cancelProfessionalInvite,
  checkProfessionalInviteEmail,
  createTempProfessionalAndInvite,
  unlinkProfessionalAccount,
  type SecretariadoTemplate,
  type ProfessionalFormState,
  type ProfessionalData,
  type InviteEmailCheckResult,
  type TempProfessionalInviteState,
  type ArchivedProfessionalSummary,
} from '@/lib/actions/professionals'
import { getSignedUploadUrl } from '@/lib/actions/storage'
import { discardUncommittedBusinessAssets } from '@/lib/storage/pending-business-asset-client'
import { isLandingRasterFile } from '@/lib/compressImage'
import {
  BUSINESS_RASTER_CONTENT_TYPE,
  BUSINESS_RASTER_EXTENSION,
  prepareBusinessRasterUpload,
} from '@/lib/storage/prepare-business-raster-upload'
import {
  isSecretariadoProfessionalType,
  SECRETARIADO_LABEL,
  SECRETARIADO_SHORT_DESCRIPTION,
} from '@/lib/professional-type'
import { formatBrazilPhoneInput } from '@/lib/phone/format-brazil-phone-input'
import { PublicDescriptionPatientField } from './PublicDescriptionPatientField'
import { ProfessionalWhatsAppSettings } from './ProfessionalWhatsAppSettings'
import { ProfessionalFormIdentitySection } from './ProfessionalFormIdentitySection'
import { ProfessionalSocialLinksSection } from './ProfessionalSocialLinksSection'
import {
  SecretariadoLocationPicker,
  type SecretariadoLocationOption,
} from './SecretariadoLocationPicker'
import type { SecretariadoModuleOverrides } from '@/lib/secretariado/permissions'
import { gestaoSecretariadoProfilePath } from '@/lib/secretariado/gestao-routes'
import { toast } from '@/lib/toast'
import { BModuleQuickLinks } from '@/components/dashboard/BModuleQuickLinks'
import { BListPageLayout, BListPageHero } from '@/components/dashboard/BListPageLayout'
import { DashboardPageContainer } from '@/components/dashboard/DashboardPageContainer'
import { BSetupWizardStepBannerGate } from '@/components/dashboard/b-setup-wizard/BSetupWizardStepBannerGate'
import { ProfessionalSetupStatusChips } from '@/components/dashboard/professionals/ProfessionalSetupStatusChips'
import { ListViewModeToggle } from '@/components/dashboard/ListViewModeToggle'
import { usePersistedViewMode } from '@/hooks/usePersistedViewMode'
import { PlanLimitUsageBar } from '@/components/plans/PlanLimitUsageBar'
import { PlanScaleLimitDialog } from '@/components/plans/PlanScaleLimitDialog'
import { SidebarPlanTierHint } from '@/components/plans/SidebarPlanTierHint'
import { useDashboardPlan } from '@/components/plans/PlanCapabilitiesContext'
import {
  canAddPlanResource,
  getPlanAddBlockedDialogTitle,
  getPlanAddBlockedMessage,
} from '@/lib/plans/plan-limit-ui'
import type { PlanResourceAddGate } from '@/lib/plans/types'

const PROFESSIONALS_VIEW_STORAGE_KEY = 'klieen:b-dashboard:professionals-view'
import {
  fieldHintClass,
  fieldLabelClass,
  inputClass,
  mobileFormScrollPaddingClass,
  primarySaveButtonClass,
  sectionLegendBarClass,
  sectionLegendClass,
  sectionPrimaryClass,
  sectionSecondaryClass,
} from './professional-form-shared'
import { useProfessionalFormErrorFeedback } from './scroll-to-professional-form-error'
import { ProfessionalFieldError } from './ProfessionalFieldError'
import { LandingLogoImage } from '@/app/[slug]/landing/LandingLogo'
import type { LandingLogoLayout } from '@/lib/landing-types'
import {
  inferLogoLayoutFromDimensions,
  normalizeLogoLayout,
  readImageFileDimensions,
} from '@/lib/logo-layout'
import Image from 'next/image'
import Link from 'next/link'
import {
  Plus, Trash2, Loader2, UserCircle2, X, Power, Camera,
  Save, Check, CheckCircle2, Link2, Unlink,
  Send, CalendarClock, AlertTriangle, ArrowLeft,
  Calendar, ClipboardList, ImageIcon, Phone, Lock,
  Archive, Users, Shield, Eye, EyeOff,
} from 'lucide-react'

export interface Professional {
  id: string
  name: string
  profession: string | null
  professional_registry: string | null
  practice_areas: string[]
  specialty: string | null
  avatar_url: string | null
  logo_url: string | null
  logo_layout: LandingLogoLayout
  /** Texto opcional na página pública de agendamento (modal Ver perfil). */
  public_description: string | null
  instagram: string | null
  facebook: string | null
  linkedin: string | null
  is_active: boolean
  /** false = usa o sistema, mas não aparece na página pública. */
  show_on_public_page: boolean
  linked_user_email: string | null
  linked_user_id: string | null
  /** Telefone interno (somente painel; não aparece na página pública). */
  phone: string | null
  /** Telefone opcional no cabeçalho de receita/documentos clínicos. */
  prescription_phone: string | null
  /** Trava geral off = WhatsApp transacional/automático ativo. Manual sempre permitido. */
  booking_notifications_enabled: boolean
  advance_reminders_enabled: boolean
  agenda_preview_enabled: boolean
  pendingInvite: { id: string; invited_email: string } | null
  invite: null
  professional_type?: string | null
  temp_access_expires_at?: string | null
  agenda_location_ids?: string[]
  secretariado_template?: SecretariadoTemplate
  secretariado_module_overrides?: SecretariadoModuleOverrides
}

export type { ProfessionalData }

function PrimarySaveButton({
  formId,
  disabled,
  busy,
  label,
  icon,
  className,
}: {
  formId: string
  disabled?: boolean
  busy?: boolean
  label: string
  icon?: 'save' | 'create' | 'send'
  className?: string
}) {
  const Icon = icon === 'create' ? CheckCircle2 : icon === 'send' ? Send : Save
  return (
    <button
      type="submit"
      form={formId}
      disabled={disabled || busy}
      className={`${primarySaveButtonClass}${className ? ` ${className}` : ''}`}
    >
      {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Icon className="h-4 w-4" aria-hidden />}
      {label}
    </button>
  )
}

function FormSectionLegend({ children }: { children: React.ReactNode }) {
  return (
    <legend className={sectionLegendClass}>
      <span className={sectionLegendBarClass} aria-hidden />
      {children}
    </legend>
  )
}

function getProfessionalAvatarUrl(professional: { avatar_url: string | null }): string | null {
  const url = professional.avatar_url?.trim()
  return url || null
}

function getProfessionalLogoUrl(professional: { logo_url: string | null }): string | null {
  const url = professional.logo_url?.trim()
  return url || null
}

/**
 * Exige os dois campos iguais quando `requirePair` (campo de confirmação visível após verificação).
 * Com `requirePair` falso, não bloqueia o envio (convite não é enviado até a verificação terminar).
 */
function validateInviteEmailPair(primary: string, confirm: string, requirePair: boolean): string | null {
  if (!requirePair) return null
  const a = primary.trim()
  const b = confirm.trim()
  if (!a && !b) return null
  if (!a || !b) return 'Preencha o e-mail e a confirmação.'
  if (a.toLowerCase() !== b.toLowerCase()) return 'Os e-mails não coincidem.'
  return null
}

/** E-mail com domínio mínimo (evita chamada ao servidor a cada tecla). */
function looksCompleteEmailForCheck(raw: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw.trim())
}

/**
 * Mostra o campo de confirmação só depois que a verificação no servidor terminar com sucesso
 * (`ok`): e-mail apto a receber convite. Assim o usuário digita de novo o mesmo e-mail antes de enviar.
 */
function showInviteEmailConfirmAfterCheck(
  value: string,
  checking: boolean,
  result: InviteEmailCheckResult | null
): boolean {
  if (!looksCompleteEmailForCheck(value)) return false
  if (checking) return false
  return result !== null && result.status === 'ok'
}

function useDebouncedInviteEmailCheck(professionalId: string | null, debounceMs = 450) {
  const [value, setValue] = useState('')
  const [result, setResult] = useState<InviteEmailCheckResult | null>(null)
  const [checking, setChecking] = useState(false)

  useEffect(() => {
    const t = value.trim()
    if (!t) return
    if (!looksCompleteEmailForCheck(value)) return

    let cancelled = false
    startTransition(() => setChecking(true))
    const timer = setTimeout(() => {
      void (async () => {
        const r = await checkProfessionalInviteEmail(value, professionalId)
        if (cancelled) return
        startTransition(() => {
          setChecking(false)
          setResult(r)
        })
      })()
    }, debounceMs)
    return () => {
      clearTimeout(timer)
      cancelled = true
      startTransition(() => setChecking(false))
    }
  }, [value, professionalId, debounceMs])

  const displayResult = useMemo((): InviteEmailCheckResult | null => {
    const t = value.trim()
    if (!t) return null
    if (!looksCompleteEmailForCheck(value)) return { status: 'typing' }
    if (checking) return null
    return result
  }, [value, result, checking])

  return { value, setValue, result: displayResult, checking }
}

function InviteEmailStatusLine({
  result,
  checking,
}: {
  result: InviteEmailCheckResult | null
  checking: boolean
}) {
  if (checking) {
    return (
      <p className="text-xs text-on-surface-variant/80 dark:text-on-surface-variant/80 mt-1.5 flex items-center gap-1.5">
        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden />
        Verificando e-mail…
      </p>
    )
  }
  if (!result || result.status === 'empty') return null
  if (result.status === 'typing') {
    return (
      <p className="text-xs text-on-surface-variant/70 dark:text-on-surface-variant/70 mt-1.5">
        Continue digitando um e-mail válido (com domínio).
      </p>
    )
  }
  if (result.status === 'invalid') {
    return <p className="text-xs text-error dark:text-error mt-1.5">E-mail inválido.</p>
  }
  if (result.status === 'blocked') {
    return <p className="text-xs text-error dark:text-error mt-1.5">{result.message}</p>
  }
  return (
    <p
      className={`text-xs mt-1.5 ${
        result.hasAccount
          ? 'text-secondary dark:text-secondary'
          : 'text-on-surface-variant dark:text-on-surface-variant'
      }`}
    >
      {result.message}
    </p>
  )
}

// Avatar upload

interface AvatarUploadHandle {
  getUrl(): Promise<string | null>
}

const AvatarUploadField = forwardRef<
  AvatarUploadHandle,
  { businessId: string; defaultUrl?: string | null }
>(function AvatarUploadField({ businessId, defaultUrl }, ref) {
  const [preview, setPreview] = useState<string | null>(defaultUrl ?? null)
  const [pendingFile, setPendingFile] = useState<File | null>(null)
  const [error, setError] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useImperativeHandle(ref, () => ({
    async getUrl(): Promise<string | null> {
      if (!pendingFile) return preview
      const prepared = await prepareBusinessRasterUpload(pendingFile, 'avatar')
      if (!prepared.ok) throw new Error(prepared.error)
      const path = `professionals/${businessId}/${Date.now()}.${BUSINESS_RASTER_EXTENSION}`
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
    if (!isLandingRasterFile(file)) {
      setError('Envie a foto em JPG, PNG ou WebP.')
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Arquivo muito grande (máx 5MB).')
      return
    }
    setError(null)
    if (preview?.startsWith('blob:')) URL.revokeObjectURL(preview)
    setPreview(URL.createObjectURL(file))
    setPendingFile(file)
    if (inputRef.current) inputRef.current.value = ''
  }

  return (
    <div>
      <label className={fieldLabelClass}>
        Foto do profissional
        <span className="ml-1.5 text-xs font-medium text-on-surface-variant/70">(opcional)</span>
      </label>
      <div className="flex flex-col sm:flex-row sm:items-center gap-4">
        <div
          className="relative w-16 h-16 rounded-2xl bg-surface-container-high dark:bg-surface-container-high overflow-hidden cursor-pointer group shrink-0"
          onClick={() => inputRef.current?.click()}
          style={{ boxShadow: '0 2px 8px rgba(0,80,97,0.10)' }}
        >
          {preview ? (
            <>
              <Image src={preview} alt="Foto" fill className="object-cover" unoptimized />
              <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                <Camera className="w-4 h-4 text-white" />
              </div>
            </>
          ) : (
            <div className="absolute inset-0 flex items-center justify-center text-on-surface-variant/50 dark:text-on-surface-variant/50">
              <Camera className="w-5 h-5" />
            </div>
          )}
        </div>
        <div className="space-y-1">
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="text-sm font-semibold text-primary dark:text-primary hover:opacity-80 cursor-pointer"
          >
            {preview ? 'Alterar foto' : 'Adicionar foto'}
          </button>
          {pendingFile && (
            <p className="text-xs text-on-surface-variant/60 dark:text-on-surface-variant/60">
              Selecionada · será enviada ao salvar
            </p>
          )}
          {preview && (
            <button
              type="button"
              onClick={() => { setPreview(null); setPendingFile(null) }}
              className="flex items-center gap-1 text-xs text-error dark:text-error hover:opacity-80 cursor-pointer"
            >
              <X className="w-3 h-3" /> Remover
            </button>
          )}
          <p className="text-xs text-on-surface-variant/60 dark:text-on-surface-variant/60">JPG, PNG ou WebP · máx 5MB</p>
          {error && <p className="text-xs text-error dark:text-error">{error}</p>}
        </div>
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
          className="hidden"
          onChange={handleFile}
        />
      </div>
    </div>
  )
})

interface ProfessionalLogoUploadHandle {
  getLogo(): Promise<{ url: string | null; layout: LandingLogoLayout }>
}

function parseProfessionalLogoFile(file: File) {
  const ext = file.name.split('.').pop()?.toLowerCase()
  const isSvg = file.type === 'image/svg+xml' || ext === 'svg'
  const isPng = file.type === 'image/png' || ext === 'png'
  const isWebp = file.type === 'image/webp' || ext === 'webp'
  const isJpg =
    file.type === 'image/jpeg' ||
    file.type === 'image/jpg' ||
    ext === 'jpg' ||
    ext === 'jpeg'
  return { isSvg, isPng, isWebp, isJpg, ok: isSvg || isPng || isWebp || isJpg }
}

const ProfessionalLogoUploadField = forwardRef<
  ProfessionalLogoUploadHandle,
  { businessId: string; defaultUrl?: string | null; defaultLayout?: LandingLogoLayout }
>(function ProfessionalLogoUploadField({ businessId, defaultUrl, defaultLayout = 'square' }, ref) {
  const [url, setUrl] = useState(defaultUrl?.trim() ?? '')
  const [layout, setLayout] = useState<LandingLogoLayout>(normalizeLogoLayout(defaultLayout))
  const [pendingFile, setPendingFile] = useState<File | null>(null)
  const [blobPreview, setBlobPreview] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useImperativeHandle(ref, () => ({
    async getLogo(): Promise<{ url: string | null; layout: LandingLogoLayout }> {
      if (!pendingFile) {
        return { url: url.trim() || null, layout }
      }

      const { isSvg, ok } = parseProfessionalLogoFile(pendingFile)
      if (!ok) {
        throw new Error('Envie logo em PNG, SVG, JPG ou WebP.')
      }

      if (isSvg) {
        if (pendingFile.size > 4 * 1024 * 1024) {
          throw new Error('SVG muito grande (máx. 4MB).')
        }
        const path = `professionals/${businessId}/logo-${Date.now()}.svg`
        const result = await getSignedUploadUrl('business-assets', path, { upsert: true })
        if ('error' in result) throw new Error(result.error)
        const res = await fetch(result.signedUrl, {
          method: 'PUT',
          body: await pendingFile.text(),
          headers: { 'Content-Type': 'image/svg+xml' },
        })
        if (!res.ok) throw new Error('Falha no envio do logo.')
        setUrl(result.publicUrl)
        setPendingFile(null)
        return { url: result.publicUrl, layout }
      }

      const prepared = await prepareBusinessRasterUpload(pendingFile, 'logo')
      if (!prepared.ok) throw new Error(prepared.error)

      const path = `professionals/${businessId}/logo-${Date.now()}.${BUSINESS_RASTER_EXTENSION}`
      const result = await getSignedUploadUrl('business-assets', path, { upsert: true })
      if ('error' in result) throw new Error(result.error)

      const res = await fetch(result.signedUrl, {
        method: 'PUT',
        body: prepared.file,
        headers: { 'Content-Type': BUSINESS_RASTER_CONTENT_TYPE },
      })
      if (!res.ok) throw new Error('Falha no envio do logo.')

      setUrl(result.publicUrl)
      setPendingFile(null)
      return { url: result.publicUrl, layout }
    },
  }))

  async function handleFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return

    const { isSvg, ok } = parseProfessionalLogoFile(file)
    if (!ok) {
      setError('Envie logo em PNG, SVG, JPG ou WebP.')
      return
    }

    setError(null)
    if (blobPreview?.startsWith('blob:')) URL.revokeObjectURL(blobPreview)
    setPendingFile(file)
    setBlobPreview(URL.createObjectURL(file))

    if (isSvg) {
      setLayout('horizontal')
    } else {
      try {
        const dims = await readImageFileDimensions(file)
        setLayout(inferLogoLayoutFromDimensions(dims.width, dims.height))
      } catch {
        setLayout('square')
      }
    }

    if (inputRef.current) inputRef.current.value = ''
  }

  const previewUrl = blobPreview ?? (url.trim() || null)

  return (
    <div>
      <label className={fieldLabelClass}>
        Logo / marca
        <span className="ml-1.5 text-xs font-medium text-on-surface-variant/70">(opcional)</span>
      </label>
      <p className="mb-2 text-xs leading-relaxed text-on-surface-variant/80">
        Marca do profissional (distinta da foto). Aparece no card da equipe. PNG, SVG, JPG ou WebP.
      </p>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
        <div
          className={[
            'relative flex shrink-0 items-center justify-center overflow-hidden rounded-xl border border-outline-variant/30 bg-white',
            layout === 'horizontal' ? 'h-20 w-full max-w-md px-4 py-2' : 'h-24 w-24 px-3 py-2',
          ].join(' ')}
        >
          <div className="relative flex h-full w-full min-h-0 items-center justify-center">
            {previewUrl ? (
              <LandingLogoImage
                src={previewUrl}
                alt="Prévia do logo"
                layout={layout}
                variant="card"
              />
            ) : (
              <div className="flex flex-col items-center justify-center gap-1.5 px-3 text-center text-on-surface-variant">
                <ImageIcon className="h-7 w-7 opacity-50" aria-hidden />
                <span className="text-[10px]">Sem logo</span>
              </div>
            )}
          </div>
        </div>

        <div className="min-w-0 flex-1 space-y-3">
          <fieldset>
            <legend className="mb-2 text-[11px] font-semibold text-on-surface">Formato</legend>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  { id: 'square' as const, label: 'Quadrado' },
                  { id: 'horizontal' as const, label: 'Horizontal' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setLayout(opt.id)}
                  aria-pressed={layout === opt.id}
                  className={[
                    'cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-bold transition-colors',
                    layout === opt.id
                      ? 'border-primary bg-primary/10 text-primary'
                      : 'border-outline-variant/50 text-on-surface-variant hover:border-primary/40',
                  ].join(' ')}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <p className="mt-1.5 text-[10px] leading-snug text-on-surface-variant/75">
              Detectamos automaticamente ao enviar; ajuste se a arte ficar apertada.
            </p>
          </fieldset>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-outline-variant/50 px-3 py-2 text-xs font-bold hover:bg-surface-container-high/60"
            >
              <Camera className="h-3.5 w-3.5" aria-hidden />
              {previewUrl ? 'Alterar logo' : 'Enviar logo'}
            </button>
            {previewUrl ? (
              <button
                type="button"
                onClick={() => {
                  if (blobPreview?.startsWith('blob:')) URL.revokeObjectURL(blobPreview)
                  setUrl('')
                  setPendingFile(null)
                  setBlobPreview(null)
                  setLayout('square')
                }}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-error hover:bg-error/5"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden />
                Remover
              </button>
            ) : null}
          </div>
          {pendingFile ? (
            <p className="text-xs text-on-surface-variant/60">Selecionado · será enviado ao salvar</p>
          ) : null}
          {error ? <p className="text-xs text-error">{error}</p> : null}
        </div>
        <input
          ref={inputRef}
          type="file"
          accept="image/png,image/svg+xml,image/jpeg,image/webp,.png,.svg,.jpg,.jpeg,.webp"
          className="hidden"
          onChange={(e) => void handleFile(e)}
        />
      </div>
    </div>
  )
})

// Avatar chip (small, for list)

function AvatarChip({ prof, size = 10 }: { prof: { name: string; avatar_url: string | null }; size?: number }) {
  const initials = prof.name.split(' ').map((w: string) => w[0]).slice(0, 2).join('').toUpperCase()
  const avatarUrl = getProfessionalAvatarUrl(prof)
  return (
    <div
      className="relative rounded-xl overflow-hidden bg-primary-fixed/30 dark:bg-primary/20 text-primary dark:text-primary flex items-center justify-center font-bold text-xs shrink-0 select-none"
      style={{ width: size * 4, height: size * 4 }}
    >
      {avatarUrl ? (
        <Image
          src={avatarUrl}
          alt={prof.name}
          fill
          className="object-cover"
          sizes={`${size * 4}px`}
          unoptimized
        />
      ) : (
        initials
      )}
    </div>
  )
}

// Edit panel header

function ProfessionalEditPanelHeader({
  professional,
  editFormId,
  saveDisabled,
  busy,
  saveLabel,
  onClose,
}: {
  professional: Professional
  editFormId: string
  saveDisabled: boolean
  busy: boolean
  saveLabel: string
  onClose: () => void
}) {
  const initials = professional.name
    .split(' ')
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()
  const avatarUrl = getProfessionalAvatarUrl(professional)

  return (
    <header className="relative mb-6 xl:mb-7">
      <div className="relative overflow-hidden rounded-2xl border border-primary/20 bg-gradient-to-br from-primary/[0.09] via-surface-container-lowest to-surface-container-low/60 shadow-[0_4px_24px_rgba(0,80,97,0.07)] dark:from-primary/[0.12] dark:via-surface-container-lowest/95 dark:to-surface-container-low/40">
        <div
          className="pointer-events-none absolute -right-6 -top-8 h-32 w-32 rounded-full bg-primary/10 blur-3xl"
          aria-hidden
        />
        <div className="relative p-4 sm:p-5">
          <div className="mb-4 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex cursor-pointer items-center gap-1.5 text-sm font-semibold text-on-surface-variant transition-colors hover:text-primary"
            >
              <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden />
              Voltar à lista
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar painel"
              className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl text-on-surface-variant transition-colors hover:bg-surface-container-high/80 md:hidden"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex flex-col gap-4">
            <div className="flex items-start gap-3 sm:gap-4">
              <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-gradient-to-br from-primary/25 to-primary/5 ring-1 ring-primary/20 sm:h-16 sm:w-16">
                {avatarUrl ? (
                  <Image
                    src={avatarUrl}
                    alt=""
                    width={64}
                    height={64}
                    className="h-full w-full object-cover"
                    unoptimized
                  />
                ) : (
                  <span className="flex h-full w-full items-center justify-center text-base font-bold text-primary sm:text-lg">
                    {initials}
                  </span>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center rounded-full border border-primary/25 bg-primary/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.12em] text-primary">
                    Editar perfil
                  </span>
                  {!professional.is_active ? (
                    <span className="inline-flex items-center rounded-full border border-outline-variant/40 bg-surface-container-high/80 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-on-surface-variant">
                      Inativo
                    </span>
                  ) : !professional.show_on_public_page ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-outline-variant/40 bg-surface-container-high/80 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-on-surface-variant">
                      <EyeOff className="h-2.5 w-2.5" aria-hidden />
                      Oculto na página pública
                    </span>
                  ) : null}
                </div>
                <h2 className="mt-2 text-xl font-extrabold tracking-tight text-on-surface sm:text-2xl">
                  {professional.name}
                </h2>
                {professional.specialty ? (
                  <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-on-surface-variant">
                    {professional.specialty}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="flex flex-col gap-2 border-t border-outline-variant/20 pt-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-end">
              {isSecretariadoProfessionalType(professional.professional_type) ? (
                <Link
                  href={gestaoSecretariadoProfilePath(professional.id)}
                  className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-secondary/35 bg-secondary/[0.06] px-4 py-2.5 text-sm font-semibold text-secondary transition-colors hover:border-secondary/50 hover:bg-secondary/10 sm:mr-auto"
                >
                  <Shield className="h-4 w-4 shrink-0" aria-hidden />
                  Perfil de permissões
                </Link>
              ) : (
                <Link
                  href={`/b/dashboard/professionals/${professional.id}/manage`}
                  className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-outline-variant/40 bg-surface-container-lowest/90 px-4 py-2.5 text-sm font-semibold text-on-surface-variant transition-colors hover:border-primary/30 hover:bg-primary/5 hover:text-primary sm:mr-auto"
                >
                  <CalendarClock className="h-4 w-4 shrink-0" aria-hidden />
                  Agenda e gestão
                </Link>
              )}
              <div className="flex items-center gap-2">
                <PrimarySaveButton
                  formId={editFormId}
                  disabled={saveDisabled}
                  busy={busy}
                  label={saveLabel}
                  icon="save"
                  className="w-full sm:w-auto"
                />
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Fechar painel"
                  className="hidden h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl text-on-surface-variant transition-colors hover:bg-surface-container-high/80 md:flex"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </header>
  )
}

// Edit panel

function EditPanel({
  professional,
  businessId,
  businessLocations,
  onClose,
  onSaved,
  onDeleted,
  onToggled,
  onPublicVisibilityToggled,
}: {
  professional: Professional
  businessId: string
  businessLocations: SecretariadoLocationOption[]
  onClose: () => void
  onSaved: (prof: Professional, options?: { returnToList?: boolean }) => void
  onDeleted: (mode: 'removed' | 'archived') => void
  onToggled: (isActive: boolean) => void
  onPublicVisibilityToggled: (showOnPublic: boolean) => void
}) {
  const [, startDeleteTransition] = useTransition()
  const [, startToggleTransition] = useTransition()
  const [, startPublicVisibilityTransition] = useTransition()
  const [, startSaveTransition] = useTransition()
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [toggleError, setToggleError] = useState<string | null>(null)
  const [publicVisibilityError, setPublicVisibilityError] = useState<string | null>(null)
  const [deletePending, setDeletePending] = useState(false)
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false)
  const [togglePending, setTogglePending] = useState(false)
  const [publicVisibilityPending, setPublicVisibilityPending] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [uploadingAvatar, setUploadingAvatar] = useState(false)
  const avatarRef = useRef<AvatarUploadHandle>(null)
  const logoRef = useRef<ProfessionalLogoUploadHandle>(null)
  const [saveState, saveAction, saving] = useActionState<ProfessionalFormState, FormData>(
    saveProfessional,
    undefined
  )
  const uncommittedMediaRef = useRef<{
    savedAvatar: string | null
    uploadedAvatar: string | null
    savedLogo: string | null
    uploadedLogo: string | null
  } | null>(null)
  const inviteForm = useDebouncedInviteEmailCheck(professional.id)
  const [inviteEmailConfirm, setInviteEmailConfirm] = useState('')
  const [inviteEmailPairError, setInviteEmailPairError] = useState<string | null>(null)
  const [inviteSendErr, setInviteSendErr] = useState<string | null>(null)
  const [cancelInviteErr, setCancelInviteErr] = useState<string | null>(null)
  const [inviteActionBusy, setInviteActionBusy] = useState(false)
  const [unlinkPending, setUnlinkPending] = useState(false)
  const [unlinkError, setUnlinkError] = useState<string | null>(null)
  const [unlinkConfirmOpen, setUnlinkConfirmOpen] = useState(false)
  const [professionDraft, setProfessionDraft] = useState(
    () => (professional.profession ?? professional.specialty ?? '').trim()
  )
  const [publicDescDraft, setPublicDescDraft] = useState(() => professional.public_description ?? '')
  const [phoneDraft, setPhoneDraft] = useState(() =>
    formatBrazilPhoneInput(professional.phone ?? ''),
  )
  const [prescriptionPhoneDraft, setPrescriptionPhoneDraft] = useState(() =>
    formatBrazilPhoneInput(professional.prescription_phone ?? ''),
  )
  const busy = saving || uploadingAvatar

  useEffect(() => {
    setProfessionDraft((professional.profession ?? professional.specialty ?? '').trim())
  }, [professional.id, professional.profession, professional.specialty])

  useEffect(() => {
    setPublicDescDraft(professional.public_description ?? '')
  }, [professional.id, professional.public_description])

  useEffect(() => {
    setPhoneDraft(formatBrazilPhoneInput(professional.phone ?? ''))
  }, [professional.id, professional.phone])

  useEffect(() => {
    setPrescriptionPhoneDraft(formatBrazilPhoneInput(professional.prescription_phone ?? ''))
  }, [professional.id, professional.prescription_phone])

  useEffect(() => {
    setDeleteConfirmOpen(false)
    setUnlinkConfirmOpen(false)
    setUnlinkError(null)
  }, [professional.id])

  const showInviteEmailConfirm = useMemo(
    () => showInviteEmailConfirmAfterCheck(inviteForm.value, inviteForm.checking, inviteForm.result),
    [inviteForm.value, inviteForm.checking, inviteForm.result]
  )
  const showInviteSection = useMemo(
    () => !professional.linked_user_id && !professional.linked_user_email,
    [professional.linked_user_id, professional.linked_user_email],
  )
  const canSubmitInviteOnSave = useMemo(
    () => showInviteSection && !professional.pendingInvite,
    [showInviteSection, professional.pendingInvite],
  )

  const formScrollCtx = useMemo(
    () => ({
      idPrefix: `edit-${professional.id}`,
      phoneId: `phone-${professional.id}`,
      prescriptionPhoneId: `prescription-phone-${professional.id}`,
      inviteId: `invite-${professional.id}`,
      inviteConfirmId: `invite-confirm-${professional.id}`,
      publicDescId: `public_description-${professional.id}`,
    }),
    [professional.id],
  )

  const {
    fieldErrors: editFieldErrors,
    generalError: editGeneralError,
    mediaError: editMediaError,
    clearFieldError: clearEditFieldError,
    clearFormErrors: clearEditFormErrors,
  } = useProfessionalFormErrorFeedback(formScrollCtx, {
    serverError: saveState && 'error' in saveState ? saveState.error : null,
    uploadError,
    invitePairError: inviteEmailPairError,
    inviteSendError: inviteSendErr,
  })

  useEffect(() => {
    if (!showInviteEmailConfirm) {
      setInviteEmailConfirm('')
      setInviteEmailPairError(null)
    }
  }, [showInviteEmailConfirm])

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    clearEditFormErrors()
    const pairErr = validateInviteEmailPair(inviteForm.value, inviteEmailConfirm, showInviteEmailConfirm)
    if (pairErr) {
      setInviteEmailPairError(pairErr)
      return
    }
    setInviteEmailPairError(null)
    const form = e.currentTarget
    setUploadError(null)
    setUploadingAvatar(true)
    let avatarUrl: string | null = professional.avatar_url
    let logoUrl: string | null = professional.logo_url
    let logoLayout: LandingLogoLayout = professional.logo_layout
    try {
      const [avatarResult, logoResult] = await Promise.all([
        avatarRef.current?.getUrl(),
        logoRef.current?.getLogo(),
      ])
      avatarUrl = avatarResult !== undefined ? avatarResult : professional.avatar_url
      if (logoResult) {
        logoUrl = logoResult.url
        logoLayout = logoResult.layout
      }
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Erro ao enviar imagem.')
      setUploadingAvatar(false)
      return
    }
    setUploadingAvatar(false)
    uncommittedMediaRef.current = {
      savedAvatar: professional.avatar_url,
      uploadedAvatar: avatarUrl,
      savedLogo: professional.logo_url,
      uploadedLogo: logoUrl,
    }
    const formData = new FormData(form)
    formData.set('avatar_url', avatarUrl ?? '')
    formData.set('logo_url', logoUrl ?? '')
    formData.set('logo_layout', logoLayout)
    if (!showInviteEmailConfirm || !canSubmitInviteOnSave) {
      formData.delete('invite_email')
      formData.delete('invite_email_confirm')
    }
    startSaveTransition(() => saveAction(formData))
  }

  async function handleSendInviteNow() {
    setInviteSendErr(null)
    if (!showInviteEmailConfirm) {
      setInviteSendErr('Aguarde a verificação do e-mail ou complete o formato (com domínio).')
      return
    }
    const pairErr = validateInviteEmailPair(inviteForm.value, inviteEmailConfirm, true)
    if (pairErr) {
      setInviteEmailPairError(pairErr)
      return
    }
    const trimmed = inviteForm.value.trim().toLowerCase()
    if (!trimmed || !trimmed.includes('@')) {
      setInviteSendErr('Informe um e-mail válido.')
      return
    }
    setInviteActionBusy(true)
    try {
      const res = await sendProfessionalInvite(professional.id, inviteForm.value)
      if ('error' in res) {
        if (res.inviteId) {
          onSaved({
            ...professional,
            pendingInvite: { id: res.inviteId, invited_email: trimmed },
          })
        }
        setInviteSendErr(res.error)
        return
      }
      onSaved({
        ...professional,
        pendingInvite: { id: res.inviteId, invited_email: trimmed },
      })
      toast.success(
        res.emailSent
          ? 'E-mail de convite enviado.'
          : 'Convite no painel. E-mail não enviado.',
      )
      inviteForm.setValue('')
      setInviteEmailConfirm('')
    } finally {
      setInviteActionBusy(false)
    }
  }

  async function handleResendInvite() {
    const pending = professional.pendingInvite
    if (!pending) return
    setInviteSendErr(null)
    setInviteActionBusy(true)
    try {
      const res = await sendProfessionalInvite(professional.id, pending.invited_email)
      if ('error' in res) {
        if (res.inviteId) {
          onSaved({
            ...professional,
            pendingInvite: { id: res.inviteId, invited_email: pending.invited_email },
          })
        }
        setInviteSendErr(res.error)
        return
      }
      onSaved({
        ...professional,
        pendingInvite: { id: res.inviteId, invited_email: pending.invited_email },
      })
      toast.success(
        res.emailSent
          ? 'E-mail de convite reenviado.'
          : 'Convite no painel. E-mail não enviado.',
      )
    } finally {
      setInviteActionBusy(false)
    }
  }

  async function handleCancelInvite() {
    if (!professional.pendingInvite) return
    setCancelInviteErr(null)
    setInviteActionBusy(true)
    try {
      const res = await cancelProfessionalInvite(professional.pendingInvite.id)
      if ('error' in res) {
        setCancelInviteErr(res.error)
        return
      }
      onSaved({ ...professional, pendingInvite: null })
    } finally {
      setInviteActionBusy(false)
    }
  }

  /** Evita loop: onSaved atualiza `professional` no pai, mas `saveState` continua "success" e o efeito rerodava. */
  const lastHandledSuccessRef = useRef<ProfessionalFormState | undefined>(undefined)

  useEffect(() => {
    if (saveState && 'error' in saveState) {
      const pending = uncommittedMediaRef.current
      if (pending) {
        discardUncommittedBusinessAssets([
          { saved: pending.savedAvatar, uploaded: pending.uploadedAvatar },
          { saved: pending.savedLogo, uploaded: pending.uploadedLogo },
        ])
        uncommittedMediaRef.current = null
      }
    }
    if (saveState && 'success' in saveState) {
      uncommittedMediaRef.current = null
    }
  }, [saveState])

  useEffect(() => {
    if (!saveState || !('success' in saveState)) {
      return
    }
    if (lastHandledSuccessRef.current === saveState) {
      return
    }
    lastHandledSuccessRef.current = saveState
    const savedName = saveState.professional.name?.trim() || professional.name
    toast.success('Dados salvos com sucesso.', { description: savedName })
    onSaved({
      ...professional,
      ...saveState.professional,
      pendingInvite: saveState.pendingInvite ?? professional.pendingInvite,
    }, { returnToList: true })
  }, [saveState, onSaved, professional])

  const editFormId = `edit-prof-form-${professional.id}`
  const saveDisabled = busy || inviteForm.checking
  const saveLabel =
    uploadingAvatar ? 'Enviando foto…' : busy ? 'Salvando…' : inviteForm.checking ? 'Verificando e-mail…' : 'Salvar perfil'

  return (
    <div className={`relative w-full min-w-0 flex flex-col py-4 md:py-6 ${mobileFormScrollPaddingClass}`}>
      <ProfessionalEditPanelHeader
        professional={professional}
        editFormId={editFormId}
        saveDisabled={saveDisabled}
        busy={busy}
        saveLabel={saveLabel}
        onClose={onClose}
      />

      {/* Feedback */}
      {editGeneralError && (
        <div
          data-prof-form-error-banner
          tabIndex={-1}
          className="mb-5 text-sm bg-error-container dark:bg-error-container text-on-error-container dark:text-on-error-container px-4 py-3 rounded-xl"
        >
          {editGeneralError}
        </div>
      )}
      {saveState && 'success' in saveState && (
        <div className="mb-5 text-sm bg-secondary-container dark:bg-secondary-container/30 text-on-secondary-container dark:text-on-secondary-container px-4 py-3 rounded-xl flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" /> Dados salvos com sucesso.
        </div>
      )}
      {saveState && 'success' in saveState && saveState.inviteError && (
        <div className="mb-5 text-sm bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200 px-4 py-3 rounded-xl border border-amber-200/80 dark:border-amber-800/50">
          Profissional salvo, porém o convite não pôde ser concluído: {saveState.inviteError}
        </div>
      )}
      {deleteError && (
        <div
          data-prof-form-error-banner
          tabIndex={-1}
          className="mb-5 text-sm bg-error-container dark:bg-error-container text-on-error-container dark:text-on-error-container px-4 py-3 rounded-xl"
        >
          {deleteError}
        </div>
      )}

      {/* Form */}
      <form
        id={editFormId}
        onSubmit={handleSubmit}
        key={`${professional.id}-${professional.phone ?? ''}-${professional.prescription_phone ?? ''}-${professional.booking_notifications_enabled}`}
        className="mb-6 space-y-6"
      >
        <input type="hidden" name="id" value={professional.id} />

        <ProfessionalFormIdentitySection
          idPrefix={`edit-${professional.id}`}
          nameDefault={professional.name}
          professionDefault={professional.profession ?? professional.specialty}
          professionalRegistryDefault={professional.professional_registry}
          practiceAreasDefault={professional.practice_areas}
          professionDraft={professionDraft}
          onProfessionDraftChange={setProfessionDraft}
          fieldErrors={editFieldErrors}
          onNameInput={() => clearEditFieldError(`${formScrollCtx.idPrefix}-name`)}
        />

        <section className={sectionPrimaryClass} data-prof-form-media>
          <fieldset className="min-w-0 space-y-5">
            <FormSectionLegend>Foto e marca</FormSectionLegend>
            <ProfessionalFieldError message={editMediaError} />
            <AvatarUploadField ref={avatarRef} businessId={businessId} defaultUrl={professional.avatar_url} />
            <ProfessionalLogoUploadField
              ref={logoRef}
              businessId={businessId}
              defaultUrl={professional.logo_url}
              defaultLayout={professional.logo_layout}
            />
          </fieldset>
        </section>

        <PublicDescriptionPatientField
          id={`public_description-${professional.id}`}
          value={publicDescDraft}
          onChange={(next) => {
            setPublicDescDraft(next)
            clearEditFieldError(formScrollCtx.publicDescId)
          }}
          error={editFieldErrors[formScrollCtx.publicDescId]}
        />

        <ProfessionalSocialLinksSection
          idPrefix={`edit-${professional.id}`}
          instagramDefault={professional.instagram}
          facebookDefault={professional.facebook}
          linkedinDefault={professional.linkedin}
          fieldErrors={editFieldErrors}
        />

        <section className={sectionSecondaryClass}>
          <fieldset className="min-w-0">
            <FormSectionLegend>Contato interno</FormSectionLegend>
            <label htmlFor={`phone-${professional.id}`} className={fieldLabelClass}>
              Telefone
              <span className="ml-1.5 text-xs font-medium text-on-surface-variant/70">(opcional)</span>
            </label>
            <p className={`${fieldHintClass} mb-2`}>
              Uso interno para notificações — não aparece na página pública.
            </p>
            <div className="relative">
              <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-on-surface-variant/50" aria-hidden />
              <input
                id={`phone-${professional.id}`}
                name="phone"
                type="tel"
                inputMode="numeric"
                autoComplete="off"
                value={phoneDraft}
                onChange={(e) => {
                  setPhoneDraft(formatBrazilPhoneInput(e.target.value))
                  clearEditFieldError(formScrollCtx.phoneId)
                }}
                placeholder="(11) 99999-9999"
                className={inputClass + ' pl-10'}
                aria-invalid={editFieldErrors[formScrollCtx.phoneId] ? true : undefined}
              />
            </div>
            <ProfessionalFieldError message={editFieldErrors[formScrollCtx.phoneId]} />
            <label
              htmlFor={`prescription-phone-${professional.id}`}
              className={`${fieldLabelClass} mt-5`}
            >
              Telefone para receita
              <span className="ml-1.5 text-xs font-medium text-on-surface-variant/70">(opcional)</span>
            </label>
            <p className={`${fieldHintClass} mb-2`}>
              Aparece no cabeçalho da receita e documentos clínicos. Deixe vazio para não exibir.
            </p>
            <div className="relative">
              <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-on-surface-variant/50" aria-hidden />
              <input
                id={`prescription-phone-${professional.id}`}
                name="prescription_phone"
                type="tel"
                inputMode="numeric"
                autoComplete="off"
                value={prescriptionPhoneDraft}
                onChange={(e) => {
                  setPrescriptionPhoneDraft(formatBrazilPhoneInput(e.target.value))
                  clearEditFieldError(formScrollCtx.prescriptionPhoneId)
                }}
                placeholder="(11) 99999-9999"
                className={inputClass + ' pl-10'}
                aria-invalid={editFieldErrors[formScrollCtx.prescriptionPhoneId] ? true : undefined}
              />
            </div>
            <ProfessionalFieldError message={editFieldErrors[formScrollCtx.prescriptionPhoneId]} />
            {!isSecretariadoProfessionalType(professional.professional_type) && (
              <ProfessionalWhatsAppSettings
                professionalId={professional.id}
                initialNotificationsEnabled={professional.booking_notifications_enabled}
                fieldHintClass={fieldHintClass}
              />
            )}
          </fieldset>
        </section>

        {showInviteSection && (
          <section className={sectionSecondaryClass}>
            <fieldset className="min-w-0 space-y-4">
              <FormSectionLegend>Convite para acesso ao painel</FormSectionLegend>

              {professional.pendingInvite ? (
                <div className="space-y-2">
                  <p className={`${fieldHintClass} mb-0`}>
                    Convite pendente para{' '}
                    <span className="font-semibold text-on-surface">
                      {professional.pendingInvite.invited_email}
                    </span>
                    . Se a pessoa ainda não tem conta, reenvie o e-mail. Se já tiver, o convite aparece no painel ao entrar.
                  </p>
                  {inviteSendErr && (
                    <p className="text-xs text-error">{inviteSendErr}</p>
                  )}
                  {cancelInviteErr && (
                    <p className="text-xs text-error">{cancelInviteErr}</p>
                  )}
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      disabled={inviteActionBusy}
                      onClick={() => void handleResendInvite()}
                      className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-primary hover:opacity-80 disabled:opacity-50"
                    >
                      {inviteActionBusy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Send className="h-3.5 w-3.5" />
                      )}
                      Reenviar e-mail de convite
                    </button>
                    <button
                      type="button"
                      disabled={inviteActionBusy}
                      onClick={() => void handleCancelInvite()}
                      className="cursor-pointer text-xs font-semibold text-error hover:opacity-80 disabled:opacity-50"
                    >
                      Cancelar convite
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <p className={`${fieldHintClass} mb-0`}>
                    Ao salvar o perfil com e-mail preenchido, o convite é enviado automaticamente.
                    Ou use o botão abaixo para enviar sem salvar o restante do formulário.
                  </p>
                  <div>
                    <label htmlFor={`invite-${professional.id}`} className={fieldLabelClass}>
                      E-mail para convite
                      <span className="ml-1.5 text-xs font-medium text-on-surface-variant/70">(opcional)</span>
                    </label>
                    <input
                      id={`invite-${professional.id}`}
                      name="invite_email"
                      type="email"
                      value={inviteForm.value}
                      onChange={(e) => {
                        inviteForm.setValue(e.target.value)
                        setInviteEmailPairError(null)
                        setInviteSendErr(null)
                        clearEditFieldError(formScrollCtx.inviteId)
                        clearEditFieldError(formScrollCtx.inviteConfirmId)
                      }}
                      placeholder="conta@exemplo.com"
                      className={inputClass}
                      autoComplete="off"
                    />
                    <ProfessionalFieldError message={editFieldErrors[formScrollCtx.inviteId]} />
                    <InviteEmailStatusLine result={inviteForm.result} checking={inviteForm.checking} />
                  </div>

                  {showInviteEmailConfirm && (
                    <div>
                      <label htmlFor={`invite-confirm-${professional.id}`} className={fieldLabelClass}>
                        Confirmar e-mail
                      </label>
                      <p className={`${fieldHintClass} mb-2`}>Digite o mesmo e-mail de novo para confirmar.</p>
                      <input
                        id={`invite-confirm-${professional.id}`}
                        name="invite_email_confirm"
                        type="email"
                        value={inviteEmailConfirm}
                        onChange={(e) => {
                          setInviteEmailConfirm(e.target.value)
                          setInviteEmailPairError(null)
                          setInviteSendErr(null)
                          clearEditFieldError(formScrollCtx.inviteConfirmId)
                        }}
                        placeholder="mesmo@email.com"
                        className={inputClass}
                        autoComplete="off"
                        aria-invalid={editFieldErrors[formScrollCtx.inviteConfirmId] ? true : undefined}
                      />
                      <ProfessionalFieldError message={editFieldErrors[formScrollCtx.inviteConfirmId]} />
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={inviteActionBusy || inviteForm.checking}
                    onClick={() => void handleSendInviteNow()}
                    className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-on-primary transition-opacity hover:opacity-90 disabled:opacity-50 sm:w-auto gradient-primary"
                  >
                    {inviteActionBusy ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Send className="h-4 w-4" />
                    )}
                    Enviar convite agora
                  </button>
                  {inviteSendErr && (
                    <p className="text-xs text-error">{inviteSendErr}</p>
                  )}
                </>
              )}
            </fieldset>
          </section>
        )}
      </form>

      {/* Conta vinculada */}
      <div className="mb-6 p-4 rounded-2xl flex flex-col sm:flex-row sm:items-center gap-3"
        style={{ background: 'linear-gradient(135deg, rgba(0,80,97,0.06), rgba(24,105,125,0.04))' }}
      >
        <div className="flex items-center gap-2 flex-1 min-w-0">
          <Link2 className="w-4 h-4 text-primary dark:text-primary shrink-0" />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-on-surface dark:text-on-surface">Conta vinculada</p>
            {professional.linked_user_email ? (
              <p className="text-xs text-secondary dark:text-secondary mt-0.5 flex items-center gap-1 truncate">
                <span className="w-1.5 h-1.5 rounded-full bg-secondary shrink-0" />
                {professional.linked_user_email}
              </p>
            ) : (
              <p className="text-xs text-on-surface-variant dark:text-on-surface-variant mt-0.5">Nenhuma conta vinculada</p>
            )}
          </div>
        </div>

        {(professional.linked_user_id || professional.linked_user_email) && (
          <button
            type="button"
            disabled={unlinkPending || busy}
            onClick={() => {
              setUnlinkError(null)
              setUnlinkConfirmOpen(true)
            }}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 shrink-0 px-4 py-2.5 rounded-xl text-sm font-semibold text-error border border-error/30 bg-error/5 hover:bg-error/10 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {unlinkPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Unlink className="w-4 h-4" />}
            Desvincular conta
          </button>
        )}
      </div>
      {unlinkError && (
        <p className="-mt-4 mb-4 text-xs text-error dark:text-error">{unlinkError}</p>
      )}

      {isSecretariadoProfessionalType(professional.professional_type) && (
        <div className="mb-6 rounded-2xl border border-secondary/30 bg-secondary/[0.04] p-4 sm:p-5">
          <p className="text-sm font-semibold text-on-surface mb-1">Perfil de permissões</p>
          <p className="text-xs text-on-surface-variant mb-3 leading-relaxed">
            Presets, módulos liberados e unidades da agenda ficam em{' '}
            <strong className="font-semibold text-on-surface">Gestão</strong>. Apenas o responsável pelo negócio
            configura — secretários não alteram o próprio perfil nem o de colegas.
          </p>
          <Link
            href={gestaoSecretariadoProfilePath(professional.id)}
            className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-on-primary sm:w-auto gradient-primary"
          >
            <Shield className="h-4 w-4 shrink-0" aria-hidden />
            Configurar em Gestão
          </Link>
        </div>
      )}

      <div className="mt-2 space-y-3 border-t border-outline-variant/20 pt-6">
        <p className="text-[11px] font-bold uppercase tracking-widest text-on-surface-variant/70">Gerenciar perfil</p>
        {!isSecretariadoProfessionalType(professional.professional_type) ? (
          <div className="rounded-2xl border border-outline-variant/30 bg-surface-container/40 px-4 py-3">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-on-surface">Página pública</p>
                <p className="mt-0.5 text-xs leading-relaxed text-on-surface-variant">
                  {professional.show_on_public_page
                    ? 'Aparece na página de agendamento para pacientes.'
                    : 'Usa o sistema normalmente, mas não aparece na página pública.'}
                </p>
              </div>
              <button
                type="button"
                disabled={publicVisibilityPending}
                onClick={() => {
                  setPublicVisibilityError(null)
                  setPublicVisibilityPending(true)
                  startPublicVisibilityTransition(async () => {
                    const res = await toggleProfessionalPublicVisibilityById(
                      professional.id,
                      professional.show_on_public_page,
                    )
                    setPublicVisibilityPending(false)
                    if ('error' in res) {
                      setPublicVisibilityError(res.error)
                      toast.error(res.error)
                      return
                    }
                    const nextShow = !professional.show_on_public_page
                    toast.success(
                      nextShow ? 'Visível na página pública' : 'Oculto na página pública',
                      { description: professional.name },
                    )
                    onPublicVisibilityToggled(nextShow)
                  })
                }}
                className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl border border-outline-variant/40 px-4 py-2.5 text-sm font-semibold text-on-surface-variant transition-colors hover:bg-surface-container disabled:opacity-50"
              >
                {publicVisibilityPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : professional.show_on_public_page ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
                {professional.show_on_public_page
                  ? 'Ocultar da página pública'
                  : 'Mostrar na página pública'}
              </button>
            </div>
            {publicVisibilityError ? (
              <p className="mt-2 text-xs text-error">{publicVisibilityError}</p>
            ) : null}
          </div>
        ) : null}
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          <PrimarySaveButton formId={editFormId} disabled={saveDisabled} busy={busy} label={saveLabel} icon="save" />
          <button
            type="button"
            disabled={togglePending}
            onClick={() => {
              setToggleError(null)
              setTogglePending(true)
              startToggleTransition(async () => {
                const res = await toggleProfessionalById(professional.id, professional.is_active)
                setTogglePending(false)
                if ('error' in res) {
                  setToggleError(res.error)
                  toast.error(res.error)
                  return
                }
                const nextActive = !professional.is_active
                toast.success(
                  nextActive ? 'Profissional ativado' : 'Profissional desativado',
                  { description: professional.name },
                )
                onToggled(nextActive)
              })
            }}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-outline-variant/40 px-4 py-2.5 text-sm font-semibold text-on-surface-variant transition-colors hover:bg-surface-container disabled:opacity-50 cursor-pointer sm:flex-none"
          >
            {togglePending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Power className="h-4 w-4" />}
            {professional.is_active ? 'Desativar profissional' : 'Ativar profissional'}
          </button>
          <button
            type="button"
            disabled={deletePending}
            onClick={() => setDeleteConfirmOpen(true)}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-error/30 bg-error/5 px-4 py-2.5 text-sm font-semibold text-error transition-colors hover:bg-error/10 disabled:opacity-50 cursor-pointer sm:flex-none"
          >
            {deletePending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
            Excluir profissional
          </button>
        </div>
        {toggleError && <p className="text-xs text-error">{toggleError}</p>}
      </div>

      {unlinkConfirmOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="unlink-professional-title"
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-inverse-surface/50 backdrop-blur-sm"
          onClick={e => {
            if (e.target === e.currentTarget && !unlinkPending) setUnlinkConfirmOpen(false)
          }}
        >
          <div className="bg-surface-container-lowest dark:bg-surface-container-lowest rounded-2xl shadow-xl w-full max-w-md border border-outline-variant/40 overflow-hidden">
            <div className="flex items-start gap-3 p-5 border-b border-outline-variant/20">
              <span className="flex items-center justify-center w-10 h-10 rounded-xl bg-error/15 text-error shrink-0">
                <Unlink className="w-5 h-5" />
              </span>
              <div className="min-w-0 flex-1 pt-0.5">
                <h2 id="unlink-professional-title" className="font-bold text-on-surface dark:text-on-surface text-base">
                  Desvincular conta?
                </h2>
                <p className="mt-2 text-sm text-on-surface-variant dark:text-on-surface-variant leading-relaxed">
                  A conta <strong className="text-on-surface dark:text-on-surface">{professional.linked_user_email}</strong>{' '}
                  perderá o acesso ao painel profissional deste negócio. O perfil do profissional permanece; você pode
                  enviar um novo convite depois.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setUnlinkConfirmOpen(false)}
                disabled={unlinkPending}
                className="w-9 h-9 shrink-0 rounded-xl flex items-center justify-center text-on-surface-variant hover:bg-surface-container dark:hover:bg-surface-container transition-colors cursor-pointer disabled:opacity-50"
                aria-label="Fechar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 flex flex-col-reverse sm:flex-row gap-3 sm:justify-end">
              <button
                type="button"
                onClick={() => setUnlinkConfirmOpen(false)}
                disabled={unlinkPending}
                className="w-full sm:w-auto px-4 py-3 sm:py-2.5 rounded-xl border border-outline-variant text-on-surface font-semibold text-sm hover:bg-surface-container transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  setUnlinkError(null)
                  setUnlinkPending(true)
                  startDeleteTransition(async () => {
                    const res = await unlinkProfessionalAccount(professional.id)
                    setUnlinkPending(false)
                    setUnlinkConfirmOpen(false)
                    if ('error' in res) {
                      setUnlinkError(res.error)
                      return
                    }
                    onSaved({
                      ...professional,
                      linked_user_id: null,
                      linked_user_email: null,
                    })
                  })
                }}
                disabled={unlinkPending}
                className="w-full sm:w-auto inline-flex justify-center items-center gap-2 px-4 py-3 sm:py-2.5 rounded-xl bg-error text-on-error font-semibold text-sm hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-50"
              >
                {unlinkPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Unlink className="w-4 h-4" />}
                {unlinkPending ? 'Desvinculando…' : 'Sim, desvincular'}
              </button>
            </div>
          </div>
        </div>
      )}

      {deleteConfirmOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-professional-title"
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-inverse-surface/50 backdrop-blur-sm"
          onClick={e => {
            if (e.target === e.currentTarget && !deletePending) setDeleteConfirmOpen(false)
          }}
        >
          <div className="bg-surface-container-lowest dark:bg-surface-container-lowest rounded-2xl shadow-xl w-full max-w-md border border-outline-variant/40 overflow-hidden">
            <div className="flex items-start gap-3 p-5 border-b border-outline-variant/20">
              <span className="flex items-center justify-center w-10 h-10 rounded-xl bg-error/15 text-error shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </span>
              <div className="min-w-0 flex-1 pt-0.5">
                <h2 id="delete-professional-title" className="font-bold text-on-surface dark:text-on-surface text-base">
                  Excluir profissional?
                </h2>
                <p className="mt-2 text-sm text-on-surface-variant dark:text-on-surface-variant leading-relaxed">
                  <strong className="text-on-surface dark:text-on-surface">{professional.name}</strong> deixará de
                  aparecer no agendamento.
                  {' '}
                  Se houver atendimentos concluídos, o perfil será{' '}
                  <strong className="text-on-surface dark:text-on-surface">arquivado</strong> para consulta do histórico
                  de pacientes (somente leitura). Caso contrário, será removido permanentemente.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDeleteConfirmOpen(false)}
                disabled={deletePending}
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
                disabled={deletePending}
                className="w-full sm:w-auto px-4 py-3 sm:py-2.5 rounded-xl border border-outline-variant text-on-surface font-semibold text-sm hover:bg-surface-container transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  setDeleteError(null)
                  setDeletePending(true)
                  startDeleteTransition(async () => {
                    const res = await deleteProfessionalById(professional.id)
                    setDeletePending(false)
                    setDeleteConfirmOpen(false)
                    if ('error' in res) {
                      setDeleteError(res.error)
                      return
                    }
                    if (res.mode === 'archived') {
                      toast.success(
                        'Profissional arquivado. Você pode consultar o histórico de pacientes na seção Arquivo.',
                      )
                    }
                    onDeleted(res.mode)
                  })
                }}
                disabled={deletePending}
                className="w-full sm:w-auto inline-flex justify-center items-center gap-2 px-4 py-3 sm:py-2.5 rounded-xl bg-error text-on-error font-semibold text-sm hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-50"
              >
                {deletePending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                {deletePending ? 'Excluindo…' : 'Sim, excluir'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// Add panel

function professionalFromCreateSuccess(save: Extract<ProfessionalFormState, { success: true }>): Professional {
  const p = save.professional
  return {
    id: p.id,
    name: p.name,
    profession: p.profession,
    professional_registry: p.professional_registry ?? null,
    practice_areas: p.practice_areas,
    specialty: p.specialty,
    avatar_url: p.avatar_url,
    logo_url: p.logo_url ?? null,
    logo_layout: normalizeLogoLayout(p.logo_layout),
    public_description: p.public_description,
    instagram: p.instagram,
    facebook: p.facebook,
    linkedin: p.linkedin,
    is_active: p.is_active,
    show_on_public_page: p.show_on_public_page !== false,
    linked_user_email: p.linked_user_email,
    linked_user_id: null,
    phone: p.phone,
    prescription_phone: p.prescription_phone,
    booking_notifications_enabled: p.booking_notifications_enabled,
    advance_reminders_enabled: p.advance_reminders_enabled ?? true,
    agenda_preview_enabled: p.agenda_preview_enabled ?? true,
    pendingInvite: save.pendingInvite ?? null,
    invite: null,
  }
}

function ProfessionalSuccessNextStep({
  icon: Icon,
  title,
  description,
}: {
  icon: typeof Calendar
  title: string
  description: string
}) {
  return (
    <li className="flex gap-3">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 dark:bg-primary/15">
        <Icon className="h-4 w-4 text-primary" aria-hidden />
      </div>
      <div className="min-w-0 pt-0.5">
        <p className="text-sm font-semibold text-on-surface dark:text-on-surface">{title}</p>
        <p className="mt-0.5 text-xs leading-relaxed text-on-surface-variant dark:text-on-surface-variant">
          {description}
        </p>
      </div>
    </li>
  )
}

function ProfessionalAddSuccessShell({
  title,
  highlight,
  detail,
  avatarUrl,
  avatarName,
  children,
  onDone,
  doneLabel = 'Concluir',
  tone = 'primary',
}: {
  title: string
  highlight: string
  detail?: string | null
  avatarUrl?: string | null
  avatarName?: string
  children: ReactNode
  onDone: () => void
  doneLabel?: string
  tone?: 'primary' | 'secondary'
}) {
  const iconWrapClass =
    tone === 'secondary'
      ? 'bg-secondary/10 dark:bg-secondary/15'
      : 'bg-primary/10 dark:bg-primary/15'
  const iconClass = tone === 'secondary' ? 'text-secondary' : 'text-primary'
  const resolvedAvatarUrl = avatarUrl?.trim() || null
  const resolvedAvatarName = avatarName?.trim() || highlight

  return (
    <div className="p-4 sm:p-6 md:p-8 pb-6 md:pb-8">
      <div className="mx-auto max-w-lg">
        <div className="text-center">
          {resolvedAvatarUrl ? (
            <div className="relative mx-auto mb-5 h-20 w-20 sm:h-24 sm:w-24">
              <div className="relative h-full w-full overflow-hidden rounded-full bg-surface-container-high ring-4 ring-primary/15 dark:ring-primary/25 shadow-[0_4px_20px_rgba(0,80,97,0.12)]">
                <Image
                  src={resolvedAvatarUrl}
                  alt={resolvedAvatarName}
                  fill
                  className="object-cover"
                  sizes="96px"
                  unoptimized
                />
              </div>
              <div
                className="absolute -bottom-0.5 -right-0.5 flex h-8 w-8 items-center justify-center rounded-full bg-surface-container-lowest ring-2 ring-primary/20 dark:ring-primary/30 shadow-sm"
                aria-hidden
              >
                <CheckCircle2 className={`h-5 w-5 ${iconClass}`} />
              </div>
            </div>
          ) : (
            <div
              className={`mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full sm:h-[4.5rem] sm:w-[4.5rem] ${iconWrapClass}`}
            >
              <CheckCircle2 className={`h-8 w-8 sm:h-9 sm:w-9 ${iconClass}`} aria-hidden />
            </div>
          )}
          <h3 className="text-xl font-bold text-on-surface dark:text-on-surface sm:text-2xl">{title}</h3>
          <p className="mt-2 text-base font-semibold text-on-surface dark:text-on-surface break-words">{highlight}</p>
          {detail ? (
            <p className="mt-1 text-sm text-on-surface-variant dark:text-on-surface-variant break-words">{detail}</p>
          ) : null}
        </div>

        <div className="mt-6">{children}</div>

        <div className="mt-6 flex justify-center sm:justify-start">
          <button
            type="button"
            onClick={onDone}
            className={`${primarySaveButtonClass} w-full sm:w-auto px-6 py-3 sm:py-2.5`}
          >
            <Check className="h-4 w-4" aria-hidden />
            {doneLabel}
          </button>
        </div>
      </div>
    </div>
  )
}

function AddPanel({
  businessId,
  businessLocations,
  planGate,
  secretaryGate,
  onBlocked,
  onDone,
}: {
  businessId: string
  businessLocations: SecretariadoLocationOption[]
  planGate: PlanResourceAddGate
  secretaryGate: PlanResourceAddGate
  onBlocked: (gate: PlanResourceAddGate, resourcePlural: string) => void
  onDone: (professional?: Professional) => void
}) {
  const [profType, setProfType] = useState<'select' | 'normal' | 'temp'>('select')

  // temp form state
  const [tempName, setTempName] = useState('')
  const [tempEmail, setTempEmail] = useState('')
  const [tempEmailConfirm, setTempEmailConfirm] = useState('')
  const [tempExpiresAt, setTempExpiresAt] = useState('')
  const [tempTemplate, setTempTemplate] = useState<SecretariadoTemplate>('recepcao')
  const [tempError, setTempError] = useState<string | null>(null)
  const [tempResult, setTempResult] = useState<TempProfessionalInviteState | null>(null)
  const [tempPending, startTempTransition] = useTransition()
  const [tempLocationIds, setTempLocationIds] = useState<string[]>(() => {
    const main = businessLocations.find((l) => l.is_main)
    return main ? [main.id] : businessLocations[0] ? [businessLocations[0].id] : []
  })

  // normal form state
  const [saveState, saveAction, saving] = useActionState<ProfessionalFormState, FormData>(
    saveProfessional,
    undefined
  )
  const uncommittedMediaRef = useRef<{
    savedAvatar: string | null
    uploadedAvatar: string | null
    savedLogo: string | null
    uploadedLogo: string | null
  } | null>(null)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [uploadingAvatar, setUploadingAvatar] = useState(false)
  const avatarRef = useRef<AvatarUploadHandle>(null)
  const logoRef = useRef<ProfessionalLogoUploadHandle>(null)
  const [, startSaveTransition] = useTransition()
  const inviteForm = useDebouncedInviteEmailCheck(null)
  const [inviteEmailConfirm, setInviteEmailConfirm] = useState('')
  const [inviteEmailPairError, setInviteEmailPairError] = useState<string | null>(null)
  const [professionDraft, setProfessionDraft] = useState('')
  const [phoneDraft, setPhoneDraft] = useState('')
  const [prescriptionPhoneDraft, setPrescriptionPhoneDraft] = useState('')
  const [publicDescDraft, setPublicDescDraft] = useState('')
  const busy = saving || uploadingAvatar
  const showInviteEmailConfirm = useMemo(
    () => showInviteEmailConfirmAfterCheck(inviteForm.value, inviteForm.checking, inviteForm.result),
    [inviteForm.value, inviteForm.checking, inviteForm.result]
  )
  const createSubmitDisabled = busy || inviteForm.checking

  const newFormScrollCtx = useMemo(
    () => ({
      idPrefix: 'new',
      phoneId: 'phone-new',
      prescriptionPhoneId: 'prescription-phone-new',
      inviteId: 'invite-new',
      inviteConfirmId: 'invite-confirm-new',
      publicDescId: 'public_description-new',
    }),
    [],
  )

  const tempFormScrollCtx = useMemo(
    () => ({
      idPrefix: 'temp',
      phoneId: 'temp-phone',
      prescriptionPhoneId: 'temp-prescription-phone',
      inviteId: 'temp-email',
      inviteConfirmId: 'temp-email-confirm',
      publicDescId: 'temp-public-description',
    }),
    [],
  )

  const {
    fieldErrors: newFieldErrors,
    generalError: newGeneralError,
    mediaError: newMediaError,
    clearFieldError: clearNewFieldError,
    clearFormErrors: clearNewFormErrors,
  } = useProfessionalFormErrorFeedback(newFormScrollCtx, {
    serverError: saveState && 'error' in saveState ? saveState.error : null,
    uploadError: profType === 'normal' ? uploadError : null,
    invitePairError: profType === 'normal' ? inviteEmailPairError : null,
  })

  const {
    fieldErrors: tempFieldErrors,
    generalError: tempGeneralError,
    clearFieldError: clearTempFieldError,
    clearFormErrors: clearTempFormErrors,
  } = useProfessionalFormErrorFeedback(tempFormScrollCtx, {
    tempError: profType === 'temp' ? tempError : null,
  })

  useEffect(() => {
    if (saveState && 'error' in saveState) {
      const pending = uncommittedMediaRef.current
      if (pending) {
        discardUncommittedBusinessAssets([
          { saved: pending.savedAvatar, uploaded: pending.uploadedAvatar },
          { saved: pending.savedLogo, uploaded: pending.uploadedLogo },
        ])
        uncommittedMediaRef.current = null
      }
    }
    if (saveState && 'success' in saveState) {
      uncommittedMediaRef.current = null
    }
  }, [saveState])

  const lastCreateSuccessRef = useRef<ProfessionalFormState | undefined>(undefined)

  useEffect(() => {
    if (!saveState || !('success' in saveState)) return
    if (lastCreateSuccessRef.current === saveState) return
    lastCreateSuccessRef.current = saveState
    const created = professionalFromCreateSuccess(saveState)
    if (saveState.inviteError) {
      toast.warning('Profissional criado', {
        description: `${created.name}. O convite não pôde ser enviado.`,
      })
      return
    }
    toast.success('Profissional criado!', { description: created.name })
  }, [saveState])

  const lastTempInviteSuccessRef = useRef<TempProfessionalInviteState | null>(null)

  useEffect(() => {
    if (!tempResult || !('success' in tempResult)) return
    if (lastTempInviteSuccessRef.current === tempResult) return
    lastTempInviteSuccessRef.current = tempResult
    toast.success('Convite enviado!', { description: tempResult.invitedEmail })
    if (tempResult.inviteError) {
      toast.warning('E-mail de convite', { description: tempResult.inviteError })
    }
  }, [tempResult])

  function handleTempSubmit(e: React.FormEvent) {
    e.preventDefault()
    clearTempFormErrors()
    const trimName = tempName.trim()
    const trimEmail = tempEmail.trim().toLowerCase()
    const trimConfirm = tempEmailConfirm.trim().toLowerCase()
    if (!trimName) { setTempError('Nome é obrigatório.'); return }
    if (!trimEmail) { setTempError('E-mail é obrigatório.'); return }
    if (trimEmail !== trimConfirm) { setTempError('Os e-mails não coincidem.'); return }
    if (tempLocationIds.length === 0) {
      setTempError('Selecione ao menos uma unidade da agenda.')
      return
    }
    setTempError(null)
    startTempTransition(async () => {
      const res = await createTempProfessionalAndInvite(
        trimName,
        trimEmail,
        tempExpiresAt || null,
        tempLocationIds,
        tempTemplate,
      )
      setTempResult(res)
      if ('error' in res) setTempError(res.error)
    })
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    clearNewFormErrors()
    const pairErr = validateInviteEmailPair(inviteForm.value, inviteEmailConfirm, showInviteEmailConfirm)
    if (pairErr) {
      setInviteEmailPairError(pairErr)
      return
    }
    setInviteEmailPairError(null)
    const form = e.currentTarget
    setUploadError(null)
    setUploadingAvatar(true)
    let avatarUrl: string | null = null
    let logoUrl: string | null = null
    let logoLayout: LandingLogoLayout = 'square'
    try {
      const [avatarResult, logoResult] = await Promise.all([
        avatarRef.current?.getUrl(),
        logoRef.current?.getLogo(),
      ])
      avatarUrl = avatarResult !== undefined ? avatarResult : null
      if (logoResult) {
        logoUrl = logoResult.url
        logoLayout = logoResult.layout
      }
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Erro ao enviar imagem.')
      setUploadingAvatar(false)
      return
    }
    setUploadingAvatar(false)
    uncommittedMediaRef.current = {
      savedAvatar: null,
      uploadedAvatar: avatarUrl,
      savedLogo: null,
      uploadedLogo: logoUrl,
    }
    const formData = new FormData(form)
    formData.set('avatar_url', avatarUrl ?? '')
    formData.set('logo_url', logoUrl ?? '')
    formData.set('logo_layout', logoLayout)
    if (!showInviteEmailConfirm) {
      formData.delete('invite_email')
      formData.delete('invite_email_confirm')
    }
    startSaveTransition(() => saveAction(formData))
  }

  // Temp invite success screen
  if (tempResult && 'success' in tempResult) {
    return (
      <ProfessionalAddSuccessShell
        tone="secondary"
        title={tempResult.inviteError ? 'Perfil criado' : 'Convite enviado!'}
        highlight={tempResult.invitedEmail}
        detail={`Perfil de ${SECRETARIADO_LABEL.toLowerCase()} criado`}
        onDone={() => onDone()}
      >
        <div className={`${sectionSecondaryClass} space-y-4`}>
          {tempResult.inviteError && (
            <p className="text-sm text-error">{tempResult.inviteError} Você pode reenviar o e-mail no perfil.</p>
          )}
          <p className="text-sm font-semibold text-on-surface dark:text-on-surface">O que acontece agora</p>
          <ul className="space-y-4">
            <ProfessionalSuccessNextStep
              icon={Send}
              title="Aguardando aceite"
              description="A pessoa verá o convite ao entrar no KLIEEN com esse e-mail."
            />
            <ProfessionalSuccessNextStep
              icon={Calendar}
              title="Acesso à agenda"
              description="Após aceitar, poderá operar a agenda e solicitações nas unidades escolhidas — sem dados clínicos de pacientes."
            />
          </ul>
        </div>
      </ProfessionalAddSuccessShell>
    )
  }

  // Normal professional success screen
  if (saveState && 'success' in saveState) {
    const createdProfessional = professionalFromCreateSuccess(saveState)
    const roleDetail = [createdProfessional.profession, createdProfessional.specialty]
      .filter(Boolean)
      .join(' · ')
    const hasPendingInvite = Boolean(createdProfessional.pendingInvite)

    return (
      <ProfessionalAddSuccessShell
        title="Profissional criado!"
        highlight={createdProfessional.name}
        detail={roleDetail || null}
        avatarUrl={createdProfessional.avatar_url}
        avatarName={createdProfessional.name}
        onDone={() => onDone(createdProfessional)}
      >
        {saveState.inviteError ? (
          <div
            className="mb-4 flex gap-3 rounded-2xl border border-amber-200/80 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-800/50 dark:bg-amber-950/30 dark:text-amber-200"
            role="alert"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            <p className="leading-relaxed">
              O perfil foi salvo, mas o convite de acesso não pôde ser enviado. Você pode tentar novamente na
              edição do profissional.
              <span className="mt-1 block text-xs opacity-90">{saveState.inviteError}</span>
            </p>
          </div>
        ) : null}

        <div className={`${sectionSecondaryClass} space-y-4`}>
          <p className="text-sm font-semibold text-on-surface dark:text-on-surface">Próximos passos</p>
          <ul className="space-y-4">
            <ProfessionalSuccessNextStep
              icon={Users}
              title="Perfil disponível na equipe"
              description="O profissional já aparece na lista e pode ser vinculado a serviços e horários de atendimento."
            />
            {hasPendingInvite ? (
              <ProfessionalSuccessNextStep
                icon={Send}
                title="Convite enviado"
                description={`Enviamos um convite para ${createdProfessional.pendingInvite!.invited_email}. A pessoa recebe um aviso por e-mail (ou vê o convite no painel ao entrar). Ao aceitar, terá acesso com este perfil.`}
              />
            ) : (
              <ProfessionalSuccessNextStep
                icon={Link2}
                title="Vincular conta de acesso (opcional)"
                description='Na edição do perfil, use a seção "Convite para acesso ao painel" para informar o e-mail e liberar login no KLIEEN.'
              />
            )}
            <ProfessionalSuccessNextStep
              icon={CalendarClock}
              title="Configure agenda e serviços"
              description="Defina horários, unidades e quais serviços este profissional atende para liberar agendamentos online."
            />
          </ul>
        </div>
      </ProfessionalAddSuccessShell>
    )
  }

  // Type selection screen
  if (profType === 'select') {
    return (
      <div className="relative p-4 sm:p-6 md:p-8 pb-6 md:pb-8">
        <div className="relative mb-6 md:mb-7 md:flex md:items-start md:justify-between md:gap-4">
          <div className="min-w-0 max-md:pr-11">
            <h3 className="text-lg sm:text-xl font-bold text-on-surface dark:text-on-surface">Novo profissional</h3>
            <p className="text-sm text-on-surface-variant dark:text-on-surface-variant mt-1">
              Escolha o tipo de acesso para o novo profissional.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onDone()}
            aria-label="Fechar"
            className="absolute top-0 right-0 md:static md:shrink-0 w-9 h-9 rounded-xl flex items-center justify-center text-on-surface-variant hover:bg-surface-container dark:hover:bg-surface-container transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <button
            type="button"
            onClick={() => {
              if (!canAddPlanResource(planGate)) {
                onBlocked(planGate, 'profissionais')
                return
              }
              setProfType('normal')
            }}
            className="text-left p-5 rounded-2xl border-2 border-outline-variant/40 hover:border-primary/40 hover:bg-primary/5 dark:hover:bg-primary/10 transition-all cursor-pointer group"
          >
            <div className="w-10 h-10 rounded-xl bg-primary/15 dark:bg-primary/20 flex items-center justify-center mb-4 group-hover:bg-primary/20 dark:group-hover:bg-primary/30 transition-colors">
              <UserCircle2 className="w-5 h-5 text-primary dark:text-primary" />
            </div>
            <h4 className="text-sm font-bold text-on-surface dark:text-on-surface mb-1.5">Profissional normal</h4>
            <p className="text-xs text-on-surface-variant dark:text-on-surface-variant leading-relaxed">
              Acesso completo ao painel — agenda, pacientes, prontuários e serviços.
            </p>
          </button>
          <button
            type="button"
            onClick={() => {
              if (!canAddPlanResource(secretaryGate)) {
                onBlocked(secretaryGate, 'perfis de secretariado')
                return
              }
              setProfType('temp')
            }}
            className="text-left p-5 rounded-2xl border-2 border-outline-variant/40 hover:border-secondary/40 hover:bg-secondary/5 dark:hover:bg-secondary/10 transition-all cursor-pointer group"
          >
            <div className="w-10 h-10 rounded-xl bg-secondary/15 dark:bg-secondary/20 flex items-center justify-center mb-4 group-hover:bg-secondary/20 dark:group-hover:bg-secondary/30 transition-colors">
              <ClipboardList className="w-5 h-5 text-secondary dark:text-secondary" />
            </div>
            <h4 className="text-sm font-bold text-on-surface dark:text-on-surface mb-1.5">{SECRETARIADO_LABEL}</h4>
            <p className="text-xs text-on-surface-variant dark:text-on-surface-variant leading-relaxed">
              {SECRETARIADO_SHORT_DESCRIPTION} Você escolhe em quais unidades a pessoa opera a agenda.
            </p>
          </button>
        </div>
      </div>
    )
  }

  // Temp professional form
  if (profType === 'temp') {
    return (
      <div className="relative p-4 sm:p-6 md:p-8 pb-6 md:pb-8">
        <div className="relative mb-6 md:mb-7 md:flex md:items-start md:justify-between md:gap-4">
          <div className="min-w-0 max-md:pr-11">
            <button
              type="button"
              onClick={() => setProfType('select')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-on-surface-variant hover:text-on-surface transition-colors cursor-pointer mb-3"
            >
              ← Voltar
            </button>
            <h3 className="text-lg sm:text-xl font-bold text-on-surface dark:text-on-surface">{SECRETARIADO_LABEL}</h3>
            <p className="text-sm text-on-surface-variant dark:text-on-surface-variant mt-1">
              {SECRETARIADO_SHORT_DESCRIPTION}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onDone()}
            aria-label="Fechar"
            className="absolute top-0 right-0 md:static md:shrink-0 w-9 h-9 rounded-xl flex items-center justify-center text-on-surface-variant hover:bg-surface-container dark:hover:bg-surface-container transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {tempGeneralError && (
          <div
            data-prof-form-error-banner
            tabIndex={-1}
            className="mb-5 text-sm bg-error-container text-on-error-container px-4 py-3 rounded-xl"
          >
            {tempGeneralError}
          </div>
        )}

        <form onSubmit={handleTempSubmit} className="space-y-4">
          <div>
            <label htmlFor="temp-name" className={fieldLabelClass}>Nome do profissional *</label>
            <input
              id="temp-name"
              type="text"
              value={tempName}
              onChange={(e) => {
                setTempName(e.target.value)
                setTempError(null)
                clearTempFieldError('temp-name')
              }}
              placeholder="Ex.: Dr. João Silva"
              className={inputClass}
              autoComplete="off"
              maxLength={120}
              aria-invalid={tempFieldErrors['temp-name'] ? true : undefined}
            />
            <ProfessionalFieldError message={tempFieldErrors['temp-name']} />
          </div>

          <div>
            <label htmlFor="temp-email" className={fieldLabelClass}>E-mail da conta convidada *</label>
            <input
              id="temp-email"
              type="email"
              value={tempEmail}
              onChange={(e) => {
                setTempEmail(e.target.value)
                setTempError(null)
                clearTempFieldError('temp-email')
              }}
              placeholder="conta@exemplo.com"
              className={inputClass}
              autoComplete="off"
              aria-invalid={tempFieldErrors['temp-email'] ? true : undefined}
            />
            <ProfessionalFieldError message={tempFieldErrors['temp-email']} />
          </div>

          <div>
            <label htmlFor="temp-email-confirm" className={fieldLabelClass}>Confirmar e-mail *</label>
            <input
              id="temp-email-confirm"
              type="email"
              value={tempEmailConfirm}
              onChange={(e) => {
                setTempEmailConfirm(e.target.value)
                setTempError(null)
                clearTempFieldError('temp-email-confirm')
              }}
              placeholder="mesmo@email.com"
              className={inputClass}
              autoComplete="off"
              aria-invalid={tempFieldErrors['temp-email-confirm'] ? true : undefined}
            />
            <ProfessionalFieldError message={tempFieldErrors['temp-email-confirm']} />
          </div>

          <div>
            <label className={fieldLabelClass}>
              <span className="flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5" />
                Validade (opcional)
              </span>
            </label>
            <input
              type="datetime-local"
              value={tempExpiresAt}
              onChange={(e) => setTempExpiresAt(e.target.value)}
              className={inputClass}
              min={new Date().toISOString().slice(0, 16)}
            />
            <p className="text-xs text-on-surface-variant/70 dark:text-on-surface-variant/70 mt-1">
              Após essa data o acesso é automaticamente bloqueado. Deixe em branco para acesso indefinido.
            </p>
          </div>

          <div>
            <label htmlFor="temp-template" className={fieldLabelClass}>Perfil de permissões</label>
            <select
              id="temp-template"
              value={tempTemplate}
              onChange={(e) => setTempTemplate(e.target.value as SecretariadoTemplate)}
              className={inputClass}
            >
              <option value="recepcao">Recepção — operacional P (padrão)</option>
              <option value="master">Master — operacional + gestão assistida no B</option>
              <option value="admin">Admin — quase dono (ajuste módulo a módulo depois)</option>
            </select>
            <p className="text-xs text-on-surface-variant/70 mt-1">
              Após o convite, abra o perfil do secretário para ligar ou desligar cada módulo manualmente.
            </p>
          </div>

          <div id="temp-locations">
            <label className={fieldLabelClass}>Unidades da agenda *</label>
            <SecretariadoLocationPicker
              locations={businessLocations}
              selectedIds={tempLocationIds}
              onChange={(ids) => {
                setTempLocationIds(ids)
                setTempError(null)
                clearTempFieldError('temp-locations')
              }}
              disabled={tempPending}
            />
            <ProfessionalFieldError message={tempFieldErrors['temp-locations']} />
          </div>

          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center pt-1">
            <button
              type="submit"
              disabled={tempPending}
              className="w-full sm:w-auto inline-flex justify-center items-center gap-2 text-sm font-semibold text-on-primary px-5 py-3 sm:py-2.5 rounded-xl transition-opacity hover:opacity-90 disabled:opacity-50 cursor-pointer"
              style={{ background: 'linear-gradient(135deg, #005061, #18697d)' }}
            >
              {tempPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              {tempPending ? 'Enviando convite…' : 'Enviar convite'}
            </button>
            <button
              type="button"
              onClick={() => setProfType('select')}
              className="w-full sm:w-auto inline-flex justify-center px-4 py-3 sm:py-2.5 rounded-xl text-sm font-medium text-on-surface-variant dark:text-on-surface-variant hover:bg-surface-container dark:hover:bg-surface-container transition-colors cursor-pointer"
            >
              Voltar
            </button>
          </div>
        </form>
      </div>
    )
  }

  // Normal professional form
  return (
    <div className={`relative w-full min-w-0 flex flex-col py-4 md:py-6 ${mobileFormScrollPaddingClass}`}>
      <div className="relative mb-6 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4 xl:mb-7">
        <div className="min-w-0 flex-1">
          <button
            type="button"
            onClick={() => setProfType('select')}
            className="mb-3 inline-flex items-center gap-1 text-xs font-semibold text-on-surface-variant transition-colors hover:text-on-surface cursor-pointer"
          >
            ← Voltar
          </button>
          <h3 className="text-lg sm:text-xl font-bold text-on-surface">Novo profissional</h3>
          <p className="mt-1 text-sm leading-relaxed text-on-surface-variant">
            Preencha o perfil do novo membro da equipe.
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 sm:pt-0.5">
          <PrimarySaveButton
            formId="add-prof-form"
            disabled={createSubmitDisabled}
            busy={uploadingAvatar || busy || inviteForm.checking}
            label={
              uploadingAvatar
                ? 'Enviando foto…'
                : busy
                  ? 'Salvando…'
                  : inviteForm.checking
                    ? 'Verificando…'
                    : 'Criar profissional'
            }
            icon="create"
          />
          <button
            type="button"
            onClick={() => onDone()}
            aria-label="Fechar"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-on-surface-variant transition-colors hover:bg-surface-container cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {newGeneralError && (
        <div
          data-prof-form-error-banner
          tabIndex={-1}
          className="mb-5 text-sm bg-error-container dark:bg-error-container text-on-error-container dark:text-on-error-container px-4 py-3 rounded-xl"
        >
          {newGeneralError}
        </div>
      )}

      <form id="add-prof-form" onSubmit={handleSubmit} className="space-y-6">
        <ProfessionalFormIdentitySection
          idPrefix="new"
          professionDefault=""
          professionalRegistryDefault=""
          practiceAreasDefault={[]}
          professionDraft={professionDraft}
          onProfessionDraftChange={setProfessionDraft}
          fieldErrors={newFieldErrors}
          onNameInput={() => clearNewFieldError('new-name')}
        />

        <section className={sectionPrimaryClass} data-prof-form-media>
          <fieldset className="min-w-0 space-y-5">
            <FormSectionLegend>Foto e marca</FormSectionLegend>
            <ProfessionalFieldError message={newMediaError} />
            <AvatarUploadField ref={avatarRef} businessId={businessId} />
            <ProfessionalLogoUploadField ref={logoRef} businessId={businessId} />
          </fieldset>
        </section>

        <PublicDescriptionPatientField
          id="public_description-new"
          value={publicDescDraft}
          onChange={(next) => {
            setPublicDescDraft(next)
            clearNewFieldError('public_description-new')
          }}
          error={newFieldErrors['public_description-new']}
        />

        <ProfessionalSocialLinksSection
          idPrefix="new"
          instagramDefault={null}
          facebookDefault={null}
          linkedinDefault={null}
          fieldErrors={newFieldErrors}
        />

        <section className={sectionSecondaryClass}>
          <fieldset className="min-w-0">
            <FormSectionLegend>Contato interno</FormSectionLegend>
            <label htmlFor="phone-new" className={fieldLabelClass}>
              Telefone
              <span className="ml-1.5 text-xs font-medium text-on-surface-variant/70">(opcional)</span>
            </label>
            <p className={`${fieldHintClass} mb-2`}>Uso interno — não aparece na página pública.</p>
            <div className="relative">
              <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-on-surface-variant/50" aria-hidden />
              <input
                id="phone-new"
                name="phone"
                type="tel"
                inputMode="numeric"
                autoComplete="off"
                value={phoneDraft}
                onChange={(e) => {
                  setPhoneDraft(formatBrazilPhoneInput(e.target.value))
                  clearNewFieldError('phone-new')
                }}
                placeholder="(11) 99999-9999"
                className={inputClass + ' pl-10'}
                aria-invalid={newFieldErrors['phone-new'] ? true : undefined}
              />
            </div>
            <ProfessionalFieldError message={newFieldErrors['phone-new']} />
            <label htmlFor="prescription-phone-new" className={`${fieldLabelClass} mt-5`}>
              Telefone para receita
              <span className="ml-1.5 text-xs font-medium text-on-surface-variant/70">(opcional)</span>
            </label>
            <p className={`${fieldHintClass} mb-2`}>
              Aparece no cabeçalho da receita e documentos clínicos. Deixe vazio para não exibir.
            </p>
            <div className="relative">
              <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-on-surface-variant/50" aria-hidden />
              <input
                id="prescription-phone-new"
                name="prescription_phone"
                type="tel"
                inputMode="numeric"
                autoComplete="off"
                value={prescriptionPhoneDraft}
                onChange={(e) => {
                  setPrescriptionPhoneDraft(formatBrazilPhoneInput(e.target.value))
                  clearNewFieldError('prescription-phone-new')
                }}
                placeholder="(11) 99999-9999"
                className={inputClass + ' pl-10'}
                aria-invalid={newFieldErrors['prescription-phone-new'] ? true : undefined}
              />
            </div>
            <ProfessionalFieldError message={newFieldErrors['prescription-phone-new']} />
          </fieldset>
        </section>

        <section className={sectionSecondaryClass}>
          <fieldset className="min-w-0 space-y-4">
            <FormSectionLegend>Convite para acesso ao painel</FormSectionLegend>
            <div>
              <label htmlFor="invite-new" className={fieldLabelClass}>
                E-mail para convite
                <span className="ml-1.5 text-xs font-medium text-on-surface-variant/70">(opcional)</span>
              </label>
              <p className={`${fieldHintClass} mb-2`}>
                Ao salvar, enviamos um convite para vincular a conta ao painel.
              </p>
              <input
                id="invite-new"
                name="invite_email"
                type="email"
                value={inviteForm.value}
                onChange={(e) => {
                  inviteForm.setValue(e.target.value)
                  setInviteEmailPairError(null)
                  clearNewFieldError('invite-new')
                  clearNewFieldError('invite-confirm-new')
                }}
                placeholder="conta@exemplo.com"
                className={inputClass}
                autoComplete="off"
                aria-invalid={newFieldErrors['invite-new'] ? true : undefined}
              />
              <ProfessionalFieldError message={newFieldErrors['invite-new']} />
              <InviteEmailStatusLine result={inviteForm.result} checking={inviteForm.checking} />
            </div>

            {showInviteEmailConfirm && (
              <div>
                <label htmlFor="invite-confirm-new" className={fieldLabelClass}>Confirmar e-mail</label>
                <p className={`${fieldHintClass} mb-2`}>Digite o mesmo e-mail de novo para confirmar.</p>
                <input
                  id="invite-confirm-new"
                  name="invite_email_confirm"
                  type="email"
                  value={inviteEmailConfirm}
                  onChange={(e) => {
                    setInviteEmailConfirm(e.target.value)
                    setInviteEmailPairError(null)
                    clearNewFieldError('invite-confirm-new')
                  }}
                  placeholder="mesmo@email.com"
                  className={inputClass}
                  autoComplete="off"
                  aria-invalid={newFieldErrors['invite-confirm-new'] ? true : undefined}
                />
                <ProfessionalFieldError message={newFieldErrors['invite-confirm-new']} />
              </div>
            )}
          </fieldset>
        </section>

        <div className="flex flex-col-reverse gap-3 border-t border-outline-variant/20 pt-5 sm:flex-row sm:items-center sm:justify-end">
          <PrimarySaveButton
            formId="add-prof-form"
            disabled={createSubmitDisabled}
            busy={uploadingAvatar || busy || inviteForm.checking}
            label={
              uploadingAvatar
                ? 'Enviando foto…'
                : busy
                  ? 'Salvando…'
                  : inviteForm.checking
                    ? 'Verificando e-mail…'
                    : 'Criar profissional'
            }
            icon="create"
          />
          <button
            type="button"
            onClick={() => onDone()}
            className="inline-flex justify-center rounded-xl px-4 py-2.5 text-sm font-medium text-on-surface-variant transition-colors hover:bg-surface-container cursor-pointer"
          >
            Cancelar
          </button>
        </div>
      </form>
    </div>
  )
}

function sortProfessionals(list: Professional[]) {
  return [...list].sort((a, b) => {
    if (a.is_active !== b.is_active) return a.is_active ? -1 : 1
    return a.name.localeCompare(b.name, 'pt-BR')
  })
}

type ProfessionalSetupProps = {
  scheduleOk: boolean
  servicesOk: boolean
  prontuarioOk: boolean
}

type ProfessionalItemHandlers = ProfessionalSetupProps & {
  onEdit: (professional: Professional) => void
}

function professionalInitials(name: string) {
  return name
    .split(' ')
    .map((word) => word[0] ?? '')
    .join('')
    .slice(0, 2)
    .toUpperCase()
}

function ProfessionalAvatar({ professional }: { professional: Professional }) {
  const avatarUrl = getProfessionalAvatarUrl(professional)
  const initials = professionalInitials(professional.name)

  return (
    <div className="relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-surface-container-high ring-2 ring-surface-container-lowest sm:h-11 sm:w-11">
      {avatarUrl ? (
        <Image
          src={avatarUrl}
          alt={professional.name}
          fill
          className="object-cover"
          sizes="44px"
          unoptimized
        />
      ) : (
        <span className="flex h-full w-full items-center justify-center bg-primary-fixed/30 text-xs font-bold text-primary dark:bg-primary/20 dark:text-primary">
          {initials}
        </span>
      )}
    </div>
  )
}

function ProfessionalGeneralLockAlert({ className = '' }: { className?: string }) {
  return (
    <div
      role="status"
      className={`rounded-xl border border-error/35 bg-error/10 px-3 py-2.5 text-xs leading-relaxed text-on-surface ${className}`}
    >
      <p className="flex items-center gap-1.5 font-semibold text-error">
        <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden />
        Trava geral ativa
      </p>
      <p className="mt-1 text-on-surface-variant">
        Paciente e profissional não recebem WhatsApp automático nos agendamentos deste profissional.
      </p>
    </div>
  )
}

function ProfessionalMeta({
  professional,
  scheduleOk,
  servicesOk,
  prontuarioOk,
}: { professional: Professional } & ProfessionalSetupProps) {
  return (
    <div className="min-w-0 flex-1">
      <div className="flex flex-wrap items-center gap-1.5">
        <h3 className="min-w-0 truncate text-sm font-bold text-on-surface">{professional.name}</h3>
        <span
          className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase ${
            professional.is_active
              ? 'bg-green-500/12 text-green-700 dark:text-green-300'
              : 'bg-surface-container-high text-on-surface-variant'
          }`}
        >
          {professional.is_active ? 'Ativo' : 'Inativo'}
        </span>
        {professional.is_active && !professional.show_on_public_page ? (
          <span className="inline-flex items-center gap-0.5 rounded-full bg-surface-container-high px-1.5 py-0.5 text-[9px] font-bold uppercase text-on-surface-variant">
            <EyeOff className="h-2.5 w-2.5 shrink-0" aria-hidden />
            Página pública off
          </span>
        ) : null}
        {isSecretariadoProfessionalType(professional.professional_type) ? (
          <span className="inline-flex items-center gap-0.5 rounded-full bg-secondary/15 px-1.5 py-0.5 text-[10px] font-semibold text-secondary dark:bg-secondary/20 dark:text-secondary">
            <ClipboardList className="h-2.5 w-2.5 shrink-0" aria-hidden />
            {SECRETARIADO_LABEL}
          </span>
        ) : null}
        {!professional.booking_notifications_enabled ? (
          <span className="inline-flex items-center gap-0.5 rounded-full bg-error/12 px-1.5 py-0.5 text-[9px] font-bold uppercase text-error">
            <Lock className="h-2.5 w-2.5 shrink-0" aria-hidden />
            Trava geral
          </span>
        ) : !professional.advance_reminders_enabled ? (
          <span className="rounded-full bg-surface-container-high px-1.5 py-0.5 text-[9px] font-bold uppercase text-on-surface-variant">
            Lembretes off
          </span>
        ) : !professional.agenda_preview_enabled ? (
          <span className="rounded-full bg-surface-container-high px-1.5 py-0.5 text-[9px] font-bold uppercase text-on-surface-variant">
            Agenda off
          </span>
        ) : null}
      </div>
      {professional.specialty ? (
        <p className="mt-0.5 truncate text-xs leading-relaxed text-on-surface-variant">
          {professional.specialty}
        </p>
      ) : null}
      <ProfessionalSetupStatusChips
        professional={professional}
        scheduleOk={scheduleOk}
        servicesOk={servicesOk}
        prontuarioOk={prontuarioOk}
      />
    </div>
  )
}

function ProfessionalItemActions({
  professional,
  onEdit,
  compact = false,
}: {
  professional: Professional
  onEdit: (professional: Professional) => void
  compact?: boolean
}) {
  const btnPad = compact ? 'py-1.5' : 'py-2.5 sm:py-1.5'

  return (
    <>
      <button
        type="button"
        onClick={() => onEdit(professional)}
        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-primary px-3 text-xs font-semibold text-on-primary transition-opacity hover:opacity-90 ${btnPad}`}
      >
        <UserCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden />
        Editar perfil
      </button>
      {isSecretariadoProfessionalType(professional.professional_type) ? (
        <Link
          href={gestaoSecretariadoProfilePath(professional.id)}
          className={`inline-flex cursor-pointer items-center gap-1 rounded-xl border border-secondary/35 bg-secondary/[0.06] px-3 text-xs font-semibold text-secondary transition-colors hover:border-secondary/50 hover:bg-secondary/10 ${btnPad}`}
        >
          <Shield className="h-3.5 w-3.5 shrink-0" aria-hidden />
          Perfil de permissões
        </Link>
      ) : (
        <Link
          href={`/b/dashboard/professionals/${professional.id}/manage`}
          className={`inline-flex cursor-pointer items-center gap-1 rounded-xl border border-outline-variant/40 px-3 text-xs font-semibold text-on-surface-variant transition-colors hover:border-primary/30 hover:bg-primary/5 hover:text-primary ${btnPad}`}
        >
          <CalendarClock className="h-3.5 w-3.5 shrink-0" aria-hidden />
          Agenda e gestão
        </Link>
      )}
    </>
  )
}

function ProfessionalCardLogoHeader({ professional }: { professional: Professional }) {
  const logoUrl = getProfessionalLogoUrl(professional)
  const logoLayout = normalizeLogoLayout(professional.logo_layout)

  if (logoUrl) {
    return (
      <div
        className={`relative flex w-full shrink-0 items-center justify-center overflow-hidden border-b border-outline-variant/20 bg-white ${
          logoLayout === 'horizontal' ? 'h-20 px-4 py-2' : 'h-24 px-3 py-2'
        }`}
      >
        <div className="relative flex h-full w-full min-h-0 items-center justify-center">
          <LandingLogoImage
            src={logoUrl}
            alt={`Logo de ${professional.name}`}
            layout={logoLayout}
            variant="card"
          />
        </div>
        <div
          className={`absolute inset-x-0 bottom-0 h-0.5 ${
            professional.is_active ? 'bg-green-500/60' : 'bg-outline-variant/30'
          }`}
          aria-hidden
        />
      </div>
    )
  }

  return (
    <div
      className={`h-0.5 w-full shrink-0 ${
        professional.is_active ? 'bg-green-500/60' : 'bg-outline-variant/30'
      }`}
      aria-hidden
    />
  )
}

function ProfessionalCard({
  professional,
  onEdit,
  scheduleOk,
  servicesOk,
  prontuarioOk,
}: { professional: Professional } & ProfessionalItemHandlers) {
  return (
    <li
      className={`group relative flex flex-col overflow-hidden rounded-2xl border bg-surface-container-lowest shadow-sm transition-shadow hover:shadow-lg dark:bg-surface-container-low/30 ${
        professional.is_active
          ? 'border-outline-variant/30 shadow-[0_2px_12px_rgba(0,80,97,0.07)]'
          : 'border-outline-variant/20 opacity-80'
      }`}
    >
      <ProfessionalCardLogoHeader professional={professional} />

      <div className="flex flex-1 flex-col p-5">
        <div className="flex min-w-0 items-start gap-3">
          <ProfessionalAvatar professional={professional} />
          <ProfessionalMeta
            professional={professional}
            scheduleOk={scheduleOk}
            servicesOk={servicesOk}
            prontuarioOk={prontuarioOk}
          />
        </div>

        {!professional.booking_notifications_enabled ? (
          <ProfessionalGeneralLockAlert className="mt-3" />
        ) : null}

        <div className="mt-4 flex flex-wrap gap-2">
          <ProfessionalItemActions professional={professional} onEdit={onEdit} />
        </div>
      </div>
    </li>
  )
}

function ProfessionalListRow({
  professional,
  onEdit,
  scheduleOk,
  servicesOk,
  prontuarioOk,
}: { professional: Professional } & ProfessionalItemHandlers) {
  return (
    <li
      className={`rounded-xl border bg-surface-container-lowest transition-colors hover:border-primary/25 hover:bg-primary/[0.02] dark:bg-surface-container-low/30 ${
        professional.is_active ? 'border-outline-variant/35' : 'border-outline-variant/20 opacity-80'
      }`}
    >
      <div className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:gap-4 sm:p-4">
        <div className="min-w-0 flex-1 space-y-3">
          <div className="flex min-w-0 items-start gap-3">
            <ProfessionalAvatar professional={professional} />
            <ProfessionalMeta
              professional={professional}
              scheduleOk={scheduleOk}
              servicesOk={servicesOk}
              prontuarioOk={prontuarioOk}
            />
          </div>
          {!professional.booking_notifications_enabled ? <ProfessionalGeneralLockAlert /> : null}
        </div>
        <div className="flex flex-wrap gap-2 border-t border-outline-variant/20 pt-3 sm:shrink-0 sm:border-t-0 sm:pt-0">
          <ProfessionalItemActions professional={professional} onEdit={onEdit} compact />
        </div>
      </div>
    </li>
  )
}

function ArchivedProfessionalRow({ professional }: { professional: ArchivedProfessionalSummary }) {
  const deletedLabel = new Date(professional.deleted_at).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })

  return (
    <li className="rounded-xl border border-outline-variant/30 bg-surface-container-low/50 opacity-90">
      <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-outline-variant/15 text-outline">
            <Archive className="h-4 w-4" aria-hidden />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-on-surface">{professional.name}</p>
            <p className="text-xs text-on-surface-variant">
              Excluído em {deletedLabel} · histórico preservado
            </p>
          </div>
        </div>
        <Link
          href={`/p/dashboard/patients/archive/${encodeURIComponent(professional.id)}`}
          className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-primary/35 bg-primary/8 px-3 py-2 text-xs font-semibold text-primary transition-colors hover:bg-primary/12"
        >
          <Users className="h-3.5 w-3.5 shrink-0" aria-hidden />
          Ver pacientes (somente leitura)
        </Link>
      </div>
    </li>
  )
}

function ArchivedProfessionalsSection({
  archivedProfessionals,
}: {
  archivedProfessionals: ArchivedProfessionalSummary[]
}) {
  if (archivedProfessionals.length === 0) return null

  return (
    <section className="mt-8 space-y-3 border-t border-outline-variant/25 pt-6">
      <div>
        <p className="text-[10px] font-extrabold uppercase tracking-widest text-outline">Arquivo</p>
        <h3 className="mt-1 text-sm font-bold text-on-surface">Profissionais excluídos com histórico</h3>
        <p className="mt-1 text-xs leading-relaxed text-on-surface-variant">
          Perfis com atendimentos concluídos permanecem aqui para consulta das fichas e agendamentos — sem edição.
        </p>
      </div>
      <ul className="space-y-2" aria-label="Profissionais arquivados">
        {archivedProfessionals.map((professional) => (
          <ArchivedProfessionalRow key={professional.id} professional={professional} />
        ))}
      </ul>
    </section>
  )
}

function ProfessionalsStatsGrid({ professionals }: { professionals: Professional[] }) {
  const total = professionals.length
  const activeCount = professionals.filter((professional) => professional.is_active).length
  const inactiveCount = total - activeCount
  const linkedCount = professionals.filter((professional) => Boolean(professional.linked_user_email)).length
  const pendingInvites = professionals.filter(
    (professional) => !professional.linked_user_email && Boolean(professional.pendingInvite),
  ).length

  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
      <div className="rounded-xl border border-green-600/20 bg-green-500/8 p-4 dark:bg-green-500/10">
        <p className="text-[10px] font-extrabold uppercase tracking-widest text-on-surface-variant/70">Ativos</p>
        <p className="mt-1.5 text-2xl font-bold leading-none tabular-nums text-green-700 dark:text-green-300">{activeCount}</p>
        <p className="mt-1 text-[11px] leading-snug text-on-surface-variant/80">
          {activeCount === 1 ? 'Disponível na agenda' : 'Disponíveis na agenda'}
        </p>
      </div>
      <div className="rounded-xl border border-outline-variant/30 bg-surface-container-lowest/80 p-4 dark:bg-surface-container-low/30">
        <p className="text-[10px] font-extrabold uppercase tracking-widest text-on-surface-variant/70">Inativos</p>
        <p className="mt-1.5 text-2xl font-bold leading-none tabular-nums text-on-surface">{inactiveCount}</p>
        <p className="mt-1 text-[11px] leading-snug text-on-surface-variant/80">
          {inactiveCount === 0 ? 'Todos ativos' : 'Ocultos no agendamento'}
        </p>
      </div>
      <div className="col-span-2 lg:col-span-1 rounded-xl border border-primary/25 bg-primary/8 dark:bg-primary/10 p-4">
        <p className="text-[10px] font-extrabold uppercase tracking-widest text-primary flex items-center gap-1">
          <UserCircle2 className="w-3 h-3" aria-hidden /> Equipe
        </p>
        <p className="mt-1.5 text-sm font-bold text-on-surface truncate leading-tight tabular-nums">
          {total} {total === 1 ? 'profissional' : 'profissionais'}
        </p>
        <p className="mt-1 text-[11px] text-on-surface-variant/80 leading-snug">
          {linkedCount} vinculado{linkedCount === 1 ? '' : 's'}
          {pendingInvites > 0
            ? ` · ${pendingInvites} convite${pendingInvites === 1 ? '' : 's'} pendente${pendingInvites === 1 ? '' : 's'}`
            : ''}
        </p>
      </div>
    </div>
  )
}

function ProfessionalsDashboardPanel({
  professionals,
  archivedProfessionals,
  onAdd,
  onEdit,
  professionalsWithSchedule,
  professionalsWithServices,
  hasActiveProntuarioSchemas,
  planGate,
  secretaryGate,
}: {
  professionals: Professional[]
  archivedProfessionals: ArchivedProfessionalSummary[]
  onAdd: () => void
  onEdit: (professional: Professional) => void
  professionalsWithSchedule: ReadonlySet<string>
  professionalsWithServices: ReadonlySet<string>
  hasActiveProntuarioSchemas: boolean
  planGate: PlanResourceAddGate
  secretaryGate: PlanResourceAddGate
}) {
  const plan = useDashboardPlan()
  const showBasicoBadge = Boolean(plan && !plan.features.professional_invite)
  const planBadge = showBasicoBadge ? <SidebarPlanTierHint label="Pro" inline /> : null

  const ordered = sortProfessionals(professionals)
  const total = ordered.length
  const canOpenAdd = canAddPlanResource(planGate) || canAddPlanResource(secretaryGate)
  const { mode: viewMode, setMode: setViewMode, hydrated } = usePersistedViewMode(
    PROFESSIONALS_VIEW_STORAGE_KEY,
    'cards',
  )

  if (total === 0) {
    return (
      <div id="painel-profissionais" className="scroll-mt-20 space-y-5">
        <BListPageHero
          title="Profissionais"
          description="Cadastre os profissionais da clínica, organize perfis e mantenha a equipe disponível para agendamento."
          icon={UserCircle2}
          kicker="Equipe clínica"
          titleAddon={planBadge}
        />
        <section
          className="rounded-2xl border border-outline-variant/35 bg-surface-container-lowest/90 p-4 shadow-[0_2px_12px_rgba(0,80,97,0.05)] dark:border-outline-variant/25 dark:bg-surface-container-low/40 sm:p-5"
          aria-label="Resumo"
        >
          <h2 className="mb-3 text-[10px] font-extrabold uppercase tracking-widest text-on-surface-variant/75">
            Resumo
          </h2>
          <div className="space-y-3">
            <PlanLimitUsageBar label="Profissionais" used={planGate.used} limit={planGate.limit} />
            <PlanLimitUsageBar label="Secretariado" used={secretaryGate.used} limit={secretaryGate.limit} />
          </div>
        </section>
        <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-outline-variant/40 bg-surface-container/20 px-4 py-14 text-center dark:bg-surface-container/10 sm:px-8 sm:py-20">
          <span
            className="mb-5 flex h-16 w-16 items-center justify-center rounded-2xl"
            style={{ background: 'linear-gradient(135deg, rgba(0,80,97,0.12), rgba(24,105,125,0.06))' }}
            aria-hidden
          >
            <UserCircle2 className="h-8 w-8 text-primary" />
          </span>
          <h2 className="mb-2 text-lg font-bold text-on-surface">Nenhum profissional cadastrado</h2>
          <p className="mb-6 max-w-sm text-sm leading-relaxed text-on-surface-variant">
            Monte sua equipe para liberar profissionais no agendamento e acessar a área de agenda e gestão.
          </p>
          {canOpenAdd ? (
            <button
              type="button"
              onClick={onAdd}
              className="inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold text-on-primary shadow-md hover:opacity-90 cursor-pointer"
              style={{ background: 'linear-gradient(135deg, #005061, #18697d)' }}
            >
              <Plus className="h-4 w-4" aria-hidden />
              Cadastrar primeiro profissional
            </button>
          ) : null}
        </div>
        <ArchivedProfessionalsSection archivedProfessionals={archivedProfessionals} />
      </div>
    )
  }

  return (
    <BListPageLayout
      id="painel-profissionais"
      title="Profissionais"
      description="Gerencie a equipe da clínica, convites de acesso e disponibilidade no agendamento."
      ctaLabel="Novo profissional"
      onAdd={onAdd}
      listTitle="Profissionais cadastrados"
      listCount={total}
      heroIcon={UserCircle2}
      heroKicker="Equipe clínica"
      heroTitleAddon={planBadge}
      hideCta={!canOpenAdd}
      stats={
        <div className="space-y-3">
          <PlanLimitUsageBar label="Profissionais" used={planGate.used} limit={planGate.limit} />
          <PlanLimitUsageBar label="Secretariado" used={secretaryGate.used} limit={secretaryGate.limit} />
          <ProfessionalsStatsGrid professionals={ordered} />
        </div>
      }
      listToolbar={
        <ListViewModeToggle mode={viewMode} onChange={setViewMode} hydrated={hydrated} />
      }
    >
      {!hydrated ? (
        <div
          className="min-h-[24rem] grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3"
          aria-busy="true"
          aria-label="Carregando visualização"
        >
          {Array.from({ length: Math.min(total, 6) }, (_, i) => (
            <div
              key={i}
              className="h-36 animate-pulse rounded-2xl bg-surface-container-high/60"
            />
          ))}
        </div>
      ) : viewMode === 'list' ? (
        <ul className="flex min-h-[24rem] flex-col gap-2" aria-label="Profissionais cadastrados em lista">
          {ordered.map((professional) => (
            <ProfessionalListRow
              key={professional.id}
              professional={professional}
              onEdit={onEdit}
              scheduleOk={professionalsWithSchedule.has(professional.id)}
              servicesOk={professionalsWithServices.has(professional.id)}
              prontuarioOk={hasActiveProntuarioSchemas}
            />
          ))}
        </ul>
      ) : (
        <ul
          className="grid min-h-[24rem] grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3"
          aria-label="Profissionais cadastrados em cards"
        >
          {ordered.map((professional) => (
            <ProfessionalCard
              key={professional.id}
              professional={professional}
              onEdit={onEdit}
              scheduleOk={professionalsWithSchedule.has(professional.id)}
              servicesOk={professionalsWithServices.has(professional.id)}
              prontuarioOk={hasActiveProntuarioSchemas}
            />
          ))}
        </ul>
      )}
      <ArchivedProfessionalsSection archivedProfessionals={archivedProfessionals} />
    </BListPageLayout>
  )
}

type Mode =
  | { type: 'idle' }
  | { type: 'add' }
  | { type: 'edit'; professional: Professional }

const PROFESSIONALS_BASE = '/b/dashboard/professionals'

export function ProfessionalsManager({
  professionals,
  archivedProfessionals: initialArchived,
  businessId,
  businessLocations,
  professionalsWithSchedule,
  professionalsWithServices,
  hasActiveProntuarioSchemas,
  planGate,
  secretaryGate,
}: {
  professionals: Professional[]
  archivedProfessionals: ArchivedProfessionalSummary[]
  businessId: string
  businessLocations: SecretariadoLocationOption[]
  professionalsWithSchedule: ReadonlySet<string>
  professionalsWithServices: ReadonlySet<string>
  hasActiveProntuarioSchemas: boolean
  planGate: PlanResourceAddGate
  secretaryGate: PlanResourceAddGate
}) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [mode, setMode] = useState<Mode>({ type: 'idle' })
  const [list, setList] = useState<Professional[]>(professionals)
  const [archivedList, setArchivedList] = useState<ArchivedProfessionalSummary[]>(initialArchived)
  const [limitDialogOpen, setLimitDialogOpen] = useState(false)
  const [limitDialogMessage, setLimitDialogMessage] = useState('')
  const [limitDialogTitle, setLimitDialogTitle] = useState('Limite do plano atingido')

  const canOpenAdd = canAddPlanResource(planGate) || canAddPlanResource(secretaryGate)

  const showAddBlockedDialog = (gate: PlanResourceAddGate, resourcePlural: string) => {
    setLimitDialogTitle(getPlanAddBlockedDialogTitle(gate))
    setLimitDialogMessage(getPlanAddBlockedMessage(gate, resourcePlural))
    setLimitDialogOpen(true)
  }

  useEffect(() => {
    setList(professionals)
  }, [professionals])

  useEffect(() => {
    setArchivedList(initialArchived)
  }, [initialArchived])

  useEffect(() => {
    const nova = searchParams.get('nova') === '1'
    const profissionalId = searchParams.get('profissional')

    if (nova) {
      if (!canOpenAdd) {
        router.replace(PROFESSIONALS_BASE, { scroll: false })
        setMode({ type: 'idle' })
        return
      }
      setMode({ type: 'add' })
      return
    }

    if (profissionalId) {
      const professional = list.find((p) => p.id === profissionalId)
      if (professional) {
        setMode({ type: 'edit', professional })
      } else {
        setMode({ type: 'idle' })
      }
      return
    }

    setMode({ type: 'idle' })
  }, [searchParams, list, canOpenAdd, router])

  const isPanelOpen = mode.type === 'add' || mode.type === 'edit'

  const openAdd = () => {
    if (!canOpenAdd) {
      const gate = !canAddPlanResource(planGate) ? planGate : secretaryGate
      const resource = !canAddPlanResource(planGate) ? 'profissionais' : 'perfis de secretariado'
      showAddBlockedDialog(gate, resource)
      return
    }
    router.replace(`${PROFESSIONALS_BASE}?nova=1`, { scroll: false })
  }

  const openEdit = (professional: Professional) => {
    router.replace(`${PROFESSIONALS_BASE}?profissional=${professional.id}`, { scroll: false })
  }

  const closePanel = () => {
    router.replace(PROFESSIONALS_BASE, { scroll: false })
  }

  const handleAdded = (prof?: Professional) => {
    if (prof) setList((prev) => [...prev, prof])
    router.replace(PROFESSIONALS_BASE, { scroll: false })
  }

  const handleSaved = (prof: Professional, options?: { returnToList?: boolean }) => {
    setList((prev) => prev.map((p) => (p.id === prof.id ? prof : p)))
    if (options?.returnToList) {
      setMode({ type: 'idle' })
      router.replace(PROFESSIONALS_BASE, { scroll: false })
      return
    }
    setMode((prev) =>
      prev.type === 'edit' && prev.professional.id === prof.id
        ? { type: 'edit', professional: prof }
        : prev,
    )
    router.replace(`${PROFESSIONALS_BASE}?profissional=${prof.id}`, { scroll: false })
  }

  const handleDeleted = (id: string, mode: 'removed' | 'archived') => {
    const removed = list.find((p) => p.id === id)
    setList((prev) => prev.filter((p) => p.id !== id))
    if (mode === 'archived' && removed) {
      setArchivedList((prev) => [
        {
          id: removed.id,
          name: removed.name,
          avatar_url: removed.avatar_url,
          deleted_at: new Date().toISOString(),
        },
        ...prev.filter((p) => p.id !== id),
      ])
    }
    setMode({ type: 'idle' })
    router.replace(PROFESSIONALS_BASE, { scroll: false })
    router.refresh()
  }

  const handleToggled = (id: string, isActive: boolean) => {
    setList((prev) => prev.map((p) => (p.id === id ? { ...p, is_active: isActive } : p)))
    setMode((prev) =>
      prev.type === 'edit' && prev.professional.id === id
        ? { type: 'edit', professional: { ...prev.professional, is_active: isActive } }
        : prev,
    )
  }

  const handlePublicVisibilityToggled = (id: string, showOnPublic: boolean) => {
    setList((prev) =>
      prev.map((p) => (p.id === id ? { ...p, show_on_public_page: showOnPublic } : p)),
    )
    setMode((prev) =>
      prev.type === 'edit' && prev.professional.id === id
        ? {
            type: 'edit',
            professional: { ...prev.professional, show_on_public_page: showOnPublic },
          }
        : prev,
    )
  }

  return (
    <>
      <DashboardPageContainer className="min-w-0 gap-5">
        <BSetupWizardStepBannerGate />
        {!isPanelOpen && (
          <ProfessionalsDashboardPanel
            professionals={list}
            archivedProfessionals={archivedList}
            onAdd={openAdd}
            onEdit={openEdit}
            professionalsWithSchedule={professionalsWithSchedule}
            professionalsWithServices={professionalsWithServices}
            hasActiveProntuarioSchemas={hasActiveProntuarioSchemas}
            planGate={planGate}
            secretaryGate={secretaryGate}
          />
        )}

        {mode.type === 'add' && (
          <AddPanel
            key={businessId}
            businessId={businessId}
            businessLocations={businessLocations}
            planGate={planGate}
            secretaryGate={secretaryGate}
            onBlocked={showAddBlockedDialog}
            onDone={handleAdded}
          />
        )}

        {mode.type === 'edit' && (
          <EditPanel
            key={mode.professional.id}
            professional={mode.professional}
            businessId={businessId}
            businessLocations={businessLocations}
            onClose={closePanel}
            onSaved={handleSaved}
            onDeleted={(deleteMode) => handleDeleted(mode.professional.id, deleteMode)}
            onToggled={(isActive) => handleToggled(mode.professional.id, isActive)}
            onPublicVisibilityToggled={(showOnPublic) =>
              handlePublicVisibilityToggled(mode.professional.id, showOnPublic)
            }
          />
        )}

        {!isPanelOpen && <BModuleQuickLinks context="professionals" />}
      </DashboardPageContainer>

      <PlanScaleLimitDialog
        open={limitDialogOpen}
        onClose={() => setLimitDialogOpen(false)}
        title={limitDialogTitle}
        message={limitDialogMessage}
        motivo="professionals"
      />
    </>
  )
}
