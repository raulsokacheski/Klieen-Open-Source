'use client'

import { useState, useRef, forwardRef, useImperativeHandle, type ChangeEvent } from 'react'
import { getSignedUploadUrl } from '@/lib/actions/storage'
import {
  BUSINESS_RASTER_CONTENT_TYPE,
  BUSINESS_RASTER_EXTENSION,
  prepareBusinessRasterUpload,
} from '@/lib/storage/prepare-business-raster-upload'
import { Camera, X } from 'lucide-react'
import Image from 'next/image'
import { CropModal } from './CropModal'
import type { LandingLogoLayout } from '@/lib/landing-types'
import { inferLogoLayoutFromDimensions, readImageFileDimensions } from '@/lib/logo-layout'

export interface ImageUploaderHandle {
  /**
   * Returns the resolved URL for the image:
   * - Uploads (with compression) and returns the new URL if a file was selected.
   * - Returns null if the image was removed.
   * - Returns the original value if nothing changed.
   * Throws on upload failure.
   */
  getUrl(): Promise<string | null>
}

interface ImageUploaderProps {
  value: string | null
  userId: string
  type: 'avatar' | 'banner'
  /** Formato da logo na Agenda simplificada (só type=avatar). */
  layout?: LandingLogoLayout
  /** Infere quadrado/retangular ao enviar um arquivo novo. */
  onLayoutInferred?: (layout: LandingLogoLayout) => void
  /** Dispara quando há imagem pendente ou remoção (para autosave). */
  onPendingChange?: () => void
}

export const ImageUploader = forwardRef<ImageUploaderHandle, ImageUploaderProps>(
  function ImageUploader({ value, userId, type, layout = 'square', onLayoutInferred, onPendingChange }, ref) {
    // preview: blob: URL (pending local file), real URL (saved), or null (removed)
    const [preview, setPreview] = useState<string | null>(value)
    const [pendingFile, setPendingFile] = useState<File | null>(null)
    const [error, setError] = useState<string | null>(null)
    const [cropFile, setCropFile] = useState<File | null>(null)
    const inputRef = useRef<HTMLInputElement>(null)

    useImperativeHandle(ref, () => ({
      async getUrl(): Promise<string | null> {
        // No pending file — return current preview (original URL or null if removed)
        if (!pendingFile) return preview

        const preset = type === 'avatar' ? 'avatar' : 'banner'
        const prepared = await prepareBusinessRasterUpload(pendingFile, preset)
        if (!prepared.ok) throw new Error(prepared.error)

        const path = `${userId}/${type}-${Date.now()}.${BUSINESS_RASTER_EXTENSION}`
        const result = await getSignedUploadUrl('business-assets', path, { upsert: true })
        if ('error' in result) throw new Error(result.error)
        const res = await fetch(result.signedUrl, {
          method: 'PUT',
          body: prepared.file,
          headers: { 'Content-Type': BUSINESS_RASTER_CONTENT_TYPE },
        })
        if (!res.ok) throw new Error('Falha no envio da imagem.')
        // Update internal state so re-opens show the real URL
        if (preview?.startsWith('blob:')) URL.revokeObjectURL(preview)
        setPreview(result.publicUrl)
        setPendingFile(null)
        return result.publicUrl
      },
    }))

    function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
      const file = e.target.files?.[0]
      if (!file) return
      if (file.size > 5 * 1024 * 1024) {
        setError('Arquivo muito grande (máx 5MB).')
        return
      }
      setError(null)
      if (inputRef.current) inputRef.current.value = ''

      if (type === 'avatar') {
        if (preview?.startsWith('blob:')) URL.revokeObjectURL(preview)
        setPreview(URL.createObjectURL(file))
        setPendingFile(file)
        void readImageFileDimensions(file)
          .then((dims) => {
            onLayoutInferred?.(inferLogoLayoutFromDimensions(dims.width, dims.height))
            onPendingChange?.()
          })
          .catch(() => {
            onLayoutInferred?.('square')
            onPendingChange?.()
          })
        return
      }

      setCropFile(file)
    }

    function handleCropApply(blob: Blob) {
      const croppedFile = new File([blob], 'cropped.jpg', { type: 'image/jpeg' })
      if (preview?.startsWith('blob:')) URL.revokeObjectURL(preview)
      setPreview(URL.createObjectURL(croppedFile))
      setPendingFile(croppedFile)
      setCropFile(null)
      onPendingChange?.()
    }

    function handleCropCancel() {
      setCropFile(null)
    }

    function handleRemove() {
      if (preview?.startsWith('blob:')) URL.revokeObjectURL(preview)
      setPreview(null)
      setPendingFile(null)
      onPendingChange?.()
    }

    if (type === 'banner') {
      return (
        <div className="space-y-2">
          {cropFile && <CropModal file={cropFile} type="banner" onApply={handleCropApply} onCancel={handleCropCancel} />}
          <div
            className="relative w-full h-36 rounded-2xl border-2 border-dashed border-outline-variant/60 bg-surface-container-high overflow-hidden cursor-pointer group"
            onClick={() => inputRef.current?.click()}
          >
            {preview ? (
              <>
                <Image src={preview} alt="Banner" fill className="object-cover" unoptimized />
                <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                  <span className="text-white text-sm font-medium flex items-center gap-1.5">
                    <Camera className="w-4 h-4" /> Alterar banner
                  </span>
                </div>
              </>
            ) : (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-on-surface-variant">
                <Camera className="w-6 h-6" />
                <span className="text-sm">Clique para adicionar banner</span>
                <span className="text-xs">JPG ou PNG · máx 5MB · recomendado 1200×400</span>
              </div>
            )}
          </div>
          {preview && (
            <button
              type="button"
              onClick={handleRemove}
              className="text-xs text-red-500 hover:text-red-600 flex items-center gap-1 cursor-pointer"
            >
              <X className="w-3 h-3" /> Remover banner
            </button>
          )}
          {pendingFile && (
            <p className="text-xs text-on-surface-variant/70">
              Imagem selecionada · será enviada automaticamente
            </p>
          )}
          {error && <p className="text-xs text-red-500">{error}</p>}
          <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={handleFileChange} />
        </div>
      )
    }

    // avatar
    const isHorizontal = layout === 'horizontal'

    return (
      <div className={isHorizontal ? 'flex flex-col gap-3 sm:flex-row sm:items-center' : 'flex items-center gap-4'}>
        <div
          className={[
            'relative shrink-0 overflow-hidden rounded-2xl border-2 border-dashed border-outline-variant/60 bg-white cursor-pointer group flex items-center justify-center',
            isHorizontal ? 'h-[72px] w-full max-w-[280px] px-3 py-2' : 'h-20 w-20 p-1.5',
          ].join(' ')}
          onClick={() => inputRef.current?.click()}
        >
          {preview ? (
            <>
              <Image
                src={preview}
                alt="Logo do negócio"
                width={isHorizontal ? 260 : 80}
                height={isHorizontal ? 64 : 80}
                className="max-h-full max-w-full object-contain"
                unoptimized
              />
              <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                <Camera className="w-5 h-5 text-white" />
              </div>
            </>
          ) : (
            <div className="flex items-center justify-center text-on-surface-variant">
              <Camera className="w-5 h-5" />
            </div>
          )}
        </div>
        <div className="space-y-1">
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="text-sm text-primary hover:text-primary/80 font-medium cursor-pointer"
          >
            {preview ? 'Alterar foto' : 'Adicionar foto'}
          </button>
          {preview && (
            <div>
              <button
                type="button"
                onClick={handleRemove}
                className="text-xs text-red-500 hover:text-red-600 flex items-center gap-1 cursor-pointer"
              >
                <X className="w-3 h-3" /> Remover foto
              </button>
            </div>
          )}
          {pendingFile && (
            <p className="text-xs text-on-surface-variant/70">
              Selecionado · será enviado automaticamente
            </p>
          )}
          {error && <p className="text-xs text-red-500">{error}</p>}
        </div>
        <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={handleFileChange} />
      </div>
    )
  },
)
