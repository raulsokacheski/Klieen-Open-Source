'use client'

import { useState, useRef, useCallback, useEffect } from 'react'
import { updateBusinessProfile, type ProfileFormState } from '@/lib/actions/business'
import { ImageUploader, type ImageUploaderHandle } from './ImageUploader'
import {
  AlignLeft,
  Stethoscope,
  Camera,
} from 'lucide-react'
import { ProfessionPresetField } from '@/components/ProfessionPresetField'
import { PracticeAreasPresetField } from '@/components/PracticeAreasPresetField'
import { normalizePracticeAreas } from '@/lib/professional-display'
import { type ProfileBusiness, inputClass } from './profileFormShared'
import { ProfileField } from './ProfileField'
import { useProfileFormAutoSave } from './profileFormAutoSave'
import { ProfileAutoSaveStatus } from './ProfileAutoSaveStatus'
import { discardUncommittedBusinessAsset } from '@/lib/storage/pending-business-asset-client'

interface Props {
  business: ProfileBusiness
}

export function AgendaProfileForm({ business }: Props) {
  const [uploadError, setUploadError] = useState<string | null>(null)
  const formRef = useRef<HTMLFormElement>(null)
  const bannerRef = useRef<ImageUploaderHandle>(null)
  const [professionDraft, setProfessionDraft] = useState(
    () => (business.profession ?? business.specialty ?? '').trim(),
  )

  useEffect(() => {
    setProfessionDraft((business.profession ?? business.specialty ?? '').trim())
  }, [business.profession, business.specialty])

  const performSave = useCallback(async (): Promise<ProfileFormState> => {
    const form = formRef.current
    if (!form) return { success: true }

    setUploadError(null)

    try {
      const bannerResult = await bannerRef.current?.getUrl()
      const bannerUrl = bannerResult !== undefined ? bannerResult : business.banner_url

      const formData = new FormData(form)
      formData.set('banner_url', bannerUrl ?? '')
      formData.set('avatar_url', business.avatar_url ?? '')
      formData.set('name', business.name)
      formData.set('phone', business.phone)
      formData.set('whatsapp', business.whatsapp ?? '')
      formData.set('website', business.website ?? '')
      formData.set('instagram', business.instagram ?? '')
      formData.set('facebook', business.facebook ?? '')

      const result = await updateBusinessProfile(undefined, formData)
      if (result && 'error' in result) {
        discardUncommittedBusinessAsset(business.banner_url, bannerUrl)
      }
      return result
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao enviar imagem. Tente novamente.'
      setUploadError(msg)
      return { error: msg }
    }
  }, [business])

  const { status: saveStatus, errorMessage: saveError, forceSave } = useProfileFormAutoSave({
    formRef,
    save: performSave,
  })

  const handleImagePendingChange = useCallback(() => {
    setUploadError(null)
    forceSave()
  }, [forceSave])

  const displayError = uploadError ?? saveError

  const handleProfessionChange = useCallback(
    (resolved: string) => {
      setProfessionDraft(resolved)
      window.setTimeout(() => forceSave(), 0)
    },
    [forceSave],
  )

  return (
    <div className="space-y-6">
      <form ref={formRef} onSubmit={(e) => e.preventDefault()} className="space-y-6">
        <ProfileAutoSaveStatus
          status={displayError ? 'error' : saveStatus}
          errorMessage={displayError}
        />

        <section className="rounded-3xl border border-outline-variant/50 bg-surface-container-lowest p-4 shadow-[0_8px_20px_rgba(0,80,97,0.07)] space-y-5 sm:p-6">
          <h2 className="text-sm font-extrabold text-on-surface flex items-center gap-2">
            <Camera className="w-4 h-4 text-primary" />
            Visual da Agenda (Simplificado)
          </h2>
          <div>
            <label className="block text-sm font-medium text-on-surface-variant mb-2">
              Banner da página pública
            </label>
            <ImageUploader
              ref={bannerRef}
              value={business.banner_url}
              userId={business.user_id}
              type="banner"
              onPendingChange={handleImagePendingChange}
            />
          </div>
        </section>

        <section className="rounded-3xl border border-outline-variant/50 bg-surface-container-lowest p-4 shadow-[0_8px_20px_rgba(0,80,97,0.07)] space-y-4 sm:p-6">
          <h2 className="text-sm font-extrabold text-on-surface flex items-center gap-2">
            <Stethoscope className="w-4 h-4 text-primary" />
            Perfil público
          </h2>

          <ProfileField label="Profissão" hint="aparece no perfil público">
            <div className="relative">
              <Stethoscope className="absolute left-3 top-3 w-4 h-4 text-outline pointer-events-none z-10" />
              <ProfessionPresetField
                key={`${business.profession ?? ''}-${business.specialty ?? ''}`}
                defaultValue={business.profession ?? business.specialty}
                showLabel={false}
                ariaLabel="Profissão do negócio"
                selectClassName={inputClass + ' pl-10'}
                otherInputClassName={inputClass + ' pl-10 mt-2'}
                emptyOptionLabel="Nenhuma (em branco)"
                selectId="business-public-profession"
                otherPlaceholder="Ex.: profissão não listada"
                onResolvedProfessionChange={handleProfessionChange}
              />
            </div>
          </ProfileField>

          <ProfileField label="Áreas de atuação" hint="adicione pelo menu; remova pelos × nas etiquetas">
            <PracticeAreasPresetField
              key={JSON.stringify(normalizePracticeAreas(business.practice_areas))}
              professionForAreas={professionDraft}
              defaultValues={normalizePracticeAreas(business.practice_areas)}
              showLabel={false}
              ariaLabel="Áreas de atuação do negócio"
              checkboxRowClassName=""
              otherInputClassName={inputClass}
              otherPlaceholder="Outras áreas (separadas por vírgula)"
            />
          </ProfileField>

          <ProfileField label="Descrição" hint="opcional — aparece abaixo do nome na página">
            <div className="relative">
              <AlignLeft className="absolute left-3 top-3 w-4 h-4 text-outline" />
              <textarea
                name="description"
                rows={4}
                defaultValue={business.description ?? ''}
                placeholder="Conte um pouco sobre sua clínica, diferenciais, anos de experiência..."
                className={inputClass + ' pl-10 resize-none'}
              />
            </div>
          </ProfileField>
        </section>

      </form>
    </div>
  )
}
