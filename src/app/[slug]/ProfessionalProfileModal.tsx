'use client'

import { PublicMediaImage } from '@/components/booking/PublicMediaImage'
import { Sparkles, X, Quote } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { publicDescriptionToParagraphs } from '@/lib/public-description-paragraphs'

export type ProfessionalProfileModalProfessional = {
  id: string
  name: string
  avatar_url: string | null
  profession?: string | null
  practice_areas?: string[]
  specialty: string | null
  public_description?: string | null
}

const DESCRIPTION_COLLAPSED_MAX_PX = 168
const LONG_DESCRIPTION_CHARS = 380

export function ProfessionalProfileModal({
  professional,
  onClose,
}: {
  professional: ProfessionalProfileModalProfessional
  onClose: () => void
}) {
  const areas = (professional.practice_areas ?? []).map((a) => a.trim()).filter(Boolean)
  const professionLine = professional.profession?.trim() || null
  const subtitle =
    professionLine ||
    (areas.length === 0 ? professional.specialty?.trim() || null : null)
  const description = professional.public_description?.trim() ?? ''

  const paragraphs = useMemo(() => publicDescriptionToParagraphs(description), [description])
  const [aboutExpanded, setAboutExpanded] = useState(false)
  const [entered, setEntered] = useState(false)
  const [showAboutHint, setShowAboutHint] = useState(false)
  const aboutNeedsExpand =
    description.length >= LONG_DESCRIPTION_CHARS || paragraphs.length >= 4

  const initials = professional.name
    .split(' ')
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()

  useEffect(() => {
    const id = requestAnimationFrame(() => setEntered(true))
    return () => cancelAnimationFrame(id)
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  useEffect(() => {
    if (!aboutNeedsExpand || aboutExpanded) {
      setShowAboutHint(false)
      return
    }
    const t = window.setTimeout(() => setShowAboutHint(true), 420)
    return () => window.clearTimeout(t)
  }, [aboutNeedsExpand, aboutExpanded, description])

  return (
    <div
      className={`fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4 transition-[opacity,backdrop-filter] duration-300 ease-out ${
        entered ? 'bg-black/45 opacity-100 backdrop-blur-[6px]' : 'bg-black/0 opacity-0'
      }`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="professional-profile-title"
      onClick={onClose}
    >
      <div
        className={`flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-3xl border border-outline-variant/30 bg-surface-container-lowest shadow-2xl transition-[opacity,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] sm:max-w-md sm:rounded-3xl ${
          entered
            ? 'translate-y-0 opacity-100 sm:scale-100'
            : 'translate-y-[110%] opacity-0 sm:translate-y-4 sm:scale-[0.96]'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="relative shrink-0 overflow-hidden bg-gradient-to-br from-primary/12 via-primary/5 to-transparent px-5 pb-6 pt-5 dark:from-primary/18 dark:via-primary/8">
          <div className="pointer-events-none absolute -right-6 -top-6 h-24 w-24 rounded-full bg-primary/10 blur-2xl" />
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2">
              <Sparkles className="h-4 w-4 shrink-0 text-primary opacity-80" aria-hidden />
              <h3
                id="professional-profile-title"
                className="text-sm font-bold uppercase tracking-wider text-primary"
              >
                Conheça o profissional
              </h3>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-2xl bg-surface-container-lowest/80 text-on-surface-variant shadow-sm ring-1 ring-outline-variant/30 transition hover:bg-surface-container-high hover:text-on-surface"
              aria-label="Fechar"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="mt-5 flex flex-col items-center text-center">
            <div
              className="relative mb-4 h-[7.25rem] w-[7.25rem] shrink-0 overflow-hidden rounded-[1.35rem] bg-surface-container-high shadow-[0_12px_40px_-12px_rgba(0,80,97,0.45)] ring-[3px] ring-white/80 dark:ring-white/10"
              style={{ boxShadow: '0 12px 40px -12px rgba(0,80,97,0.4), 0 0 0 1px rgba(0,80,97,0.08)' }}
            >
              {professional.avatar_url ? (
                <PublicMediaImage
                  src={professional.avatar_url}
                  alt={professional.name}
                  width={116}
                  height={116}
                  className="h-full w-full object-cover transition duration-500 hover:scale-[1.03]"
                />
              ) : (
                <span className="flex h-full w-full items-center justify-center bg-gradient-to-br from-primary/20 to-primary/5 text-2xl font-bold text-primary">
                  {initials}
                </span>
              )}
            </div>
            <p className="text-xl font-bold leading-snug tracking-tight text-on-surface">
              {professional.name}
            </p>
            {subtitle ? (
              <p className="mt-1.5 max-w-[280px] text-sm leading-relaxed text-on-surface-variant">
                {subtitle}
              </p>
            ) : null}
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-6 pt-2 touch-pan-y">
          {areas.length > 0 ? (
            <div className="mb-1">
              <p className="mb-2.5 text-[10px] font-bold uppercase tracking-wider text-on-surface-variant">
                Áreas de atuação
              </p>
              <div className="flex flex-wrap gap-2">
                {areas.map((a) => (
                  <span
                    key={a}
                    className="cursor-default rounded-xl border border-primary/20 bg-primary/8 px-3 py-1.5 text-xs font-semibold text-on-surface shadow-sm transition duration-200 hover:border-primary/35 hover:bg-primary/12 active:scale-[0.98]"
                  >
                    {a}
                  </span>
                ))}
              </div>
            </div>
          ) : null}

          {description ? (
            <div className="mt-5 rounded-2xl border border-outline-variant/25 bg-surface-container-high/40 p-4 dark:bg-surface-container-high/25">
              <div className="mb-3 flex items-center gap-2 text-on-surface-variant">
                <Quote className="h-4 w-4 shrink-0 text-primary/70" aria-hidden />
                <p className="text-[10px] font-bold uppercase tracking-wider">Sobre o atendimento</p>
              </div>
              <div className="relative">
                <div
                  className={`space-y-3 text-left transition-[max-height] duration-500 ease-out ${
                    !aboutExpanded && aboutNeedsExpand ? 'overflow-hidden' : ''
                  }`}
                  style={
                    !aboutExpanded && aboutNeedsExpand
                      ? { maxHeight: DESCRIPTION_COLLAPSED_MAX_PX }
                      : { maxHeight: 9999 }
                  }
                >
                  {paragraphs.map((p, i) => (
                    <p
                      key={`${i}-${p.slice(0, 12)}`}
                      className="prof-about-para text-[15px] leading-[1.65] text-on-surface [text-wrap:pretty]"
                      style={{ animationDelay: entered ? `${80 + i * 70}ms` : '0ms' }}
                    >
                      {p}
                    </p>
                  ))}
                </div>
                {!aboutExpanded && aboutNeedsExpand ? (
                  <div
                    className={`pointer-events-none absolute bottom-0 left-0 right-0 h-14 bg-gradient-to-t from-surface-container-high/95 to-transparent transition-opacity duration-300 dark:from-surface-container-high/90 ${
                      showAboutHint ? 'opacity-100' : 'opacity-0'
                    }`}
                    aria-hidden
                  />
                ) : null}
              </div>
              {aboutNeedsExpand ? (
                <button
                  type="button"
                  onClick={() => setAboutExpanded((v) => !v)}
                  className="mt-3 w-full cursor-pointer rounded-xl bg-primary/10 py-2.5 text-center text-sm font-semibold text-primary transition hover:bg-primary/16 active:scale-[0.99]"
                >
                  {aboutExpanded ? 'Mostrar menos' : 'Ler apresentação completa'}
                </button>
              ) : null}
            </div>
          ) : null}

          {!description && areas.length === 0 ? (
            <p className="mt-4 text-center text-sm text-on-surface-variant/80">
              Nenhuma apresentação cadastrada ainda.
            </p>
          ) : null}
        </div>
      </div>
    </div>
  )
}
