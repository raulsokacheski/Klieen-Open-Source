'use client'

import { useState } from 'react'
import {
  User,
  StickyNote,
  Paperclip,
  FileText,
  Activity,
  ChevronDown,
  ChevronUp,
  ClipboardList,
} from 'lucide-react'
import {
  type EncounterClinicalBundle,
  type PatientProntuario,
  type NoteEntry,
  type FileEntry,
  type EvolucaoEntry,
  type ProntuarioModuleType,
} from '@/lib/actions/prontuario'
import { PersonalInfoModule } from '@/components/prontuario/modules/PersonalInfoModule'
import { NotesModule } from '@/components/prontuario/modules/NotesModule'
import { FilesModule } from '@/components/prontuario/modules/FilesModule'
import { CustomFormModule } from '@/components/prontuario/modules/CustomFormModule'
import { EvolucaoModule } from '@/components/prontuario/modules/EvolucaoModule'
import { PatientEncounterTimeline } from '@/components/prontuario/PatientEncounterTimeline'
import { ClinicalProntuarioFichaPanel } from '@/components/clinical-documents/ClinicalProntuarioFichaPanel'
import type { ClinicalEditorContext } from '@/lib/actions/clinical-editor-context'
import type { ClinicalSpecialtyContext } from '@/lib/clinical-documents/types/specialty-context'
import { describeMissingSessionClinicalContext } from '@/lib/clinical-documents/describe-missing-session-clinical-context'
import { isClinicalSchemaKind, specialtyFromSchemaKind } from '@/lib/clinical-documents/types/clinical-schema-config'

const MODULE_META: Record<ProntuarioModuleType, { label: string; icon: React.ElementType; color: string }> = {
  personal_info: { label: 'Informações pessoais', icon: User, color: '#0077A8' },
  notes: { label: 'Anotações', icon: StickyNote, color: '#2E7D32' },
  files: { label: 'Arquivos', icon: Paperclip, color: '#6A1B9A' },
  custom_form: { label: 'Formulário', icon: FileText, color: '#D84315' },
  evolucao: { label: 'Evolução', icon: Activity, color: '#37474F' },
}

function ProntuarioInstancePanel({
  prontuario,
  patientPhone,
  patientName,
  businessId,
  bookingId,
  businessPatientId,
  contactPhoneAvailable,
  professionalId,
  patientBirthDate,
  patientOccupation,
  patientCity,
  patientCpf,
  editorContext,
  readOnly = false,
  onPrescriptionCreated,
  onDeclarationCreated,
}: {
  prontuario: PatientProntuario
  patientPhone: string
  patientName: string
  businessId: string
  bookingId?: string
  businessPatientId?: string | null
  contactPhoneAvailable?: boolean
  professionalId?: string | null
  patientBirthDate?: string | null
  patientOccupation?: string | null
  patientCity?: string | null
  patientCpf?: string | null
  editorContext?: ClinicalEditorContext | null
  readOnly?: boolean
  onPrescriptionCreated?: (documentId: string) => void
  onDeclarationCreated?: (documentId: string, specialty: ClinicalSpecialtyContext) => void
}) {
  const schema = prontuario.schema
  const isSessionContext = Boolean(bookingId)

  const [expandedModuleId, setExpandedModuleId] = useState<string | null>(
    () =>
      schema.modules.find(m => m.module_type !== 'personal_info')?.id ??
      schema.modules[0]?.id ??
      null,
  )

  const notesByModule = prontuario.notes.reduce<Record<string, NoteEntry[]>>((acc, n) => {
    if (!acc[n.module_id]) acc[n.module_id] = []
    acc[n.module_id].push(n)
    return acc
  }, {})
  const filesByModule = prontuario.files.reduce<Record<string, FileEntry[]>>((acc, f) => {
    if (!acc[f.module_id]) acc[f.module_id] = []
    acc[f.module_id].push(f)
    return acc
  }, {})
  const evolucaoByModule = prontuario.evolucao.reduce<Record<string, EvolucaoEntry[]>>((acc, e) => {
    if (!acc[e.module_id]) acc[e.module_id] = []
    acc[e.module_id].push(e)
    return acc
  }, {})

  function encounterForBooking(): EncounterClinicalBundle | null {
    if (!bookingId) return null
    return prontuario.encounters.find(e => e.bookingId === bookingId) ?? null
  }

  const sessionEncounter = encounterForBooking()
  const sessionFinalized = Boolean(sessionEncounter?.sessionEndedAt)
  const modulesReadOnly = readOnly || sessionFinalized

  function sessionNotesForModule(moduleId: string): NoteEntry[] {
    if (bookingId) {
      return (
        sessionEncounter?.notes.filter(n => n.module_id === moduleId) ??
        []
      )
    }
    return notesByModule[moduleId] ?? []
  }

  function sessionFilesForModule(moduleId: string): FileEntry[] {
    if (!bookingId) {
      return filesByModule[moduleId] ?? []
    }

    const byId = new Map<string, FileEntry>()
    for (const f of sessionEncounter?.files ?? []) {
      if (f.module_id === moduleId) byId.set(f.id, f)
    }
    for (const f of filesByModule[moduleId] ?? []) {
      if (!f.booking_id || f.booking_id === bookingId) byId.set(f.id, f)
    }
    for (const enc of prontuario.encounters) {
      if (enc.bookingId !== bookingId) continue
      for (const f of enc.files) {
        if (f.module_id === moduleId) byId.set(f.id, f)
      }
    }

    return [...byId.values()].sort((a, b) => b.created_at.localeCompare(a.created_at))
  }

  function sessionEvolucaoForModule(moduleId: string): EvolucaoEntry[] {
    if (bookingId) {
      return (
        sessionEncounter?.evolucao.filter(e => e.module_id === moduleId) ??
        []
      )
    }
    return evolucaoByModule[moduleId] ?? []
  }

  function renderSessionModuleBody(mod: (typeof schema.modules)[number]) {
    const sessionNotes = sessionNotesForModule(mod.id)
    const sessionFiles = sessionFilesForModule(mod.id)
    const sessionEvolucao = sessionEvolucaoForModule(mod.id)
    const sessionFormData =
      sessionEncounter?.snapshots[mod.id] ?? prontuario.moduleData[mod.id] ?? {}

    if (mod.module_type === 'notes') {
      return (
        <NotesModule
          module={mod}
          schemaId={schema.id}
          patientPhone={patientPhone}
          patientName={patientName}
          initialNotes={sessionNotes}
          bookingId={bookingId}
          businessPatientId={businessPatientId}
          contactPhoneAvailable={contactPhoneAvailable}
          readOnly={modulesReadOnly}
        />
      )
    }
    if (mod.module_type === 'files') {
      return (
        <FilesModule
          module={mod}
          schemaId={schema.id}
          patientPhone={patientPhone}
          patientName={patientName}
          businessId={businessId}
          initialFiles={sessionFiles}
          bookingId={bookingId}
          businessPatientId={businessPatientId}
          contactPhoneAvailable={contactPhoneAvailable}
          readOnly={modulesReadOnly}
        />
      )
    }
    if (mod.module_type === 'custom_form') {
      return (
        <CustomFormModule
          module={mod}
          schemaId={schema.id}
          patientPhone={patientPhone}
          patientName={patientName}
          initialData={sessionFormData}
          bookingId={bookingId}
          businessPatientId={businessPatientId}
          contactPhoneAvailable={contactPhoneAvailable}
          readOnly={modulesReadOnly}
        />
      )
    }
    if (mod.module_type === 'evolucao') {
      return (
        <EvolucaoModule
          module={mod}
          schemaId={schema.id}
          patientPhone={patientPhone}
          patientName={patientName}
          initialEntries={sessionEvolucao}
          bookingId={bookingId}
          businessPatientId={businessPatientId}
          contactPhoneAvailable={contactPhoneAvailable}
          readOnly={modulesReadOnly}
        />
      )
    }
    return null
  }

  if (isClinicalSchemaKind(schema.schema_kind)) {
    if (isSessionContext && bookingId && professionalId && editorContext) {
      return (
        <ClinicalProntuarioFichaPanel
          schema={schema}
          businessId={businessId}
          bookingId={bookingId}
          businessPatientId={businessPatientId ?? null}
          professionalId={professionalId}
          editorContext={editorContext}
          patient={{
            fullName: patientName,
            birthDate: patientBirthDate,
            phone: patientPhone,
            occupation: patientOccupation,
            cpf: patientCpf,
            city: patientCity,
          }}
          readOnly={modulesReadOnly}
          onPrescriptionCreated={onPrescriptionCreated}
          onDeclarationCreated={onDeclarationCreated}
        />
      )
    }

    return (
      <div className="px-5 py-4">
        <p className="text-sm text-on-surface-variant">
          {isSessionContext
            ? describeMissingSessionClinicalContext({
                professionalId: professionalId ?? null,
                editorContext,
              })
            : (
              <>
                As fichas clínicas deste paciente estão em{' '}
                <span className="font-semibold text-on-surface">Documentos clínicos</span> abaixo.
                Abra cada atendimento para visualizar, imprimir ou baixar PDF.
              </>
            )}
        </p>
      </div>
    )
  }

  if (schema.modules.length === 0) {
    return (
      <div className="px-4 py-3">
        <p className="text-sm italic text-on-surface-variant">
          Este prontuário não tem módulos configurados.
        </p>
      </div>
    )
  }

  if (!isSessionContext) {
    const personalModule = schema.modules.find(m => m.module_type === 'personal_info')
    return (
      <div className="space-y-6 px-5 py-4">
        {personalModule && (
          <div>
            <p className="mb-3 text-[10px] font-bold uppercase tracking-widest text-primary/60">
              Dados de Cadastro
            </p>
            <PersonalInfoModule
              module={personalModule}
              schemaId={schema.id}
              patientPhone={patientPhone}
              patientName={patientName}
              initialData={prontuario.moduleData[personalModule.id] ?? {}}
              businessPatientId={businessPatientId}
              contactPhoneAvailable={contactPhoneAvailable}
              readOnly={readOnly}
            />
          </div>
        )}

        <div>
          <div className="mb-3 flex items-center gap-2">
            <ClipboardList className="h-4 w-4 text-primary" />
            <p className="text-[10px] font-bold uppercase tracking-widest text-primary/60">
              Histórico por atendimento
            </p>
          </div>
          <PatientEncounterTimeline
            prontuario={prontuario}
            patientPhone={patientPhone}
            patientName={patientName}
            businessId={businessId}
            businessPatientId={businessPatientId}
            contactPhoneAvailable={contactPhoneAvailable}
            readOnly={readOnly}
          />
        </div>
      </div>
    )
  }

  const sessionModules = schema.modules.filter(m => m.module_type !== 'personal_info')
  const personalModule = schema.modules.find(m => m.module_type === 'personal_info')

  return (
    <>
      {personalModule ? (
        <div className="border-b border-outline-variant/20 px-5 py-4">
          <p className="mb-3 text-[10px] font-bold uppercase tracking-widest text-primary/60">
            Dados de Cadastro
          </p>
          <PersonalInfoModule
            module={personalModule}
            schemaId={schema.id}
            patientPhone={patientPhone}
            patientName={patientName}
            initialData={prontuario.moduleData[personalModule.id] ?? {}}
            businessPatientId={businessPatientId}
            contactPhoneAvailable={contactPhoneAvailable}
            readOnly={modulesReadOnly}
          />
        </div>
      ) : null}

      {modulesReadOnly ? (
        <div className="space-y-5 px-5 py-4">
          <p className="text-[10px] font-bold uppercase tracking-widest text-primary/60">
            Registro deste atendimento
          </p>
          {sessionModules.map(mod => {
            const meta = MODULE_META[mod.module_type]
            return (
              <div key={mod.id}>
                <p className="mb-2 text-xs font-bold uppercase tracking-wide text-outline">
                  {mod.title || meta.label}
                </p>
                {renderSessionModuleBody(mod)}
              </div>
            )
          })}
        </div>
      ) : (
      <div className="divide-y divide-outline-variant/20">
        {sessionModules.map(mod => {
          const meta = MODULE_META[mod.module_type]
          const Icon = meta.icon
          const isExpanded = expandedModuleId === mod.id

          return (
            <div key={mod.id}>
              <button
                type="button"
                onClick={() => setExpandedModuleId(prev => (prev === mod.id ? null : mod.id))}
                className={`flex w-full cursor-pointer items-center gap-3 px-5 py-3.5 text-left transition-colors ${
                  isExpanded ? 'bg-surface-container-high/40' : 'hover:bg-surface-container-high/20'
                }`}
              >
                <div
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl"
                  style={{ backgroundColor: `${meta.color}20` }}
                >
                  <Icon className="h-4 w-4" style={{ color: meta.color }} />
                </div>
                <p className="flex-1 truncate text-sm font-semibold text-on-surface">
                  {mod.title || meta.label}
                </p>
                {isExpanded ? (
                  <ChevronUp className="h-4 w-4 shrink-0 text-primary/50" />
                ) : (
                  <ChevronDown className="h-4 w-4 shrink-0 text-outline" />
                )}
              </button>

              <div
                className={
                  isExpanded
                    ? 'border-t border-outline-variant/10 bg-surface/40 px-5 pb-6 pt-4'
                    : 'hidden'
                }
                aria-hidden={!isExpanded}
              >
                {renderSessionModuleBody(mod)}
              </div>
            </div>
          )
        })}
      </div>
      )}
    </>
  )
}

interface ProntuarioPanelProps {
  businessId: string
  patientPhone: string
  patientName: string
  prontuarios: PatientProntuario[]
  bookingId?: string
  businessPatientId?: string | null
  contactPhoneAvailable?: boolean
  professionalId?: string | null
  patientBirthDate?: string | null
  patientOccupation?: string | null
  patientCity?: string | null
  patientCpf?: string | null
  editorContext?: ClinicalEditorContext | null
  readOnly?: boolean
  onPrescriptionCreated?: (documentId: string) => void
  onDeclarationCreated?: (documentId: string, specialty: ClinicalSpecialtyContext) => void
}

export function ProntuarioPanel({
  businessId,
  patientPhone,
  patientName,
  prontuarios,
  bookingId,
  businessPatientId,
  contactPhoneAvailable,
  professionalId,
  patientBirthDate,
  patientOccupation,
  patientCity,
  patientCpf,
  editorContext,
  readOnly = false,
  onPrescriptionCreated,
  onDeclarationCreated,
}: ProntuarioPanelProps) {
  const [activeSchemaIdx, setActiveSchemaIdx] = useState(0)

  if (prontuarios.length === 0) {
    return (
      <div className="rounded-2xl border border-outline-variant/40 bg-surface-container-low p-5">
        <p className="mb-2 text-xs font-bold uppercase tracking-widest text-outline">Prontuário</p>
        <p className="text-sm italic text-on-surface-variant">
          Nenhum prontuário ativo. Configure prontuários no painel administrativo.
        </p>
      </div>
    )
  }

  const current = prontuarios[activeSchemaIdx]

  return (
    <div className="overflow-hidden rounded-2xl border border-outline-variant/40 bg-surface-container-low">
      <div className="flex items-center justify-between gap-3 border-b border-outline-variant/30 px-5 py-3.5">
        <p className="text-sm font-semibold text-on-surface">{patientName}</p>
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-primary/10">
          <Activity className="h-4 w-4 text-primary" />
        </div>
      </div>

      {prontuarios.length > 1 && (
        <div className="hide-scrollbar flex overflow-x-auto border-b border-outline-variant/20">
          {prontuarios.map((p, i) => (
            <button
              key={p.schema_id}
              type="button"
              onClick={() => setActiveSchemaIdx(i)}
              className={`shrink-0 cursor-pointer border-b-2 px-4 py-2.5 text-xs font-semibold transition-colors ${
                i === activeSchemaIdx
                  ? 'border-primary text-primary'
                  : 'border-transparent text-on-surface-variant hover:text-on-surface'
              }`}
            >
              {p.schema.name}
            </button>
          ))}
        </div>
      )}

      {prontuarios.length === 1 && (
        <div style={{ height: 2, backgroundColor: current.schema.color }} />
      )}

      <ProntuarioInstancePanel
        prontuario={current}
        patientPhone={patientPhone}
        patientName={patientName}
        businessId={businessId}
        bookingId={bookingId}
        businessPatientId={businessPatientId}
        contactPhoneAvailable={contactPhoneAvailable}
        professionalId={professionalId}
        patientBirthDate={patientBirthDate}
        patientOccupation={patientOccupation}
        patientCity={patientCity}
        patientCpf={patientCpf}
        editorContext={editorContext}
        readOnly={readOnly}
        onPrescriptionCreated={onPrescriptionCreated}
        onDeclarationCreated={onDeclarationCreated}
      />
    </div>
  )
}
