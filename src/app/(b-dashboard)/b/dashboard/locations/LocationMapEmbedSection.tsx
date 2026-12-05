'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { CheckCircle2, Code2, ExternalLink, Loader2, MapPin, Sparkles, X } from 'lucide-react'
import {
  parseGoogleMapsInput,
  type ParsedGoogleMapsInput,
} from '@/lib/google-maps/parse-url'
import { resolveShortMapsUrl } from '@/lib/actions/locations'
import type { FormFields } from './location-form-fields'
import { LocationFieldError } from './LocationFieldError'

interface Props {
  form: FormFields
  setForm: (updater: (prev: FormFields) => FormFields) => void
  disabled?: boolean
  /** Classes extras na raiz do bloco (elemento details), ex.: encaixe no grid */
  className?: string
  inputId?: string
  fieldError?: string | null
  onFieldChange?: () => void
}

function previewEmbedFromParsed(p: ParsedGoogleMapsInput): string | null {
  if (p.kind === 'iframe' || p.kind === 'long-url' || p.kind === 'long-url-no-coords') {
    return p.embedSrc
  }
  return null
}

function applyParsedToForm(
  p: ParsedGoogleMapsInput,
  googleMapsUrlToStore: string,
  setForm: Props['setForm'],
) {
  setForm((prev) => {
    if (p.kind === 'invalid' || p.kind === 'short-url') {
      return prev
    }

    const trimmedStore = googleMapsUrlToStore.trim()

    if (p.kind === 'long-url') {
      if (
        prev.googleMapsUrl === trimmedStore &&
        prev.mapLat === p.lat &&
        prev.mapLng === p.lng &&
        prev.pinAdjustedThisSession
      ) {
        return prev
      }
      return {
        ...prev,
        googleMapsUrl: trimmedStore,
        mapLat: p.lat,
        mapLng: p.lng,
        pinAdjustedThisSession: true,
        resetCoordsOnNextSave: false,
        storedCoordinatesManual: false,
      }
    }

    if (p.kind === 'iframe' || p.kind === 'long-url-no-coords') {
      const store = p.kind === 'iframe' ? p.embedSrc : trimmedStore
      if (prev.googleMapsUrl === store) return prev
      return {
        ...prev,
        googleMapsUrl: store,
      }
    }

    return prev
  })
}

function buildOpenMapsSearchUrl(form: FormFields): string | null {
  const parts: string[] = []
  if (form.street?.trim()) {
    parts.push(form.number?.trim() ? `${form.street.trim()}, ${form.number.trim()}` : form.street.trim())
  }
  if (form.district?.trim()) parts.push(form.district.trim())
  if (form.city?.trim()) parts.push(form.city.trim())
  if (form.state?.trim()) parts.push(form.state.trim())
  if (form.zip?.trim()) parts.push(form.zip.trim())
  if (parts.length === 0) return null
  parts.push('Brasil')
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(parts.join(', '))}`
}

const STEPS: { n: string; title: string; desc: string }[] = [
  {
    n: '1',
    title: 'Abra o Google Maps',
    desc: 'Use o botão abaixo para abrir já buscando o endereço da unidade.',
  },
  {
    n: '2',
    title: 'Compartilhar → Incorporar um mapa',
    desc: 'Localize seu negócio, toque em Compartilhar e escolha a aba “Incorporar um mapa”.',
  },
  {
    n: '3',
    title: 'Copiar HTML e colar aqui',
    desc: 'Copie o código <iframe> completo e cole no campo abaixo. A pré-visualização aparece na hora.',
  },
]

export function LocationMapEmbedSection({
  form,
  setForm,
  disabled,
  className,
  inputId = 'loc-google-maps',
  fieldError,
  onFieldChange,
}: Props) {
  const [resolveBusy, setResolveBusy] = useState(false)
  const [resolveErr, setResolveErr] = useState<string | null>(null)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const seqRef = useRef(0)

  const parsedStatic = useMemo(
    () => parseGoogleMapsInput(form.googleMapsUrl ?? ''),
    [form.googleMapsUrl],
  )

  const previewSrc = useMemo(() => previewEmbedFromParsed(parsedStatic), [parsedStatic])
  const isConfigured = !!previewSrc
  const hasInput = !!form.googleMapsUrl.trim()
  const isInvalid = hasInput && !previewSrc && !resolveBusy && parsedStatic.kind === 'invalid'

  const openMapsUrl = useMemo(() => buildOpenMapsSearchUrl(form), [form])

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current)
    }
  }, [])

  useEffect(() => {
    const raw = (form.googleMapsUrl ?? '').trim()
    setResolveErr(null)

    if (debounceRef.current) clearTimeout(debounceRef.current)

    if (!raw) {
      return () => {
        if (debounceRef.current) clearTimeout(debounceRef.current)
      }
    }

    const mySeq = ++seqRef.current
    debounceRef.current = setTimeout(() => {
      const p = parseGoogleMapsInput(raw)
      if (seqRef.current !== mySeq) return

      if (p.kind === 'short-url') {
        setResolveBusy(true)
        void resolveShortMapsUrl(p.shareUrl)
          .then((res) => {
            if (seqRef.current !== mySeq) return
            if ('error' in res) {
              setResolveErr(res.error)
              return
            }
            const p2 = parseGoogleMapsInput(res.longUrl)
            const store =
              p2.kind === 'iframe'
                ? p2.embedSrc
                : p2.kind === 'long-url' || p2.kind === 'long-url-no-coords'
                  ? p2.shareUrl
                  : res.longUrl
            applyParsedToForm(p2, store, setForm)
          })
          .finally(() => {
            if (seqRef.current === mySeq) setResolveBusy(false)
          })
        return
      }

      if (p.kind === 'long-url' || p.kind === 'long-url-no-coords' || p.kind === 'iframe') {
        const store = p.kind === 'iframe' ? p.embedSrc : p.shareUrl
        applyParsedToForm(p, store, setForm)
      }
    }, 500)

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current)
    }
  }, [form.googleMapsUrl, setForm])

  const handleClear = () => {
    setForm((prev) => ({ ...prev, googleMapsUrl: '' }))
    onFieldChange?.()
  }

  return (
    <details
      className={[
        'group rounded-2xl lg:rounded-3xl border border-outline-variant/30 bg-surface-container-lowest/80 dark:bg-surface-container-lowest/60 overflow-hidden transition-all open:shadow-[0_4px_20px_rgba(0,80,97,0.06)]',
        className ?? '',
      ].join(' ')}
    >
      <summary className="cursor-pointer list-none flex items-center gap-3 px-4 sm:px-5 py-4 [&::-webkit-details-marker]:hidden select-none hover:bg-surface-container/40 dark:hover:bg-surface-container/30 transition-colors">
        <span
          className="flex h-10 w-10 items-center justify-center rounded-2xl text-white shadow-sm shrink-0"
          style={{ background: 'linear-gradient(135deg, #005061, #18697d)' }}
        >
          <MapPin className="w-4 h-4" />
        </span>
        <span className="flex-1 min-w-0 text-left">
          <span className="flex items-center gap-2 flex-wrap">
            <span className="font-bold text-sm text-on-surface dark:text-on-surface">
              Localização no Google Maps
            </span>
            {isConfigured ? (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-green-500/12 text-green-700 dark:text-green-300 text-[9.5px] font-bold uppercase tracking-wider">
                <CheckCircle2 className="w-2.5 h-2.5" />
                Configurado
              </span>
            ) : (
              <span className="inline-flex items-center px-1.5 py-0.5 rounded-full bg-amber-500/12 text-amber-700 dark:text-amber-300 text-[9.5px] font-bold uppercase tracking-wider">
                Pendente
              </span>
            )}
          </span>
          <span className="block text-[11px] text-on-surface-variant/85 mt-0.5 leading-snug">
            Cole o código de incorporação para mostrar o mapa exato da unidade na página pública.
          </span>
        </span>
        <span className="text-xs font-semibold text-primary group-open:hidden shrink-0">Abrir</span>
        <span className="text-xs font-semibold text-primary hidden group-open:inline shrink-0">Fechar</span>
      </summary>

      <div className="px-4 sm:px-5 pb-5 pt-1 space-y-5 border-t border-outline-variant/20">
        {/* Passo a passo */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-4">
          {STEPS.map((s) => (
            <div
              key={s.n}
              className="flex sm:flex-col gap-2.5 sm:gap-2 p-3 rounded-2xl bg-surface-container-low/60 dark:bg-surface-container-low/40 border border-outline-variant/20"
            >
              <span className="flex h-6 w-6 sm:h-7 sm:w-7 items-center justify-center rounded-full bg-primary/15 text-primary text-[11px] sm:text-xs font-extrabold shrink-0">
                {s.n}
              </span>
              <div className="min-w-0">
                <p className="text-xs font-bold text-on-surface leading-tight">{s.title}</p>
                <p className="text-[10.5px] text-on-surface-variant/85 leading-snug mt-0.5">
                  {s.desc}
                </p>
              </div>
            </div>
          ))}
        </div>

        {/* Botão abrir Google Maps */}
        {openMapsUrl && (
          <a
            href={openMapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 w-full sm:w-auto justify-center px-4 py-2.5 rounded-xl text-xs font-bold text-on-primary shadow-sm hover:opacity-90 transition-opacity cursor-pointer"
            style={{ background: 'linear-gradient(135deg, #005061, #18697d)' }}
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Abrir Google Maps com meu endereço
          </a>
        )}

        {/* Campo iframe */}
        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <label className="flex items-center gap-1.5 text-xs font-bold text-on-surface-variant uppercase tracking-wide">
              <Code2 className="w-3 h-3" />
              Código iframe
            </label>
            {hasInput && (
              <button
                type="button"
                onClick={handleClear}
                disabled={disabled}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-on-surface-variant hover:text-error transition-colors cursor-pointer disabled:opacity-50"
              >
                <X className="w-3 h-3" />
                Limpar
              </button>
            )}
          </div>
          <div className="relative">
            <textarea
              id={inputId}
              value={form.googleMapsUrl}
              onChange={(e) => {
                onFieldChange?.()
                setForm((prev) => ({ ...prev, googleMapsUrl: e.target.value }))
              }}
              disabled={disabled}
              rows={4}
              spellCheck={false}
              aria-invalid={fieldError ? true : undefined}
              placeholder={'<iframe src="https://www.google.com/maps/embed?pb=…" width="600" height="450"…></iframe>'}
              className={[
                'w-full px-3.5 py-3 rounded-2xl bg-surface-container-high dark:bg-surface-container-high text-on-surface dark:text-on-surface placeholder-on-surface-variant/35 text-[13px] focus:outline-none focus:bg-surface-container-lowest dark:focus:bg-surface-container-lowest transition disabled:opacity-50 resize-y min-h-[6rem] font-mono leading-relaxed',
                isInvalid
                  ? 'ring-2 ring-error/45 focus:ring-error/60'
                  : isConfigured
                    ? 'ring-2 ring-green-500/40 focus:ring-green-500/55'
                    : 'focus:ring-2 focus:ring-primary/40',
              ].join(' ')}
            />
            {(resolveBusy || isConfigured) && (
              <div className="absolute top-2.5 right-2.5">
                {resolveBusy ? (
                  <Loader2 className="w-4 h-4 animate-spin text-primary" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 text-green-500" />
                )}
              </div>
            )}
          </div>
          <LocationFieldError message={fieldError} />
          {resolveBusy && (
            <p className="mt-2 text-[11px] text-on-surface-variant flex items-center gap-1.5">
              <Loader2 className="w-3 h-3 animate-spin text-primary" />
              Expandindo link curto…
            </p>
          )}
          {resolveErr && (
            <div className="mt-2 px-3 py-2 rounded-xl bg-error-container/45 dark:bg-error-container/30 text-error text-[11px] leading-snug">
              {resolveErr}
            </div>
          )}
          {isInvalid && !resolveErr && (
            <div className="mt-2 px-3 py-2 rounded-xl bg-amber-500/10 text-amber-700 dark:text-amber-300 text-[11px] leading-snug">
              Não reconhecemos esse conteúdo como um iframe ou link do Google Maps. Confira se colou o código completo.
            </div>
          )}
        </div>

        {/* Pré-visualização */}
        <div>
          <div className="mb-2 flex items-center justify-between">
            <p className="text-[11px] font-bold uppercase tracking-wide text-on-surface-variant flex items-center gap-1.5">
              <Sparkles className="w-3 h-3 text-primary" />
              Pré-visualização
            </p>
            {previewSrc && (
              <span className="text-[10px] text-on-surface-variant/75">
                Igual ao que aparece na página pública
              </span>
            )}
          </div>

          {previewSrc ? (
            <div className="relative rounded-2xl overflow-hidden border border-outline-variant/30 shadow-sm">
              <iframe
                src={previewSrc}
                title="Pré-visualização no Google Maps"
                className="w-full h-[280px] border-0 block"
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
              />
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center gap-2.5 h-44 rounded-2xl border-2 border-dashed border-outline-variant/40 bg-surface-container-low/40 dark:bg-surface-container-low/30 text-center px-6">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-surface-container/70 text-outline">
                <MapPin className="w-5 h-5" />
              </div>
              <p className="text-xs text-on-surface-variant/85 leading-relaxed max-w-xs">
                {hasInput
                  ? 'Aguardando um código iframe válido do Google Maps…'
                  : 'Cole o código iframe acima para visualizar o mapa aqui.'}
              </p>
            </div>
          )}
        </div>
      </div>
    </details>
  )
}
