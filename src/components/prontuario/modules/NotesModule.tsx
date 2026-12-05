'use client'

import { useState, useTransition } from 'react'
import {
  addNoteEntry,
  type NoteEntry,
  type SchemaModule,
} from '@/lib/actions/prontuario'
import { readModuleInstructions } from '@/lib/prontuario/module-config'
import { buildEnsureProntuarioOptions } from '@/lib/prontuario/patient-context'
import { EntryTimeline, type TimelineEntry } from '../EntryTimeline'
import { ModuleInstructionsBanner } from '../prontuario-ui'

function formatNoteDate(iso: string) {
  return new Date(iso).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function NotesModule({
  module,
  schemaId,
  patientPhone,
  patientName,
  initialNotes,
  bookingId,
  businessPatientId,
  contactPhoneAvailable,
  readOnly = false,
}: {
  module: SchemaModule
  schemaId: string
  patientPhone: string
  patientName: string
  initialNotes: NoteEntry[]
  bookingId?: string
  businessPatientId?: string | null
  contactPhoneAvailable?: boolean
  readOnly?: boolean
}) {
  const patientContext = buildEnsureProntuarioOptions(
    businessPatientId,
    contactPhoneAvailable,
  )
  const [notes, setNotes] = useState<NoteEntry[]>(initialNotes)
  const [text, setText] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [isSaving, startSave] = useTransition()
  const instructions = readModuleInstructions(module.config)

  const timeline: TimelineEntry[] = notes.map(n => ({
    id: n.id,
    created_at: n.created_at,
    content: n.content,
    metaLabel: formatNoteDate(n.created_at),
    has_revisions: n.has_revisions,
  }))

  function handleAdd() {
    if (!text.trim() || isSaving) return
    setError(null)
    startSave(async () => {
      const res = await addNoteEntry(
        schemaId,
        module.id,
        patientPhone,
        patientName,
        text,
        bookingId,
        patientContext,
      )
      if (res.error) {
        setError(res.error)
        return
      }
      if (res.note) setNotes(prev => [res.note!, ...prev])
      setText('')
    })
  }

  return (
    <div className="space-y-4">
      <ModuleInstructionsBanner text={instructions} />
      <EntryTimeline
        entries={timeline}
        emptyMessage="Nenhuma anotação registrada ainda."
        composerPlaceholder="Descreva achados clínicos, orientações ou observações..."
        composerLabel="Adicionar anotação"
        text={text}
        onTextChange={setText}
        isSaving={isSaving}
        error={error}
        onAdd={handleAdd}
        amendResourceType="note"
        readOnly={readOnly}
      />
    </div>
  )
}
