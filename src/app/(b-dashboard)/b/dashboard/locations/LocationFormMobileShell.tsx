'use client'

import { Fragment } from 'react'
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Loader2,
  MapPin,
  MessageCircle,
  Star,
} from 'lucide-react'
import { useMobileNavOptional } from '@/components/dashboard/MobileNavContext'
import type { FormFields } from './location-form-fields'
import {
  formAddressSnippet,
  MOBILE_FORM_STEPS,
  primaryGradientClass,
  type MobileFormStepIndex,
  mobileStepDone,
} from './location-form-shared'

interface MobileHeaderProps {
  mode: 'add' | 'edit'
  editingName?: string
  completeness: number
  onBack: () => void
}

export function LocationFormMobileHeader({
  mode,
  editingName,
  completeness,
  onBack,
}: MobileHeaderProps) {
  return (
    <header className="md:hidden pt-1 pb-4">
      <div
        className={`relative overflow-hidden rounded-2xl border border-primary/25 p-4 shadow-[0_8px_32px_rgba(0,80,97,0.12)] dark:border-primary/40 dark:shadow-[0_8px_32px_rgba(0,0,0,0.35)] ${primaryGradientClass}`}
      >
        <div
          className="pointer-events-none absolute -right-8 -top-8 h-32 w-32 rounded-full bg-white/10 blur-2xl"
          aria-hidden
        />
        <div className="relative flex items-start gap-3">
          <button
            type="button"
            onClick={onBack}
            aria-label={mode === 'add' ? 'Cancelar cadastro' : 'Voltar à lista'}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 text-white backdrop-blur-sm transition-colors hover:bg-white/25 cursor-pointer"
          >
            <ArrowLeft className="h-5 w-5" aria-hidden />
          </button>
          <div className="min-w-0 flex-1 pt-0.5">
            <p className="text-[10px] font-bold uppercase tracking-widest text-white/80">
              {mode === 'add' ? 'Nova unidade' : 'Editar unidade'}
            </p>
            <h3 className="mt-0.5 text-lg font-bold leading-tight text-white truncate">
              {mode === 'add' ? 'Cadastre sua filial' : editingName || 'Unidade'}
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-white/90">
              {mode === 'add'
                ? 'Em poucos passos: identidade, endereço e página pública.'
                : 'Atualize os dados em etapas organizadas.'}
            </p>
          </div>
          <div
            className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white/20"
            aria-label={`Perfil ${completeness}% completo`}
          >
            <svg className="absolute inset-0 h-12 w-12 -rotate-90" viewBox="0 0 48 48" aria-hidden>
              <circle cx="24" cy="24" r="20" fill="none" stroke="rgba(255,255,255,0.2)" strokeWidth="3" />
              <circle
                cx="24"
                cy="24"
                r="20"
                fill="none"
                stroke="white"
                strokeWidth="3"
                strokeLinecap="round"
                strokeDasharray={`${(completeness / 100) * 125.6} 125.6`}
              />
            </svg>
            <span className="text-[11px] font-bold tabular-nums text-white">{completeness}%</span>
          </div>
        </div>
      </div>
    </header>
  )
}

interface MobileStepsProps {
  currentStep: MobileFormStepIndex
  form: FormFields
  onStepClick: (step: MobileFormStepIndex) => void
}

export function LocationFormMobileSteps({ currentStep, form, onStepClick }: MobileStepsProps) {
  return (
    <div className="md:hidden mb-4">
      <p className="sr-only" aria-live="polite">
        Etapa {currentStep + 1} de {MOBILE_FORM_STEPS.length}: {MOBILE_FORM_STEPS[currentStep]?.label}
      </p>
      <p className="mb-3 text-center text-[11px] leading-snug text-on-surface-variant">
        <span className="tabular-nums">
          Etapa {currentStep + 1} de {MOBILE_FORM_STEPS.length}
        </span>
        <span className="font-semibold text-on-surface"> · {MOBILE_FORM_STEPS[currentStep]?.label}</span>
      </p>
      <div className="flex w-full min-w-0 items-center">
        {MOBILE_FORM_STEPS.map((step, i) => {
          const active = i === currentStep
          const stepDone = i < currentStep || mobileStepDone(form, i as MobileFormStepIndex)
          const canNavigate = i < currentStep
          return (
            <Fragment key={step.key}>
              <button
                type="button"
                disabled={!canNavigate}
                aria-label={
                  canNavigate
                    ? `Ir para etapa ${i + 1}: ${step.label}`
                    : `Etapa ${i + 1}: ${step.label}`
                }
                aria-current={active ? 'step' : undefined}
                onClick={() => {
                  if (canNavigate) onStepClick(i as MobileFormStepIndex)
                }}
                className={[
                  'flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[11px] font-bold transition-all',
                  canNavigate ? 'cursor-pointer' : 'cursor-default',
                  stepDone && !active
                    ? 'bg-primary text-on-primary dark:bg-primary-fixed-dim dark:text-on-primary-fixed'
                    : '',
                  active
                    ? 'bg-primary text-on-primary ring-2 ring-primary/25 shadow-md dark:bg-primary-fixed-dim dark:text-on-primary-fixed dark:ring-primary-fixed-dim/40'
                    : '',
                  !active && !stepDone ? 'bg-surface-container-high text-outline' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
              >
                {stepDone && !active ? (
                  <CheckCircle2 className="h-4 w-4" aria-hidden />
                ) : (
                  <span>{i + 1}</span>
                )}
              </button>
              {i < MOBILE_FORM_STEPS.length - 1 && (
                <div
                  aria-hidden
                  className={[
                    'mx-1.5 h-0.5 min-w-[6px] flex-1 rounded-full transition-colors',
                    i < currentStep ? 'bg-primary dark:bg-primary-fixed-dim' : 'bg-outline-variant/40',
                  ].join(' ')}
                />
              )}
            </Fragment>
          )
        })}
      </div>
    </div>
  )
}

interface MobilePreviewProps {
  form: FormFields
}

export function LocationFormMobilePreview({ form }: MobilePreviewProps) {
  const summaryAddress = formAddressSnippet(form)
  return (
    <div className="md:hidden mb-4 rounded-2xl border border-outline-variant/25 bg-surface-container-lowest/90 p-3.5 shadow-sm">
      <div className="flex gap-3">
        <span
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white shadow-sm ${primaryGradientClass}`}
          aria-hidden
        >
          {form.name.trim() ? (
            <MapPin className="h-5 w-5" />
          ) : (
            <Building2 className="h-5 w-5" />
          )}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-on-surface truncate">
            {form.name.trim() || 'Nome da unidade'}
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            {form.isMain && (
              <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-500/15 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-amber-700 dark:text-amber-300">
                <Star className="w-2.5 h-2.5" fill="currentColor" aria-hidden />
                Principal
              </span>
            )}
          </div>
          {summaryAddress ? (
            <p className="mt-1.5 text-xs text-on-surface-variant leading-relaxed line-clamp-2">
              {summaryAddress}
            </p>
          ) : (
            <p className="mt-1.5 text-xs text-on-surface-variant/60 italic">
              O endereço aparece conforme você preenche.
            </p>
          )}
          {form.phone.trim() && (
            <p className="mt-1 flex items-center gap-1 text-xs font-medium text-on-surface-variant">
              <MessageCircle className="h-3 w-3 shrink-0 opacity-70" aria-hidden />
              {form.phone.trim()}
            </p>
          )}
        </div>
      </div>
    </div>
  )
}

interface MobileActionBarProps {
  mode: 'add' | 'edit'
  currentStep: MobileFormStepIndex
  pending: boolean
  isLastStep: boolean
  onBackStep: () => void
  onNextStep: () => void
  onSubmit: () => void
  onCancel: () => void
}

export function LocationFormMobileActionBar({
  mode,
  currentStep,
  pending,
  isLastStep,
  onBackStep,
  onNextStep,
  onSubmit,
  onCancel,
}: MobileActionBarProps) {
  const mobileNav = useMobileNavOptional()
  const showBack = currentStep > 0

  if (mobileNav?.isOpen) return null

  return (
    <div className="md:hidden mt-6 border-t border-outline-variant/30 bg-surface-container-lowest/95 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))]">
      <div className="flex gap-2">
        {showBack ? (
          <button
            type="button"
            onClick={onBackStep}
            disabled={pending}
            className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1 rounded-xl border border-outline-variant/50 px-3 text-sm font-semibold text-on-surface-variant hover:bg-surface-container transition-colors cursor-pointer disabled:opacity-50"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden />
            Voltar
          </button>
        ) : (
          <button
            type="button"
            onClick={onCancel}
            disabled={pending}
            className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl border border-outline-variant/50 px-4 text-sm font-semibold text-on-surface-variant hover:bg-surface-container transition-colors cursor-pointer disabled:opacity-50"
          >
            Cancelar
          </button>
        )}

        {isLastStep ? (
          <button
            type="button"
            onClick={onSubmit}
            disabled={pending}
            className={`flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl text-sm font-bold text-white shadow-md transition-opacity hover:opacity-90 disabled:opacity-50 cursor-pointer ${primaryGradientClass}`}
          >
            {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <CheckCircle2 className="h-4 w-4" aria-hidden />}
            {pending ? 'Salvando…' : mode === 'add' ? 'Criar unidade' : 'Salvar'}
          </button>
        ) : (
          <button
            type="button"
            onClick={onNextStep}
            disabled={pending}
            className={`flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl text-sm font-bold text-white shadow-md transition-opacity hover:opacity-90 disabled:opacity-50 cursor-pointer ${primaryGradientClass}`}
          >
            Continuar
            <ChevronRight className="h-4 w-4" aria-hidden />
          </button>
        )}
      </div>
    </div>
  )
}

export function mobileStepPanelClass(step: MobileFormStepIndex, currentStep: MobileFormStepIndex): string {
  return currentStep === step ? 'block' : 'hidden md:block'
}
