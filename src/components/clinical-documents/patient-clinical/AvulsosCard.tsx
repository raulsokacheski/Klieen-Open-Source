'use client'

import { FileStack } from 'lucide-react'
import type { ClinicalTimelineEntry, ClinicalTimelineGroup } from '@/lib/actions/clinical-timeline'
import type { PatientProntuario } from '@/lib/actions/prontuario'
import { NotesModule } from '@/components/prontuario/modules/NotesModule'
import { FilesModule } from '@/components/prontuario/modules/FilesModule'
import { EvolucaoModule } from '@/components/prontuario/modules/EvolucaoModule'
import { clinicalModulesOf } from '@/components/prontuario/PatientEncounterTimeline'
import { TimelineEntryRow } from './ClinicalTimelineAccordion'

function countEntries(items: ClinicalTimelineEntry[]): number {
  return items.reduce((total, item) => total + 1 + countEntries(item.addenda), 0)
}

type AvulsosCardProps = {
  group: ClinicalTimelineGroup | null
  modularProntuarios: PatientProntuario[]
  loadingItemId: string | null
  onOpenEntry: (entry: ClinicalTimelineEntry) => void
  patientPhone: string
  patientName: string
  businessId: string
  businessPatientId?: string | null
  contactPhoneAvailable?: boolean
}

/**
 * Card para tudo que não pertence a nenhuma consulta específica: documentos
 * clínicos avulsos (grupo `bookingId: null`) e notas/arquivos/evolução
 * avulsos de cada ficha customizada. Somente leitura de exibição — não há
 * hoje um fluxo de criar nota/arquivo/evolução avulsos fora de um atendimento.
 */
export function AvulsosCard({
  group,
  modularProntuarios,
  loadingItemId,
  onOpenEntry,
  patientPhone,
  patientName,
  businessId,
  businessPatientId,
  contactPhoneAvailable,
}: AvulsosCardProps) {
  const docCount = group ? countEntries(group.items) : 0

  const schemaSections = modularProntuarios
    .map((prontuario) => {
      const modules = clinicalModulesOf(prontuario.schema).filter((mod) => {
        if (mod.module_type === 'notes') return prontuario.notes.length > 0
        if (mod.module_type === 'files') return prontuario.files.length > 0
        if (mod.module_type === 'evolucao') return prontuario.evolucao.length > 0
        return false
      })
      return { prontuario, modules }
    })
    .filter((s) => s.modules.length > 0)

  const hasBody = docCount > 0 || schemaSections.length > 0
  if (!hasBody) return null

  return (
    <section className="overflow-hidden rounded-md border border-outline-variant/40 bg-surface-container-lowest">
      <div className="flex items-center gap-2 px-3 py-2.5">
        <FileStack className="h-4 w-4 shrink-0 text-outline" />
        <p className="text-sm font-semibold text-on-surface">Avulsos</p>
        <p className="text-[11px] text-outline">Fora de atendimento específico</p>
      </div>

      <div className="space-y-5 border-t border-outline-variant/25 px-3 py-4">
        {docCount > 0 && group ? (
          <div>
            <p className="mb-2 text-[10px] font-bold uppercase tracking-widest text-primary/60">
              Documentos clínicos
            </p>
            <ul className="rounded border border-outline-variant/25 bg-surface-container-low px-2">
              {group.items.map((item) => (
                <TimelineEntryRow
                  key={`${item.kind}-${item.id}`}
                  entry={item}
                  loadingItemId={loadingItemId}
                  onOpen={onOpenEntry}
                />
              ))}
            </ul>
          </div>
        ) : null}

        {schemaSections.map(({ prontuario, modules }) => (
          <div key={prontuario.schema_id}>
            <p className="mb-2 text-[10px] font-bold uppercase tracking-widest text-primary/60">
              Ficha customizada · {prontuario.schema.name}
            </p>
            <div className="space-y-4">
              {modules.map((mod) => {
                if (mod.module_type === 'notes') {
                  return (
                    <div key={mod.id}>
                      <p className="mb-2 text-xs font-bold uppercase tracking-wide text-outline">
                        {mod.title || 'Anotações'}
                      </p>
                      <NotesModule
                        module={mod}
                        schemaId={prontuario.schema_id}
                        patientPhone={patientPhone}
                        patientName={patientName}
                        initialNotes={prontuario.notes.filter((n) => n.module_id === mod.id)}
                        businessPatientId={businessPatientId}
                        contactPhoneAvailable={contactPhoneAvailable}
                        readOnly
                      />
                    </div>
                  )
                }
                if (mod.module_type === 'files') {
                  return (
                    <div key={mod.id}>
                      <p className="mb-2 text-xs font-bold uppercase tracking-wide text-outline">
                        {mod.title || 'Arquivos'}
                      </p>
                      <FilesModule
                        module={mod}
                        schemaId={prontuario.schema_id}
                        patientPhone={patientPhone}
                        patientName={patientName}
                        businessId={businessId}
                        initialFiles={prontuario.files.filter((f) => f.module_id === mod.id)}
                        businessPatientId={businessPatientId}
                        contactPhoneAvailable={contactPhoneAvailable}
                        readOnly
                      />
                    </div>
                  )
                }
                if (mod.module_type === 'evolucao') {
                  return (
                    <div key={mod.id}>
                      <p className="mb-2 text-xs font-bold uppercase tracking-wide text-outline">
                        {mod.title || 'Evolução'}
                      </p>
                      <EvolucaoModule
                        module={mod}
                        schemaId={prontuario.schema_id}
                        patientPhone={patientPhone}
                        patientName={patientName}
                        initialEntries={prontuario.evolucao.filter((e) => e.module_id === mod.id)}
                        businessPatientId={businessPatientId}
                        contactPhoneAvailable={contactPhoneAvailable}
                        readOnly
                      />
                    </div>
                  )
                }
                return null
              })}
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}
