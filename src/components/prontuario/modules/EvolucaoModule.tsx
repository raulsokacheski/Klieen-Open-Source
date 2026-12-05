'use client'

import { useState, useTransition } from 'react'
import {
  addEvolucaoEntry,
  type EvolucaoEntry,
  type SchemaModule,
} from '@/lib/actions/prontuario'
import { readModuleInstructions } from '@/lib/prontuario/module-config'
import { buildEnsureProntuarioOptions } from '@/lib/prontuario/patient-context'
import { EntryTimeline, type TimelineEntry } from '../EntryTimeline'
import { ModuleInstructionsBanner, prontuarioInputClass, prontuarioLabelClass } from '../prontuario-ui'

function formatSessionLabel(entry: EvolucaoEntry) {
  if (entry.session_date) {
    return new Date(entry.session_date + 'T12:00:00').toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    })
  }
  return new Date(entry.created_at).toLocaleDateString('pt-BR')
}

export function EvolucaoModule({
  module,
  schemaId,
  patientPhone,
  patientName,
  initialEntries,
  bookingId,
  businessPatientId,
  contactPhoneAvailable,
  readOnly = false,
}: {
  module: SchemaModule
  schemaId: string
  patientPhone: string
  patientName: string
  initialEntries: EvolucaoEntry[]
  bookingId?: string
  businessPatientId?: string | null
  contactPhoneAvailable?: boolean
  readOnly?: boolean
}) {
  const patientContext = buildEnsureProntuarioOptions(
    businessPatientId,
    contactPhoneAvailable,
  )
  const [entries, setEntries] = useState<EvolucaoEntry[]>(initialEntries)
  const [text, setText] = useState('')
  const [sessionDate, setSessionDate] = useState(() => new Date().toISOString().split('T')[0])
  const [error, setError] = useState<string | null>(null)
  const [isSaving, startSave] = useTransition()
  const instructions = readModuleInstructions(module.config)

  const timeline: TimelineEntry[] = entries.map(e => ({
    id: e.id,
    created_at: e.created_at,
    content: e.content,
    metaLabel: `Sessão ${formatSessionLabel(e)}`,
    has_revisions: e.has_revisions,
  }))

  function handleAdd() {
    if (!text.trim() || isSaving) return
    setError(null)
    startSave(async () => {
      const res = await addEvolucaoEntry(
        schemaId,
        module.id,
        patientPhone,
        patientName,
        text,
        sessionDate,
        bookingId,
        patientContext,
      )
      if (res.error) {
        setError(res.error)
        return
      }
      if (res.entry) setEntries(prev => [res.entry!, ...prev])
      setText('')
    })
  }

  return (
    <div className="space-y-4">
      <ModuleInstructionsBanner text={instructions} />
      <EntryTimeline
        entries={timeline}
        emptyMessage="Nenhuma evolução registrada ainda."
        composerPlaceholder="Descreva a evolução clínica desta sessão..."
        composerLabel="Registrar evolução"
        text={text}
        onTextChange={setText}
        isSaving={isSaving}
        error={error}
        onAdd={handleAdd}
        amendResourceType="evolucao"
        readOnly={readOnly}
        headerExtra={
          !readOnly ? (
            <div>
              <label className={prontuarioLabelClass}>Data da sessão</label>
              <input
                type="date"
                value={sessionDate}
                onChange={e => setSessionDate(e.target.value)}
                className={prontuarioInputClass}
              />
            </div>
          ) : undefined
        }
      />
    </div>
  )
}
