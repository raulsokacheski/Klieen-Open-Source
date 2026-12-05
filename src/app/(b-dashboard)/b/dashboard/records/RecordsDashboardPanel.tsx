'use client'

import { ClipboardList, Plus, Stethoscope } from 'lucide-react'
import type { ProntuarioSchema } from '@/lib/actions/prontuario'
import { isLegacyClinicalSchemaKind } from '@/lib/clinical-documents/types/clinical-schema-config'
import { countActiveClinicalSections } from '@/lib/clinical-documents/types/clinical-schema-config'
import { BListPageLayout, BListPageHero } from '@/components/dashboard/BListPageLayout'
import { SidebarPlanTierHint } from '@/components/plans/SidebarPlanTierHint'
import { ListViewModeToggle } from '@/components/dashboard/ListViewModeToggle'
import { usePersistedViewMode } from '@/hooks/usePersistedViewMode'
import { SchemaCard, type SchemaItemHandlers } from './components/SchemaCard'
import { SchemaListRow } from './components/SchemaListRow'
import { isClinicalProntuarioSchema } from './components/schema-completeness'

const RECORDS_VIEW_STORAGE_KEY = 'klieen:b-dashboard:records-view'

function sortSchemas(schemas: ProntuarioSchema[]) {
  return [...schemas].sort((a, b) => {
    if (a.is_active !== b.is_active) return a.is_active ? -1 : 1
    return a.name.localeCompare(b.name, 'pt-BR')
  })
}

function StatCard({
  label,
  value,
  sub,
  accent,
}: {
  label: string
  value: string | number
  sub: string
  accent?: 'green' | 'amber'
}) {
  const colors = {
    green: 'border-green-600/20 bg-green-500/8 dark:bg-green-500/10',
    amber: 'border-amber-500/25 bg-amber-500/8 dark:bg-amber-500/10',
    default: 'border-outline-variant/30 bg-surface-container-lowest/80 dark:bg-surface-container-low/30',
  }
  const valueColors = {
    green: 'text-green-700 dark:text-green-300',
    amber: 'text-amber-700 dark:text-amber-300',
    default: 'text-on-surface',
  }
  const c = accent ?? 'default'
  return (
    <div className={`rounded-2xl border p-4 ${colors[c]}`}>
      <p className="text-[10px] font-extrabold uppercase tracking-widest text-on-surface-variant/70">
        {label}
      </p>
      <p className={`mt-1.5 text-2xl font-bold tabular-nums leading-none ${valueColors[c]}`}>{value}</p>
      <p className="mt-1 text-[11px] text-on-surface-variant/80 leading-snug">{sub}</p>
    </div>
  )
}

function RecordsStatsGrid({
  totalActive,
  inactive,
  withModules,
  incomplete,
}: {
  totalActive: number
  inactive: number
  withModules: number
  incomplete: number
}) {
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
      <StatCard
        label="Ativas"
        value={totalActive}
        sub={totalActive === 1 ? 'disponível para profissionais' : 'disponíveis para profissionais'}
        accent="green"
      />
      <StatCard label="Inativas" value={inactive} sub={inactive === 0 ? 'todas ativas' : 'ocultas no painel P'} />
      <div className="col-span-2 rounded-xl border border-primary/20 bg-primary/8 p-4 lg:col-span-1 dark:bg-primary/10">
        <p className="text-[10px] font-extrabold uppercase tracking-widest text-primary">Configuradas</p>
        <p className="mt-1.5 text-2xl font-bold tabular-nums leading-none text-on-surface">{withModules}</p>
        <p className="mt-1 text-[11px] text-on-surface-variant/80 leading-snug">
          {incomplete > 0
            ? `${incomplete} sem módulos ou campos`
            : 'com ao menos um módulo'}
        </p>
      </div>
    </div>
  )
}

function countIncomplete(schemas: ProntuarioSchema[]): number {
  return schemas.filter(s => {
    if (isClinicalProntuarioSchema(s)) {
      const config = s.clinical_config
      if (!config) return true
      return countActiveClinicalSections(config).main === 0
    }
    if (s.modules.length === 0) return true
    const formModules = s.modules.filter(m => m.module_type === 'custom_form')
    if (formModules.length === 0) return false
    return !formModules.some(m => m.fields.some(f => f.label.trim()))
  }).length
}

function countConfigured(schemas: ProntuarioSchema[]): number {
  return schemas.filter(s => {
    if (isClinicalProntuarioSchema(s)) {
      const config = s.clinical_config
      return config ? countActiveClinicalSections(config).main > 0 : false
    }
    return s.modules.length > 0
  }).length
}

interface Props extends SchemaItemHandlers {
  schemas: ProntuarioSchema[]
  pending: boolean
  readOnly?: boolean
  pageTitle?: string
  pageDescription?: string
  onAddCustom: () => void
  onAddProfessional: () => void
}

function RecordsCreateActions({
  pending,
  onAddCustom,
  onAddProfessional,
  layout = 'inline',
}: {
  pending: boolean
  onAddCustom: () => void
  onAddProfessional: () => void
  layout?: 'inline' | 'stacked'
}) {
  const customClass =
    layout === 'stacked'
      ? 'inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-outline-variant/50 bg-surface px-5 py-2.5 text-sm font-bold text-on-surface shadow-sm transition-colors hover:bg-surface-container disabled:opacity-50'
      : 'inline-flex w-full shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl border border-outline-variant/50 bg-surface px-4 py-2.5 text-sm font-bold text-on-surface shadow-sm transition-colors hover:bg-surface-container disabled:opacity-50 sm:w-auto sm:py-3'

  const professionalClass =
    layout === 'stacked'
      ? 'inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-bold text-on-primary shadow-md transition-opacity hover:opacity-90 disabled:opacity-50'
      : 'inline-flex w-full shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-on-primary shadow-md transition-opacity hover:opacity-90 disabled:opacity-50 sm:w-auto sm:py-3'

  return (
    <>
      <button type="button" onClick={onAddCustom} disabled={pending} className={customClass}>
        <Plus className="h-4 w-4 shrink-0" aria-hidden />
        Nova ficha customizada
      </button>
      <button type="button" onClick={onAddProfessional} disabled={pending} className={professionalClass}>
        <Stethoscope className="h-4 w-4 shrink-0" aria-hidden />
        Ficha de profissionais
      </button>
    </>
  )
}

export function RecordsDashboardPanel({
  schemas,
  pending,
  readOnly = false,
  pageTitle = 'Fichas clínicas',
  pageDescription,
  onAddCustom,
  onAddProfessional,
  onEdit,
  onRequestDeactivate,
  onRequestDelete,
  onActivate,
}: Props) {
  const visibleSchemas = schemas.filter(s => !isLegacyClinicalSchemaKind(s.schema_kind))
  const total = visibleSchemas.length
  const totalActive = visibleSchemas.filter(s => s.is_active).length
  const inactive = total - totalActive
  const withModules = countConfigured(visibleSchemas)
  const incomplete = countIncomplete(visibleSchemas)
  const ordered = sortSchemas(visibleSchemas)
  const { mode: viewMode, setMode: setViewMode, hydrated } = usePersistedViewMode(
    RECORDS_VIEW_STORAGE_KEY,
    'list',
  )

  const itemHandlers: SchemaItemHandlers = {
    pending,
    readOnly,
    onEdit,
    onRequestDeactivate,
    onRequestDelete,
    onActivate,
  }

  const planBadge = readOnly ? <SidebarPlanTierHint label="Pro" inline /> : null

  if (total === 0) {
    return (
      <div id="painel-fichas" className="scroll-mt-20 space-y-5">
        <BListPageHero
          title={pageTitle}
          description={pageDescription}
          icon={ClipboardList}
          kicker="Prontuário clínico"
          titleAddon={planBadge}
        />
        <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-outline-variant/40 bg-surface-container/20 px-4 py-14 text-center sm:px-8 sm:py-20 dark:bg-surface-container/10">
          <span
            className="mb-5 flex h-16 w-16 items-center justify-center rounded-2xl"
            style={{ background: 'linear-gradient(135deg, rgba(0,80,97,0.12), rgba(24,105,125,0.06))' }}
            aria-hidden
          >
            <ClipboardList className="h-8 w-8 text-primary" />
          </span>
          <h2 className="mb-2 text-lg font-bold text-on-surface">Nenhuma ficha criada</h2>
          <p className="mb-6 max-w-md text-sm leading-relaxed text-on-surface-variant">
            Crie uma ficha customizada com módulos livres ou uma ficha de profissionais (Optometrista)
            para optometristas e demais profissionais de saúde visual.
          </p>
          {!readOnly ? (
            <div className="flex w-full max-w-sm flex-col gap-2 sm:flex-row sm:max-w-none sm:justify-center">
              <RecordsCreateActions
                pending={pending}
                onAddCustom={onAddCustom}
                onAddProfessional={onAddProfessional}
                layout="stacked"
              />
            </div>
          ) : null}
        </div>
      </div>
    )
  }

  return (
    <BListPageLayout
      id="painel-fichas"
      title={pageTitle}
      description={pageDescription}
      ctaLabel=""
      onAdd={() => {}}
      hideCta={readOnly}
      ctaActions={
        readOnly ? undefined : (
          <RecordsCreateActions
            pending={pending}
            onAddCustom={onAddCustom}
            onAddProfessional={onAddProfessional}
          />
        )
      }
      pending={pending}
      listTitle="Fichas cadastradas"
      listCount={total}
      heroIcon={ClipboardList}
      heroKicker="Prontuário clínico"
      heroTitleAddon={planBadge}
      stats={
        <RecordsStatsGrid
          totalActive={totalActive}
          inactive={inactive}
          withModules={withModules}
          incomplete={incomplete}
        />
      }
      listToolbar={
        <ListViewModeToggle mode={viewMode} onChange={setViewMode} hydrated={hydrated} />
      }
    >
      {viewMode === 'list' ? (
        <ul className="flex flex-col gap-2" aria-label="Fichas em lista">
          {ordered.map(s => (
            <SchemaListRow key={s.id} schema={s} {...itemHandlers} />
          ))}
        </ul>
      ) : (
        <ul
          className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3"
          aria-label="Fichas em cards"
        >
          {ordered.map(s => (
            <SchemaCard key={s.id} schema={s} {...itemHandlers} />
          ))}
        </ul>
      )}
    </BListPageLayout>
  )
}
