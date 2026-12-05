'use client'

import { useState, useRef, useCallback } from 'react'
import { updateBusinessProfile, type ProfileFormState } from '@/lib/actions/business'
import { ImageUploader, type ImageUploaderHandle } from './ImageUploader'
import {
  Phone,
  Mail,
  Globe,
  Instagram,
  Facebook,
  Building2,
} from 'lucide-react'
import { normalizePracticeAreas } from '@/lib/professional-display'
import {
  type ProfileBusiness,
  inputClass,
  formatBrazilPhone,
} from './profileFormShared'
import { ProfileField } from './ProfileField'
import { useProfileFormAutoSave } from './profileFormAutoSave'
import { ProfileAutoSaveStatus } from './ProfileAutoSaveStatus'
import { PublicPageTemplateBlock } from './PublicPageTemplateBlock'
import type { PublicPageTemplate } from '@/lib/actions/business'
import { discardUncommittedBusinessAsset } from '@/lib/storage/pending-business-asset-client'
import type { LandingLogoLayout } from '@/lib/landing-types'
import { normalizeLogoLayout } from '@/lib/logo-layout'

interface Props {
  business: ProfileBusiness
  template: PublicPageTemplate
  canLandingCustomize?: boolean
}

export function SharedProfileForm({ business, template, canLandingCustomize = true }: Props) {
  const [phone, setPhone] = useState(formatBrazilPhone(business.phone ?? ''))
  const [whatsapp, setWhatsapp] = useState(formatBrazilPhone(business.whatsapp ?? ''))
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [avatarLayout, setAvatarLayout] = useState<LandingLogoLayout>(() =>
    normalizeLogoLayout(business.avatar_layout),
  )
  const formRef = useRef<HTMLFormElement>(null)
  const avatarRef = useRef<ImageUploaderHandle>(null)
  const avatarLayoutRef = useRef(avatarLayout)
  avatarLayoutRef.current = avatarLayout
  const practiceAreas = normalizePracticeAreas(business.practice_areas)

  const performSave = useCallback(async (): Promise<ProfileFormState> => {
    const form = formRef.current
    if (!form) return { success: true }

    const name = (form.querySelector('[name="name"]') as HTMLInputElement | null)?.value?.trim()
    const phoneValue = (form.querySelector('[name="phone"]') as HTMLInputElement | null)?.value?.trim()
    if (!name || !phoneValue) return { success: true }

    setUploadError(null)

    try {
      const avatarResult = await avatarRef.current?.getUrl()
      const avatarUrl = avatarResult !== undefined ? avatarResult : business.avatar_url

      const formData = new FormData(form)
      formData.set('avatar_url', avatarUrl ?? '')
      formData.set('avatar_layout', avatarLayoutRef.current)
      formData.set('banner_url', business.banner_url ?? '')
      formData.set('profession', business.profession ?? business.specialty ?? '')
      for (const area of practiceAreas) formData.append('practice_areas', area)
      formData.set('description', business.description ?? '')

      const result = await updateBusinessProfile(undefined, formData)
      if (result && 'error' in result) {
        discardUncommittedBusinessAsset(business.avatar_url, avatarUrl)
      }
      return result
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao enviar imagem. Tente novamente.'
      setUploadError(msg)
      return { error: msg }
    }
  }, [business, practiceAreas])

  const { status: saveStatus, errorMessage: saveError, forceSave } = useProfileFormAutoSave({
    formRef,
    save: performSave,
  })

  const handleImagePendingChange = useCallback(() => {
    setUploadError(null)
    forceSave()
  }, [forceSave])

  const handleLayoutChange = useCallback(
    (next: LandingLogoLayout) => {
      setAvatarLayout(next)
      avatarLayoutRef.current = next
      setUploadError(null)
      forceSave()
    },
    [forceSave],
  )

  const handleLayoutInferred = useCallback((next: LandingLogoLayout) => {
    setAvatarLayout(next)
    avatarLayoutRef.current = next
  }, [])

  const displayError = uploadError ?? saveError

  return (
    <form
      ref={formRef}
      onSubmit={(e) => e.preventDefault()}
      className="space-y-6"
    >
      <ProfileAutoSaveStatus
        status={displayError ? 'error' : saveStatus}
        errorMessage={displayError}
      />

      <section className="rounded-3xl border border-outline-variant/50 bg-surface-container-lowest p-4 shadow-[0_8px_20px_rgba(0,80,97,0.07)] space-y-5 sm:p-6">
        <h2 className="text-sm font-extrabold text-on-surface flex items-center gap-2">
          <Building2 className="w-4 h-4 text-primary" />
          Identidade do negócio
        </h2>

        <PublicPageTemplateBlock initialTemplate={template} canSelectLanding={canLandingCustomize} />

        <ProfileField label="Nome do negócio *">
          <div className="relative">
            <Building2 className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-outline" />
            <input name="name" type="text" required defaultValue={business.name} placeholder="Ex: Clínica Visão Plena" className={inputClass + ' pl-10'} />
          </div>
        </ProfileField>
        <div>
          <label className="block text-sm font-medium text-on-surface-variant mb-2">Logo / foto do negócio</label>
          <p className="text-xs text-outline mb-2">Usado na Agenda simplificada. No Site completo, configure logos separados em Aparência.</p>
          <div className="space-y-3">
            <ImageUploader
              ref={avatarRef}
              value={business.avatar_url}
              userId={business.user_id}
              type="avatar"
              layout={avatarLayout}
              onLayoutInferred={handleLayoutInferred}
              onPendingChange={handleImagePendingChange}
            />
            <fieldset>
              <legend className="mb-2 text-[11px] font-semibold text-on-surface">Formato</legend>
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    { id: 'square' as const, label: 'Quadrado' },
                    { id: 'horizontal' as const, label: 'Retangular' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleLayoutChange(opt.id)}
                    aria-pressed={avatarLayout === opt.id}
                    className={[
                      'cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-bold transition-colors',
                      avatarLayout === opt.id
                        ? 'border-primary bg-primary/10 text-primary'
                        : 'border-outline-variant/50 text-on-surface-variant hover:border-primary/40',
                    ].join(' ')}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <p className="mt-1.5 text-[10px] leading-snug text-on-surface-variant/75">
                Detectamos automaticamente ao enviar; escolha Retangular se a arte for mais larga do que alta.
              </p>
            </fieldset>
          </div>
        </div>
      </section>

      <section className="rounded-3xl border border-outline-variant/50 bg-surface-container-lowest p-4 shadow-[0_8px_20px_rgba(0,80,97,0.07)] space-y-4 sm:p-6">
        <h2 className="text-sm font-extrabold text-on-surface flex items-center gap-2">
          <Phone className="w-4 h-4 text-primary" />
          Contato
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <ProfileField label="Telefone *">
            <div className="relative">
              <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-outline" />
              <input name="phone" type="tel" required value={phone} onChange={e => setPhone(formatBrazilPhone(e.target.value))} placeholder="(11) 99999-9999" className={inputClass + ' pl-10'} />
            </div>
          </ProfileField>
          <ProfileField label="WhatsApp" hint="opcional">
            <div className="relative">
              <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-outline" />
              <input name="whatsapp" type="tel" value={whatsapp} onChange={e => setWhatsapp(formatBrazilPhone(e.target.value))} placeholder="(11) 99999-9999" className={inputClass + ' pl-10'} />
            </div>
          </ProfileField>
        </div>
        <ProfileField
          label="E-mail de contato"
          hint="opcional — preencha só se quiser exibir na página pública; não usamos login nem CNPJ aqui"
        >
          <div className="relative">
            <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-outline" />
            <input
              name="email"
              type="email"
              autoComplete="off"
              defaultValue={business.email ?? ''}
              placeholder="contato@clinica.com"
              className={inputClass + ' pl-10'}
            />
          </div>
        </ProfileField>
      </section>

      <section className="rounded-3xl border border-outline-variant/50 bg-surface-container-lowest p-4 shadow-[0_8px_20px_rgba(0,80,97,0.07)] space-y-4 sm:p-6">
        <h2 className="text-sm font-extrabold text-on-surface flex items-center gap-2">
          <Globe className="w-4 h-4 text-primary" />
          Site e redes sociais
        </h2>
        <ProfileField label="Site" hint="opcional">
          <div className="relative">
            <Globe className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-outline" />
            <input name="website" type="url" defaultValue={business.website ?? ''} placeholder="https://minhaclinica.com.br" className={inputClass + ' pl-10'} />
          </div>
        </ProfileField>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <ProfileField label="Instagram" hint="apenas o @usuario">
            <div className="relative">
              <Instagram className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-outline" />
              <input name="instagram" type="text" defaultValue={business.instagram ?? ''} placeholder="minha_clinica" className={inputClass + ' pl-10'} />
            </div>
          </ProfileField>
          <ProfileField label="Facebook" hint="opcional">
            <div className="relative">
              <Facebook className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-outline" />
              <input name="facebook" type="text" defaultValue={business.facebook ?? ''} placeholder="minha.clinica" className={inputClass + ' pl-10'} />
            </div>
          </ProfileField>
        </div>
      </section>

    </form>
  )
}
