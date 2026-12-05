'use client'

import type { LucideIcon } from 'lucide-react'
import { LayoutList, PanelLeft, SquareStack } from 'lucide-react'
import {
  CLINICAL_PAPER_FORMAT_ICON,
  CLINICAL_RECORD_SECTION_ICONS,
} from '@/components/clinical-documents/clinical-record/clinical-record-section-icons'
import { ClinicalRecordMobileChrome } from '@/components/clinical-documents/clinical-record/ClinicalRecordMobileChrome'
import type { ClinicalRecordSectionId } from '@/lib/clinical-documents/types/clinical-record'

export const FICHA_SECTION_ANCHOR_PREFIX = 'ficha-section-'

export type FichaNavSectionId = ClinicalRecordSectionId | 'paper'

export type FichaFormViewMode = 'focus' | 'full'

export function fichaSectionAnchorId(id: FichaNavSectionId): string {
  return `${FICHA_SECTION_ANCHOR_PREFIX}${id}`
}

/** Labels curtos para o menu lateral (desktop). */
export const CLINICAL_RECORD_NAV_LABELS: Record<FichaNavSectionId, string> = {
  header: 'Cabeçalho',
  logo: 'Logo',
  patient: 'Paciente',
  anamnesis: 'Anamnese',
  visualAcuity: 'Acuidade',
  dnpDp: 'DNP / DP',
  retinoscopy: 'Objetiva',
  refraction: 'Afinamento',
  diagnosis: 'Observação',
  finalRx: 'RX final',
  ophthalmicExam: 'Exame',
  iop: 'PIO',
  conduct: 'Conduta',
  footer: 'Rodapé',
  paper: 'Papel',
}

export type ClinicalRecordNavTone = 'default' | 'objective' | 'subjective'

export type ClinicalRecordNavItem = {
  id: FichaNavSectionId
  label: string
  icon: LucideIcon
  enabled: boolean
  tone?: ClinicalRecordNavTone
}

type ClinicalRecordSectionNavProps = {
  items: ClinicalRecordNavItem[]
  viewMode: FichaFormViewMode
  activeSection: FichaNavSectionId
  onViewModeChange: (mode: FichaFormViewMode) => void
  onSelectSection: (id: FichaNavSectionId) => void
}

function navItemClass(
  isActive: boolean,
  enabled: boolean,
  tone: ClinicalRecordNavTone = 'default',
): string {
  if (isActive) {
    if (tone === 'objective') {
      return 'translate-x-0.5 bg-slate-700 text-white shadow-md dark:bg-slate-500 dark:text-slate-950'
    }
    if (tone === 'subjective') {
      return 'translate-x-0.5 bg-primary text-on-primary shadow-md'
    }
    return 'translate-x-0.5 bg-primary text-on-primary shadow-md'
  }
  if (tone === 'objective') {
    return enabled
      ? 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800/60'
      : 'text-slate-500/70 hover:bg-slate-100 dark:text-slate-500'
  }
  if (tone === 'subjective') {
    return enabled
      ? 'text-primary hover:bg-primary/10'
      : 'text-primary/60 hover:bg-primary/10'
  }
  return enabled
    ? 'text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface'
    : 'text-on-surface-variant/70 hover:bg-surface-container-high'
}

function navToneFor(id: FichaNavSectionId): ClinicalRecordNavTone | undefined {
  if (id === 'retinoscopy') return 'objective'
  if (id === 'refraction') return 'subjective'
  return undefined
}

/** Menu lateral — foco (um módulo) ou ficha completa. Desktop (`lg+`) + drawer mobile. */
export function ClinicalRecordSectionNav({
  items,
  viewMode,
  activeSection,
  onViewModeChange,
  onSelectSection,
}: ClinicalRecordSectionNavProps) {
  if (!items.length) return null

  return (
    <>
      <ClinicalRecordMobileChrome
        items={items}
        viewMode={viewMode}
        activeSection={activeSection}
        onViewModeChange={onViewModeChange}
        onSelectSection={(id) => onSelectSection(id as FichaNavSectionId)}
      />
      <nav
        aria-label="Navegação da ficha"
        className="sticky top-4 hidden w-64 shrink-0 self-start lg:block"
      >
        <div className="flex max-h-[calc(100vh-7.5rem)] flex-col overflow-hidden rounded-xl bg-surface-container-low shadow-sm">
          <div className="sticky top-0 z-10 border-b border-surface-container-highest bg-surface-container-low p-4">
            <div className="mb-4 flex items-center gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-primary-container text-on-primary-container">
                <PanelLeft className="h-[1.125rem] w-[1.125rem]" aria-hidden />
              </span>
              <div className="min-w-0">
                <h2 className="text-[11px] font-bold uppercase tracking-wide text-on-surface-variant">
                  Navegação
                </h2>
                <p className="text-[10px] leading-snug text-outline">
                  Escolha a seção da ficha
                </p>
              </div>
            </div>

            <div className="flex rounded-lg bg-surface-container-high p-1">
              <button
                type="button"
                onClick={() => onViewModeChange('focus')}
                title="Mostra só o módulo selecionado"
                className={`inline-flex flex-1 cursor-pointer items-center justify-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition-all ${
                  viewMode === 'focus'
                    ? 'bg-primary text-on-primary shadow-sm'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
                aria-pressed={viewMode === 'focus'}
              >
                <SquareStack className="h-3.5 w-3.5" aria-hidden />
                Módulo
              </button>
              <button
                type="button"
                onClick={() => onViewModeChange('full')}
                title="Mostra a ficha inteira e usa o menu como âncora"
                className={`inline-flex flex-1 cursor-pointer items-center justify-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition-all ${
                  viewMode === 'full'
                    ? 'bg-primary text-on-primary shadow-sm'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
                aria-pressed={viewMode === 'full'}
              >
                <LayoutList className="h-3.5 w-3.5" aria-hidden />
                Completa
              </button>
            </div>
          </div>

          <ul className="flex flex-col gap-1 overflow-y-auto p-4">
            {items.map((item) => {
              const Icon = item.icon
              const isActive = activeSection === item.id
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => onSelectSection(item.id)}
                    className={`flex w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide outline-none transition-all focus-visible:ring-2 focus-visible:ring-primary/40 ${navItemClass(isActive, item.enabled, item.tone)}`}
                  >
                    <Icon
                      className="h-[1.125rem] w-[1.125rem] shrink-0"
                      aria-hidden
                    />
                    <span className="truncate normal-case tracking-normal">{item.label}</span>
                    {!item.enabled ? (
                      <span
                        className={`ml-auto text-[10px] font-semibold uppercase tracking-wide ${
                          isActive ? 'opacity-80' : 'opacity-70'
                        }`}
                      >
                        off
                      </span>
                    ) : null}
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      </nav>
    </>
  )
}

export function buildClinicalRecordNavItems(options: {
  hideCadastroSections?: boolean
  hidePaperFormat?: boolean
  sections: Record<ClinicalRecordSectionId, boolean>
  /** When locked, inactive sections are not rendered — omit from nav. */
  sectionsLocked?: boolean
}): ClinicalRecordNavItem[] {
  const {
    hideCadastroSections = false,
    hidePaperFormat = false,
    sections,
    sectionsLocked = false,
  } = options

  const order: FichaNavSectionId[] = [
    ...(hideCadastroSections
      ? []
      : (['header', 'logo'] as ClinicalRecordSectionId[])),
    'patient',
    'anamnesis',
    'visualAcuity',
    'dnpDp',
    'retinoscopy',
    'refraction',
    'iop',
    'ophthalmicExam',
    'diagnosis',
    'finalRx',
    'conduct',
    'footer',
    ...(hidePaperFormat ? [] : (['paper'] as const)),
  ]

  return order
    .filter((id) => {
      if (id === 'paper') return true
      if (sectionsLocked && !sections[id]) return false
      return true
    })
    .map((id) => ({
      id,
      label: CLINICAL_RECORD_NAV_LABELS[id],
      icon:
        id === 'paper'
          ? CLINICAL_PAPER_FORMAT_ICON
          : CLINICAL_RECORD_SECTION_ICONS[id],
      enabled: id === 'paper' ? true : sections[id],
      tone: navToneFor(id),
    }))
}
