'use client'

import { useState, useTransition } from 'react'
import { saveModuleData, type SchemaModule } from '@/lib/actions/prontuario'
import { saveEncounterFormData } from '@/lib/actions/prontuario-encounter'
import { validateCustomFormData } from '@/lib/prontuario/form-fields'
import { buildEnsureProntuarioOptions } from '@/lib/prontuario/patient-context'
import { readModuleInstructions } from '@/lib/prontuario/module-config'
import { ProntuarioFormFieldsGrid } from '../ProntuarioFormFieldsGrid'
import {
  ModuleInstructionsBanner,
  ProntuarioErrorAlert,
  ProntuarioSaveBar,
} from '../prontuario-ui'

export function CustomFormModule({
  module,
  schemaId,
  patientPhone,
  patientName,
  initialData,
  bookingId,
  businessPatientId,
  contactPhoneAvailable,
  readOnly = false,
}: {
  module: SchemaModule
  schemaId: string
  patientPhone: string
  patientName: string
  initialData: Record<string, unknown>
  bookingId?: string
  businessPatientId?: string | null
  contactPhoneAvailable?: boolean
  readOnly?: boolean
}) {
  const patientContext = buildEnsureProntuarioOptions(
    businessPatientId,
    contactPhoneAvailable,
  )
  const [data, setData] = useState<Record<string, unknown>>(() => ({ ...initialData }))
  const [isSaving, startSave] = useTransition()
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const instructions = readModuleInstructions(module.config)

  function handleSave() {
    if (readOnly) return
    const validationError = validateCustomFormData(module.fields, data)
    if (validationError) {
      setError(validationError)
      return
    }
    setError(null)
    startSave(async () => {
      const res = bookingId
        ? await saveEncounterFormData(
            schemaId,
            module.id,
            patientPhone,
            patientName,
            bookingId,
            data,
            patientContext,
          )
        : await saveModuleData(schemaId, module.id, patientPhone, patientName, data, {
            patientContext,
          })
      if ('error' in res && res.error) setError(res.error)
      else {
        setSaved(true)
        setTimeout(() => setSaved(false), 2000)
      }
    })
  }

  if (module.fields.length === 0) {
    return (
      <p className="text-sm italic text-on-surface-variant">
        Este formulário ainda não tem campos configurados.
      </p>
    )
  }

  return (
    <div className="space-y-4">
      <ModuleInstructionsBanner text={instructions} />
      <ProntuarioFormFieldsGrid
        fields={module.fields}
        mode={readOnly ? 'preview' : 'edit'}
        values={data}
        onFieldChange={
          readOnly
            ? undefined
            : (fieldId, value) => setData(d => ({ ...d, [fieldId]: value }))
        }
      />
      {readOnly && (
        <p className="text-xs italic text-on-surface-variant">
          Registro finalizado — somente leitura.
        </p>
      )}
      {error && <ProntuarioErrorAlert message={error} />}
      {!readOnly && (
        <ProntuarioSaveBar
          label="Salvar formulário"
          isSaving={isSaving}
          saved={saved}
          onSave={handleSave}
        />
      )}
    </div>
  )
}
