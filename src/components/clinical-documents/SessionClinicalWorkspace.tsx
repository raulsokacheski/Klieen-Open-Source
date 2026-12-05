'use client'

import { useMemo } from 'react'
import { ClipboardList } from 'lucide-react'
import { ProntuarioPanel } from '@/app/(dashboard)/p/dashboard/session/ProntuarioPanel'
import { SessionClinicalTools } from '@/components/clinical-documents/SessionClinicalTools'
import type { ClinicalEditorContext } from '@/lib/actions/clinical-editor-context'
import type { PatientProntuario } from '@/lib/actions/prontuario'
import { isClinicalSchemaKind } from '@/lib/clinical-documents/types/clinical-schema-config'

type SessionClinicalWorkspaceProps = {
  businessId: string
  bookingId: string
  businessPatientId: string | null
  professionalId: string | null
  patientName: string
  patientPhone: string
  contactPhoneAvailable?: boolean
  patientBirthDate?: string | null
  patientOccupation?: string | null
  patientCity?: string | null
  patientCpf?: string | null
  prontuarios: PatientProntuario[]
  editorContext: ClinicalEditorContext | null
  prontuarioReadOnly?: boolean
  isSecretariado?: boolean
  canUseClinicalPrescription?: boolean
}

export function SessionClinicalWorkspace({
  businessId,
  bookingId,
  businessPatientId,
  professionalId,
  patientName,
  patientPhone,
  contactPhoneAvailable,
  patientBirthDate,
  patientOccupation,
  patientCity,
  patientCpf,
  prontuarios,
  editorContext,
  prontuarioReadOnly = false,
  isSecretariado = false,
  canUseClinicalPrescription = false,
}: SessionClinicalWorkspaceProps) {
  const modularProntuarios = useMemo(
    () => prontuarios.filter(p => !isClinicalSchemaKind(p.schema.schema_kind)),
    [prontuarios],
  )

  const hasClinicalSchema = prontuarios.some(p => isClinicalSchemaKind(p.schema.schema_kind))

  return (
    <div className="overflow-hidden rounded-2xl border border-outline-variant/40 bg-surface-container-low">
      <div className="flex items-center gap-2 border-b border-outline-variant/30 px-4 py-3">
        <ClipboardList className="h-3.5 w-3.5 text-primary" />
        <span className="text-xs font-semibold text-primary">Prontuário</span>
      </div>

      <div className="p-4 sm:p-5">
        {hasClinicalSchema ? (
          <SessionClinicalTools
            businessId={businessId}
            bookingId={bookingId}
            businessPatientId={businessPatientId}
            professionalId={professionalId}
            patientName={patientName}
            patientPhone={patientPhone}
            contactPhoneAvailable={contactPhoneAvailable}
            patientBirthDate={patientBirthDate}
            patientOccupation={patientOccupation}
            patientCity={patientCity}
            patientCpf={patientCpf}
            prontuarios={prontuarios}
            editorContext={editorContext}
            readOnly={prontuarioReadOnly}
            isSecretariado={isSecretariado}
            canUseClinicalPrescription={canUseClinicalPrescription}
          />
        ) : null}

        {modularProntuarios.length > 0 ? (
          <ProntuarioPanel
            businessId={businessId}
            patientPhone={patientPhone}
            patientName={patientName}
            prontuarios={modularProntuarios}
            bookingId={bookingId}
            businessPatientId={businessPatientId}
            contactPhoneAvailable={contactPhoneAvailable}
            professionalId={professionalId}
            patientBirthDate={patientBirthDate}
            patientOccupation={patientOccupation}
            patientCity={patientCity}
            patientCpf={patientCpf}
            editorContext={editorContext}
            readOnly={prontuarioReadOnly}
          />
        ) : !hasClinicalSchema ? (
          <p className="text-sm italic text-on-surface-variant">
            Nenhum prontuário ativo. Configure prontuários no painel administrativo.
          </p>
        ) : null}
      </div>
    </div>
  )
}
