'use client'

import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  useTransition,
} from 'react'
import Image from 'next/image'
import { Camera, Loader2, Trash2, ImagePlus, Upload } from 'lucide-react'
import { getSignedUploadUrl } from '@/lib/actions/storage'
import {
  BUSINESS_RASTER_CONTENT_TYPE,
  BUSINESS_RASTER_EXTENSION,
  prepareBusinessRasterUpload,
} from '@/lib/storage/prepare-business-raster-upload'
import { usePendingBusinessAssetUpload } from '@/lib/storage/pending-business-asset-client'

export type LocationCoverUploadHandle = {
  markCommitted(url?: string | null): void
  discardPending(): void
}

interface Props {
  userId: string
  /** Valor já salvo no banco ao abrir o formulário (null em unidade nova). */
  savedUrl: string | null
  value: string | null
  onChange: (url: string | null) => void
  disabled?: boolean
}

const MAX_BYTES = 5 * 1024 * 1024
const ACCEPT = 'image/jpeg,image/png,image/webp'

export const LocationCoverUpload = forwardRef<LocationCoverUploadHandle, Props>(
  function LocationCoverUpload({ userId, savedUrl, value, onChange, disabled }, ref) {
    const fileRef = useRef<HTMLInputElement | null>(null)
    const valueRef = useRef(value)
    const [error, setError] = useState<string | null>(null)
    const [pending, startTransition] = useTransition()
    const { discardIfOrphan, markCommitted, discardPending } = usePendingBusinessAssetUpload(savedUrl)

    useEffect(() => {
      valueRef.current = value
    }, [value])

    useImperativeHandle(ref, () => ({
      markCommitted,
      discardPending: () => discardPending(valueRef.current),
    }))

    useEffect(() => {
      return () => {
        discardPending(valueRef.current)
      }
    }, [discardPending])

    function pick() {
      if (disabled || pending) return
      fileRef.current?.click()
    }

    function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
      const file = e.target.files?.[0]
      if (e.target) e.target.value = ''
      if (!file) return
      if (file.size > MAX_BYTES) {
        setError('Arquivo maior que 5 MB. Escolha outra imagem.')
        return
      }
      setError(null)
      startTransition(async () => {
        try {
          const prepared = await prepareBusinessRasterUpload(file, 'cover')
          if (!prepared.ok) {
            setError(prepared.error)
            return
          }

          const path = `${userId}/locations/cover-${Date.now()}-${Math.random()
            .toString(36)
            .slice(2, 8)}.${BUSINESS_RASTER_EXTENSION}`

          const signed = await getSignedUploadUrl('business-assets', path, { upsert: false })
          if ('error' in signed) {
            setError(signed.error)
            return
          }

          const res = await fetch(signed.signedUrl, {
            method: 'PUT',
            headers: { 'Content-Type': BUSINESS_RASTER_CONTENT_TYPE },
            body: prepared.file,
          })
          if (!res.ok) {
            setError('Falha no upload da imagem.')
            return
          }

          discardIfOrphan(valueRef.current)
          onChange(signed.publicUrl)
        } catch {
          setError('Não foi possível processar a imagem.')
        }
      })
    }

    function handleRemove() {
      if (disabled || pending) return
      setError(null)
      discardIfOrphan(value)
      onChange(null)
    }

    return (
      <div className="space-y-3">
        <label className="flex items-center gap-2 text-xs font-semibold text-on-surface-variant uppercase tracking-wide">
          <Camera className="w-3.5 h-3.5 opacity-80" />
          Foto de capa (16:9)
        </label>

        <button
          type="button"
          onClick={pick}
          disabled={disabled || pending}
          aria-label={value ? 'Trocar foto de capa' : 'Enviar foto de capa'}
          className={[
            'group relative w-full rounded-2xl overflow-hidden text-left transition-all duration-200 cursor-pointer',
            'ring-1 ring-inset',
            value
              ? 'ring-outline-variant/35 shadow-sm hover:ring-primary/35 hover:shadow-md'
              : 'ring-dashed ring-2 ring-outline-variant/50 bg-gradient-to-br from-surface-container-high/90 to-surface-container/70 dark:from-surface-container-high/70 dark:to-surface-container-low/90 hover:ring-primary/40 hover:bg-surface-container-high',
          ].join(' ')}
        >
          <div className="relative isolate h-36 sm:h-40 md:h-44">
            {value ? (
              <>
                <Image
                  src={value}
                  alt="Foto de capa da unidade"
                  fill
                  sizes="(min-width: 768px) 560px, 100vw"
                  className="object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                  unoptimized
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-transparent opacity-90" />
                <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-end justify-between gap-2 pointer-events-none">
                  <span className="inline-flex items-center gap-1.5 rounded-lg bg-black/45 backdrop-blur-sm px-2.5 py-1 text-[10px] font-semibold text-white">
                    <ImagePlus className="w-3.5 h-3.5" />
                    Clique para trocar a capa
                  </span>
                </div>
              </>
            ) : (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 px-5 py-6 text-center">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/12 text-primary ring-1 ring-primary/25 group-hover:bg-primary/18 transition-colors">
                  <Upload className="w-5.5 h-5.5" />
                </div>
                <div>
                  <p className="text-[13px] font-semibold text-on-surface dark:text-on-surface">
                    Enviar imagem da unidade
                  </p>
                  <p className="mt-1 text-[11px] text-on-surface-variant/85 leading-relaxed max-w-[17rem] mx-auto">
                    Capa aparece na landing (16:9). Clique aqui ou use o botão abaixo — JPG, PNG ou WebP até 5&nbsp;MB.
                  </p>
                </div>
              </div>
            )}

            {pending && (
              <div className="absolute inset-0 z-10 bg-black/50 flex flex-col items-center justify-center gap-2 text-white">
                <Loader2 className="w-8 h-8 animate-spin" />
                <span className="text-xs font-medium">Processando envio…</span>
              </div>
            )}
          </div>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={pick}
            disabled={disabled || pending}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold text-on-primary cursor-pointer disabled:opacity-50 transition-opacity hover:opacity-92 shadow-sm"
            style={{ background: 'linear-gradient(135deg, #005061, #18697d)' }}
          >
            <ImagePlus className="w-3.5 h-3.5" />
            {value ? 'Escolher outra imagem' : 'Enviar capa'}
          </button>
          {value && (
            <button
              type="button"
              onClick={handleRemove}
              disabled={disabled || pending}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold border border-outline-variant/50 text-error hover:bg-error-container/25 transition-colors cursor-pointer disabled:opacity-50"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Remover capa
            </button>
          )}
        </div>

        <p className="text-[11px] text-on-surface-variant/75 leading-snug">
          Recomendado <strong className="font-medium text-on-surface-variant/90">1600×900 px</strong>. A imagem é
          comprimida automaticamente antes do envio para carregar rápido na página pública.
        </p>

        {error && <p className="text-[11px] text-error">{error}</p>}

        <input
          ref={fileRef}
          type="file"
          accept={ACCEPT}
          className="sr-only"
          onChange={handleFile}
        />
      </div>
    )
  },
)
