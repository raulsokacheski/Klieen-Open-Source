'use client'

import { useState } from 'react'
import { Calendar, ChevronDown, ChevronUp } from 'lucide-react'
import type {
  EncounterClinicalBundle,
  PatientProntuario,
  ProntuarioModuleType,
  ProntuarioSchema,
} from '@/lib/actions/prontuario'
import { NotesModule } from '@/components/prontuario/modules/NotesModule'
import { FilesModule } from '@/components/prontuario/modules/FilesModule'
import { CustomFormModule } from '@/components/prontuario/modules/CustomFormModule'
import { EvolucaoModule } from '@/components/prontuario/modules/EvolucaoModule'

const MODULE_LABELS: Record<ProntuarioModuleType, string> = {
  personal_info: 'Dados pessoais (snapshot)',
  notes: 'Anotações',
  files: 'Arquivos',
  custom_form: 'Formulário',
  evolucao: 'Evolução',
}

/** Módulos clínicos (exclui "Dados de Cadastro", que não é por atendimento). */
export function clinicalModulesOf(schema: ProntuarioSchema) {
  return schema.modules.filter(m => m.module_type !== 'personal_info')
}

/** Se o atendimento tem algum dado preenchido em qualquer módulo clínico do schema. */
export function encounterHasClinicalContent(
  encounter: EncounterClinicalBundle,
  schema: ProntuarioSchema,
): boolean {
  const hasSnapshots = Boolean(
    encounter.snapshots && Object.keys(encounter.snapshots).length > 0,
  )
  return (
    clinicalModulesOf(schema).some(m => {
      if (m.module_type === 'notes') return encounter.notes.some(n => n.module_id === m.id)
      if (m.module_type === 'files') return encounter.files.some(f => f.module_id === m.id)
      if (m.module_type === 'evolucao') return encounter.evolucao.some(e => e.module_id === m.id)
      if (m.module_type === 'custom_form') return Boolean(encounter.snapshots[m.id])
      return false
    }) || hasSnapshots
  )
}

/**
 * Corpo dos módulos clínicos (Anotações/Arquivos/Evolução/Formulário) de um
 * atendimento, sem o cabeçalho/accordion. Reutilizado por `EncounterCard`
 * (fluxo de sessão) e pelo `ConsultationCard` da timeline unificada do
 * paciente.
 */
export function EncounterModulesBody({
  encounter,
  schema,
  patientPhone,
  patientName,
  businessId,
  businessPatientId,
  contactPhoneAvailable,
  readOnly = false,
}: {
  encounter: EncounterClinicalBundle
  schema: ProntuarioSchema
  patientPhone: string
  patientName: string
  businessId: string
  businessPatientId?: string | null
  contactPhoneAvailable?: boolean
  readOnly?: boolean
}) {
  const finalized = Boolean(encounter.sessionEndedAt)
  const modulesReadOnly = readOnly || finalized

  const clinicalModules = clinicalModulesOf(schema)

  return (
    <>
      {clinicalModules.map(mod => {
        if (mod.module_type === 'notes') {
          const notes = encounter.notes.filter(n => n.module_id === mod.id)
          if (!notes.length && finalized) return null
          return (
            <div key={mod.id}>
              <p className="mb-2 text-xs font-bold uppercase tracking-wide text-outline">
                {mod.title || MODULE_LABELS.notes}
              </p>
              <NotesModule
                module={mod}
                schemaId={schema.id}
                patientPhone={patientPhone}
                patientName={patientName}
                initialNotes={notes}
                bookingId={encounter.bookingId}
                businessPatientId={businessPatientId}
                contactPhoneAvailable={contactPhoneAvailable}
                readOnly={modulesReadOnly}
              />
            </div>
          )
        }
        if (mod.module_type === 'evolucao') {
          const entries = encounter.evolucao.filter(e => e.module_id === mod.id)
          if (!entries.length && finalized) return null
          return (
            <div key={mod.id}>
              <p className="mb-2 text-xs font-bold uppercase tracking-wide text-outline">
                {mod.title || MODULE_LABELS.evolucao}
              </p>
              <EvolucaoModule
                module={mod}
                schemaId={schema.id}
                patientPhone={patientPhone}
                patientName={patientName}
                initialEntries={entries}
                bookingId={encounter.bookingId}
                businessPatientId={businessPatientId}
                contactPhoneAvailable={contactPhoneAvailable}
                readOnly={modulesReadOnly}
              />
            </div>
          )
        }
        if (mod.module_type === 'files') {
          const files = encounter.files.filter(f => f.module_id === mod.id)
          if (!files.length && finalized) return null
          return (
            <div key={mod.id}>
              <p className="mb-2 text-xs font-bold uppercase tracking-wide text-outline">
                {mod.title || MODULE_LABELS.files}
              </p>
              <FilesModule
                module={mod}
                schemaId={schema.id}
                patientPhone={patientPhone}
                patientName={patientName}
                businessId={businessId}
                initialFiles={files}
                bookingId={encounter.bookingId}
                businessPatientId={businessPatientId}
                contactPhoneAvailable={contactPhoneAvailable}
                readOnly={modulesReadOnly}
              />
            </div>
          )
        }
        if (mod.module_type === 'custom_form') {
          const snap = encounter.snapshots[mod.id]
          if (!snap && finalized) return null
          return (
            <div key={mod.id}>
              <p className="mb-2 text-xs font-bold uppercase tracking-wide text-outline">
                {mod.title || MODULE_LABELS.custom_form}
              </p>
              <CustomFormModule
                module={mod}
                schemaId={schema.id}
                patientPhone={patientPhone}
                patientName={patientName}
                initialData={snap ?? {}}
                bookingId={encounter.bookingId}
                businessPatientId={businessPatientId}
                contactPhoneAvailable={contactPhoneAvailable}
                readOnly={modulesReadOnly}
              />
            </div>
          )
        }
        return null
      })}
    </>
  )
}

function formatEncounterDate(enc: EncounterClinicalBundle) {
  const raw = enc.preferredDate ?? enc.sessionEndedAt
  if (!raw) return 'Atendimento'
  const d = raw.includes('T') ? raw : `${raw}T12:00:00`
  return new Date(d).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

function EncounterCard({
  encounter,
  prontuario,
  patientPhone,
  patientName,
  businessId,
  businessPatientId,
  contactPhoneAvailable,
  readOnly = false,
  defaultExpanded = false,
}: {
  encounter: EncounterClinicalBundle
  prontuario: PatientProntuario
  patientPhone: string
  patientName: string
  businessId: string
  businessPatientId?: string | null
  contactPhoneAvailable?: boolean
  readOnly?: boolean
  defaultExpanded?: boolean
}) {
  const [expanded, setExpanded] = useState(defaultExpanded)
  const finalized = Boolean(encounter.sessionEndedAt)
  const schema = prontuario.schema

  const hasContent = encounterHasClinicalContent(encounter, schema)

  if (!hasContent && finalized) return null

  return (
    <div className="overflow-hidden rounded-2xl border border-outline-variant/35 bg-surface-container-low">
      <button
        type="button"
        onClick={() => setExpanded(v => !v)}
        className="flex w-full cursor-pointer items-center gap-3 px-4 py-3.5 text-left hover:bg-surface-container-high/30"
      >
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10">
          <Calendar className="h-4 w-4 text-primary" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-on-surface">
            {formatEncounterDate(encounter)}
            {encounter.serviceName ? ` — ${encounter.serviceName}` : ''}
          </p>
          <p className="text-[10px] text-outline">
            {finalized ? 'Finalizado' : 'Em andamento'}
          </p>
        </div>
        {expanded ? (
          <ChevronUp className="h-4 w-4 text-outline" />
        ) : (
          <ChevronDown className="h-4 w-4 text-outline" />
        )}
      </button>

      {expanded && (
        <div className="space-y-6 border-t border-outline-variant/20 px-4 py-4">
          <EncounterModulesBody
            encounter={encounter}
            schema={schema}
            patientPhone={patientPhone}
            patientName={patientName}
            businessId={businessId}
            businessPatientId={businessPatientId}
            contactPhoneAvailable={contactPhoneAvailable}
            readOnly={readOnly}
          />
        </div>
      )}
    </div>
  )
}

export function PatientEncounterTimeline({
  prontuario,
  patientPhone,
  patientName,
  businessId,
  businessPatientId,
  contactPhoneAvailable,
  readOnly = false,
}: {
  prontuario: PatientProntuario
  patientPhone: string
  patientName: string
  businessId: string
  businessPatientId?: string | null
  contactPhoneAvailable?: boolean
  readOnly?: boolean
}) {
  if (!prontuario.encounters.length) {
    return (
      <p className="text-sm italic text-on-surface-variant">
        Nenhum atendimento com registro clínico ainda.
      </p>
    )
  }

  return (
    <div className="space-y-3">
      {prontuario.encounters.map((enc, index) => (
        <EncounterCard
          key={enc.bookingId}
          encounter={enc}
          prontuario={prontuario}
          patientPhone={patientPhone}
          patientName={patientName}
          businessId={businessId}
          businessPatientId={businessPatientId}
          contactPhoneAvailable={contactPhoneAvailable}
          readOnly={readOnly}
          defaultExpanded={index === 0}
        />
      ))}
    </div>
  )
}
