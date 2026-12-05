'use client'

import { useState, useTransition, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { Calendar, LayoutTemplate, Check, Loader2 } from 'lucide-react'
import { setPublicPageTemplate, type PublicPageTemplate } from '@/lib/actions/business'
import { SidebarPlanTierHint } from '@/components/plans/SidebarPlanTierHint'

interface Props {
  initialTemplate: PublicPageTemplate
  compact?: boolean
  onActiveChange?: (template: PublicPageTemplate) => void
  /** Plano Pro+ — permite escolher layout Landing. */
  canSelectLanding?: boolean
}

const OPTIONS: {
  id: PublicPageTemplate
  label: string
  description: string
  Icon: typeof Calendar
}[] = [
  {
    id: 'agenda',
    label: 'Agenda (Simplificado)',
    description:
      'Layout focado em agendamento: serviços em destaque, horários, avaliações e contato.',
    Icon: Calendar,
  },
  {
    id: 'landing',
    label: 'Site (Landing Page)',
    description:
      'Layout institucional: hero, sobre, unidades, galeria, vídeos e serviços com paleta personalizável.',
    Icon: LayoutTemplate,
  },
]

export function TemplateSelector({ initialTemplate, compact = false, onActiveChange, canSelectLanding = true }: Props) {
  const router = useRouter()
  const [selected, setSelected] = useState<PublicPageTemplate>(initialTemplate)
  const [pending, startTransition] = useTransition()
  const [savedKey, setSavedKey] = useState<PublicPageTemplate | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setSelected(initialTemplate)
  }, [initialTemplate])

  function handleSelect(template: PublicPageTemplate) {
    if (template === 'landing' && !canSelectLanding) return
    if (template === selected || pending) return
    const previous = selected
    setSelected(template)
    onActiveChange?.(template)
    setError(null)
    setSavedKey(null)
    startTransition(async () => {
      const res = await setPublicPageTemplate(template)
      if (res.error) {
        setSelected(previous)
        onActiveChange?.(previous)
        setError(res.error)
      } else {
        setSavedKey(template)
        setTimeout(() => setSavedKey(null), 2000)
        router.refresh()
      }
    })
  }

  return (
    <div>
      <div className={compact ? 'grid grid-cols-1 sm:grid-cols-2 gap-3' : 'grid grid-cols-1 md:grid-cols-2 gap-3 px-6 py-5'}>
        {OPTIONS.map((option) => {
          const isSelected = selected === option.id
          const isSaving = pending && selected === option.id
          const isSaved = savedKey === option.id
          const lockedByPlan = option.id === 'landing' && !canSelectLanding
          return (
            <button
              key={option.id}
              type="button"
              onClick={() => handleSelect(option.id)}
              disabled={pending || lockedByPlan}
              aria-pressed={isSelected}
              title={lockedByPlan ? 'Disponível no plano Pro' : undefined}
              className={[
                'relative text-left p-4 rounded-2xl border transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50',
                lockedByPlan ? 'cursor-not-allowed opacity-60' : 'cursor-pointer',
                isSelected
                  ? 'border-primary bg-primary/5 shadow-ambient'
                  : 'border-outline-variant/40 bg-surface-container-low/30 hover:border-primary/40 hover:bg-surface-container-low/60',
                pending ? 'opacity-70 cursor-not-allowed' : '',
              ].join(' ')}
            >
              <div className="flex items-start gap-3">
                <span
                  className={[
                    'flex items-center justify-center w-10 h-10 rounded-xl shrink-0',
                    isSelected
                      ? 'bg-primary text-on-primary'
                      : 'bg-surface-container text-on-surface-variant',
                  ].join(' ')}
                >
                  <option.Icon className="w-5 h-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-bold text-on-surface flex items-center gap-1.5">
                      {option.label}
                      {lockedByPlan ? <SidebarPlanTierHint label="Pro" inline /> : null}
                    </p>
                    {isSelected && !isSaving && !isSaved && (
                      <span className="text-[10px] font-bold uppercase tracking-wider text-primary bg-primary/10 px-1.5 py-0.5 rounded-full">
                        Em uso
                      </span>
                    )}
                    {isSaving && (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-primary" />
                    )}
                    {isSaved && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-primary">
                        <Check className="w-3 h-3" /> Salvo
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-on-surface-variant leading-relaxed mt-1">
                    {option.description}
                  </p>
                </div>
              </div>
            </button>
          )
        })}
      </div>
      {error && (
        <p className={compact ? 'text-xs text-error mt-2' : 'px-6 pb-4 text-xs text-error'} role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
