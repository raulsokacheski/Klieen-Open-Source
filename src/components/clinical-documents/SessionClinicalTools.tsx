'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ClinicalEditorContext } from '@/lib/actions/clinical-editor-context'
import { listClinicalDocumentsForBooking } from '@/lib/actions/clinical-documents'
import type { PatientProntuario } from '@/lib/actions/prontuario'
import {
  resolveClinicalDocumentAccessMode,
} from '@/lib/clinical-documents/clinical-document-access'
import { describeMissingSessionClinicalContext } from '@/lib/clinical-documents/describe-missing-session-clinical-context'
import { isClinicalSchemaKind, specialtyFromSchemaKind } from '@/lib/clinical-documents/types/clinical-schema-config'
import type { ClinicalDocumentType, ClinicalSpecialtyContext } from '@/lib/clinical-documents/types/specialty-context'
import {
  SessionClinicalSchemaBlock,
  type SchemaActiveView,
} from '@/components/clinical-documents/SessionClinicalSchemaBlock'

type SessionClinicalToolsProps = {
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
  readOnly?: boolean
  isSecretariado?: boolean
  canUseClinicalPrescription?: boolean
}

type SessionSavedDocument = {
  id: string
  payload: Record<string, unknown>
  finalizedAt: string | null
  sourceFichaId?: string | null
}

type IndexedBookingDocuments = {
  linkedPrescriptionsByFichaId: Record<string, SessionSavedDocument>
  manualPrescription: SessionSavedDocument | null
  receipt: SessionSavedDocument | null
  declarations: Partial<Record<ClinicalSpecialtyContext, SessionSavedDocument>>
}

function indexBookingDocuments(
  documents: Array<{
    id: string
    documentType: ClinicalDocumentType
    parentId: string | null
    sourceFichaId?: string | null
    payload: unknown
    finalizedAt: string | null
  }>,
): IndexedBookingDocuments {
  const out: IndexedBookingDocuments = {
    linkedPrescriptionsByFichaId: {},
    manualPrescription: null,
    receipt: null,
    declarations: {},
  }

  for (const doc of documents) {
    if (doc.parentId) continue

    if (doc.documentType === 'declaration') {
      const specialty =
        (doc.payload as { specialtyContext?: ClinicalSpecialtyContext }).specialtyContext ??
        'optometria'
      if (!out.declarations[specialty]) {
        out.declarations[specialty] = {
          id: doc.id,
          payload: doc.payload as Record<string, unknown>,
          finalizedAt: doc.finalizedAt,
        }
      }
      continue
    }

    if (doc.documentType === 'prescription') {
      const saved: SessionSavedDocument = {
        id: doc.id,
        payload: doc.payload as Record<string, unknown>,
        finalizedAt: doc.finalizedAt,
        sourceFichaId: doc.sourceFichaId ?? null,
      }
      if (doc.sourceFichaId) {
        if (!out.linkedPrescriptionsByFichaId[doc.sourceFichaId]) {
          out.linkedPrescriptionsByFichaId[doc.sourceFichaId] = saved
        }
      } else if (!out.manualPrescription) {
        out.manualPrescription = saved
      }
      continue
    }

    if (doc.documentType === 'receipt' && !out.receipt) {
      out.receipt = {
        id: doc.id,
        payload: doc.payload as Record<string, unknown>,
        finalizedAt: doc.finalizedAt,
      }
    }
  }

  return out
}

export function SessionClinicalTools({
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
  readOnly = false,
  isSecretariado = false,
  canUseClinicalPrescription = false,
}: SessionClinicalToolsProps) {
  const clinicalProntuarios = useMemo(
    () => prontuarios.filter(p => isClinicalSchemaKind(p.schema.schema_kind)),
    [prontuarios],
  )

  const [bookingDocs, setBookingDocs] = useState<IndexedBookingDocuments>({
    linkedPrescriptionsByFichaId: {},
    manualPrescription: null,
    receipt: null,
    declarations: {},
  })
  const [docsLoaded, setDocsLoaded] = useState(false)
  const [activePanel, setActivePanel] = useState<{
    schemaId: string
    view: SchemaActiveView
  } | null>(null)

  const sessionEnded = readOnly
  const accessMode = resolveClinicalDocumentAccessMode(isSecretariado, false)
  const prescriptionAccess = { canUseClinicalPrescription }
  const canUseClinicalDocs = Boolean(
    professionalId && editorContext && clinicalProntuarios.length > 0,
  )

  const refreshBookingDocs = useCallback(async () => {
    const docsResult = await listClinicalDocumentsForBooking(bookingId)
    if (!('error' in docsResult)) {
      setBookingDocs(indexBookingDocuments(docsResult.documents))
    }
    setDocsLoaded(true)
  }, [bookingId])

  useEffect(() => {
    if (!canUseClinicalDocs) return
    setDocsLoaded(false)
    void refreshBookingDocs()
  }, [canUseClinicalDocs, refreshBookingDocs])

  if (clinicalProntuarios.length === 0) return null

  if (!canUseClinicalDocs) {
    return (
      <div className="mb-4 rounded-xl border border-outline-variant/40 bg-surface-container-lowest p-4">
        <p className="text-sm text-on-surface-variant">
          {describeMissingSessionClinicalContext({
            professionalId,
            editorContext,
          })}
        </p>
      </div>
    )
  }

  return (
    <div className="mb-4 space-y-4">
      <div>
        <p className="text-[10px] font-bold uppercase tracking-widest text-primary/60">
          Documentos clínicos
        </p>
        <p className="mt-0.5 text-sm text-on-surface-variant">
          Cada modelo de ficha tem seus próprios documentos e arquivos neste atendimento.
        </p>
      </div>

      {!docsLoaded ? (
        <div className="space-y-3" aria-busy="true">
          {clinicalProntuarios.map(p => (
            <div
              key={p.schema.id}
              className="h-28 animate-pulse rounded-xl border border-outline-variant/30 bg-surface-container-highest/40"
            />
          ))}
        </div>
      ) : (
        clinicalProntuarios.map(prontuario => {
          const specialty = specialtyFromSchemaKind(prontuario.schema.schema_kind)
          const declarationForSchema = specialty
            ? (bookingDocs.declarations[specialty] ?? null)
            : null

          return (
            <SessionClinicalSchemaBlock
              key={prontuario.schema.id}
              prontuario={prontuario}
              businessId={businessId}
              bookingId={bookingId}
              businessPatientId={businessPatientId}
              professionalId={professionalId!}
              patientName={patientName}
              patientPhone={patientPhone}
              contactPhoneAvailable={contactPhoneAvailable}
              patientBirthDate={patientBirthDate}
              patientOccupation={patientOccupation}
              patientCity={patientCity}
              patientCpf={patientCpf}
              editorContext={editorContext!}
              sessionEnded={sessionEnded}
              accessMode={accessMode}
              prescriptionAccess={prescriptionAccess}
              savedDeclaration={declarationForSchema}
              savedReceipt={bookingDocs.receipt}
              linkedPrescriptionsByFichaId={bookingDocs.linkedPrescriptionsByFichaId}
              savedManualPrescription={bookingDocs.manualPrescription}
              isActive={activePanel?.schemaId === prontuario.schema.id}
              activeView={
                activePanel?.schemaId === prontuario.schema.id ? activePanel.view : null
              }
              onOpenView={view =>
                setActivePanel({ schemaId: prontuario.schema.id, view })
              }
              onClose={() => setActivePanel(null)}
              onDocumentsChanged={() => void refreshBookingDocs()}
            />
          )
        })
      )}
    </div>
  )
}
