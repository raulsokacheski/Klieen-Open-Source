'use client'

import { useCallback, useEffect, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { getClinicalDocument } from '@/lib/actions/clinical-documents'
import {
  getClinicalFichaRecord,
  listAllowedClinicalSchemasForProfessional,
} from '@/lib/actions/clinical-ficha'
import { canUseClinicalPrescription } from '@/lib/actions/prontuario'
import type { BookingRequest } from '@/lib/actions/booking-request'
import type { PatientProntuario, ProntuarioSchema } from '@/lib/actions/prontuario'
import { specialtyFromSchemaKind } from '@/lib/clinical-documents/types/clinical-schema-config'
import {
  normalizeClinicalSchemaConfig,
  normalizePsicanaliseSchemaConfig,
} from '@/lib/clinical-documents/types/clinical-schema-config'
import { resolveClinicalDocumentAccessMode } from '@/lib/clinical-documents/clinical-document-access'
import {
  buildClinicalFichaEditorPayload,
} from '@/lib/clinical-documents/build-clinical-ficha-payload'
import { buildPsicanaliseFichaEditorPayload } from '@/lib/clinical-documents/build-psicanalise-ficha-payload'
import type { ClinicalEditorContext } from '@/lib/actions/clinical-editor-context'
import type { PatientPrefillInput } from '@/lib/clinical-documents/mappers/patient-prefill'
import type { ClinicalDocumentType, ClinicalSpecialtyContext } from '@/lib/clinical-documents/types/specialty-context'
import {
  getPatientClinicalTimeline,
  type ClinicalTimelineEntry,
  type ClinicalTimelineGroup,
} from '@/lib/actions/clinical-timeline'
import { ExternalClinicalArchivePanel } from '@/components/clinical-documents/ExternalClinicalArchivePanel'
import { PatientClinicalActionBar } from './PatientClinicalHubParts'
import { ConsultationsList } from './ConsultationsList'
import {
  PatientClinicalEditorHost,
  type PatientClinicalPanelMode,
} from './PatientClinicalEditorHost'

type TimelineItem =
  | {
      kind: 'ficha'
      id: string
      label: string
      updatedAt: string
      specialtyContext: ClinicalSpecialtyContext
      finalizedAt?: string | null
    }
  | {
      kind: 'document'
      id: string
      label: string
      updatedAt: string
      documentType: ClinicalDocumentType
      finalizedAt?: string | null
    }

type PatientConsultationsPanelProps = {
  businessId: string
  businessPatientId: string
  professionalId: string
  patient: PatientPrefillInput
  patientPhone: string
  patientName: string
  bookings: BookingRequest[]
  modularProntuarios: PatientProntuario[]
  contactPhoneAvailable?: boolean
  editorContext: ClinicalEditorContext
  isSecretariado?: boolean
  readOnly?: boolean
  /** true enquanto o usuário edita/cria ficha ou documento (esconde chrome da página). */
  onEditorActiveChange?: (active: boolean) => void
}

/**
 * Dono dos dados da aba "Consultas": busca a timeline de documentos
 * clínicos e os schemas permitidos, renderiza a barra de ações + o arquivo
 * externo, e despacha entre a lista (`ConsultationsList`) e os modos de
 * edição/visualização (`PatientClinicalEditorHost`).
 */
export function PatientConsultationsPanel({
  businessId,
  businessPatientId,
  professionalId,
  patient,
  patientPhone,
  patientName,
  bookings,
  modularProntuarios,
  contactPhoneAvailable,
  editorContext,
  isSecretariado = false,
  readOnly = false,
  onEditorActiveChange,
}: PatientConsultationsPanelProps) {
  const accessMode = resolveClinicalDocumentAccessMode(isSecretariado, readOnly)

  const [groups, setGroups] = useState<ClinicalTimelineGroup[]>([])
  const [allowedClinicalSchemas, setAllowedClinicalSchemas] = useState<ProntuarioSchema[]>([])
  const [canUseClinicalPrescriptionFlag, setCanUseClinicalPrescriptionFlag] = useState(false)
  const prescriptionAccess = { canUseClinicalPrescription: canUseClinicalPrescriptionFlag }
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [loadingItemId, setLoadingItemId] = useState<string | null>(null)
  const [mode, setMode] = useState<PatientClinicalPanelMode>({ type: 'list' })

  useEffect(() => {
    const active = mode.type !== 'list'
    onEditorActiveChange?.(active)
    return () => onEditorActiveChange?.(false)
  }, [mode.type, onEditorActiveChange])

  const loadTimeline = useCallback(async () => {
    setLoading(true)
    setError(null)

    const [timelineResult, schemas, prescriptionAllowed] = await Promise.all([
      getPatientClinicalTimeline(businessPatientId),
      listAllowedClinicalSchemasForProfessional(professionalId),
      canUseClinicalPrescription(professionalId),
    ])

    setAllowedClinicalSchemas(schemas)
    setCanUseClinicalPrescriptionFlag(prescriptionAllowed)

    if ('error' in timelineResult) {
      setError(timelineResult.error)
      setLoading(false)
      return
    }

    setGroups(timelineResult.groups)
    setLoading(false)
  }, [businessPatientId, professionalId])

  useEffect(() => {
    void loadTimeline()
  }, [loadTimeline])

  const handleBackToList = () => {
    setMode({ type: 'list' })
    void loadTimeline()
  }

  async function openTimelineEntry(entry: ClinicalTimelineEntry) {
    const item: TimelineItem =
      entry.kind === 'ficha'
        ? {
            kind: 'ficha',
            id: entry.id,
            label: entry.label,
            updatedAt: entry.updatedAt,
            specialtyContext: entry.specialtyContext!,
            finalizedAt: entry.finalizedAt,
          }
        : {
            kind: 'document',
            id: entry.id,
            label: entry.label,
            updatedAt: entry.updatedAt,
            documentType: entry.documentType!,
            finalizedAt: entry.finalizedAt,
          }

    await openTimelineItem(item)
  }

  async function openTimelineItem(item: TimelineItem) {
    setLoadingItemId(item.id)
    setError(null)

    try {
      if (item.kind === 'ficha') {
        const result = await getClinicalFichaRecord(item.id)
        if ('error' in result && result.error) {
          setError(result.error)
          return
        }
        if (!('record' in result) || !result.record) {
          setError('Ficha não encontrada.')
          return
        }

        const hasHtml = Boolean(result.record.renderedHtml?.trim())
        const schemaId =
          result.record.schemaId ??
          allowedClinicalSchemas.find(
            s => specialtyFromSchemaKind(s.schema_kind) === result.record.specialtyContext,
          )?.id
        const schemaConfig = schemaId
          ? allowedClinicalSchemas.find(s => s.id === schemaId)?.clinical_config
          : null
        const isPsicanalise = result.record.specialtyContext === 'psicanalise'
        const documentIssuerMode = isPsicanalise
          ? normalizePsicanaliseSchemaConfig(schemaConfig ?? undefined).documentIssuerMode ??
            'professional'
          : normalizeClinicalSchemaConfig(schemaConfig ?? undefined).documentIssuerMode ??
            'professional'

        const payload = isPsicanalise
          ? buildPsicanaliseFichaEditorPayload({
              editorContext,
              patient,
              documentIssuerMode,
              storedPayload: result.record.payload as Record<string, unknown>,
            })
          : buildClinicalFichaEditorPayload({
              editorContext,
              patient,
              documentIssuerMode,
              schemaClinicalConfig: schemaConfig,
              storedPayload: result.record.payload as Record<string, unknown>,
            })

        if (!schemaId) {
          if (!hasHtml) {
            setError('Ficha indisponível: modelo removido e sem visualização salva.')
            return
          }
          setMode({
            type: 'open-ficha',
            recordId: result.record.id,
            schemaId: '',
            specialty: result.record.specialtyContext,
            payload,
            renderedHtml: result.record.renderedHtml,
            finalizedAt: result.record.finalizedAt,
            parentId: result.record.parentId ?? null,
            schemaRemoved: true,
            documentIssuerMode,
            view: 'preview',
          })
          return
        }

        setMode({
          type: 'open-ficha',
          recordId: result.record.id,
          schemaId,
          specialty: result.record.specialtyContext,
          payload,
          renderedHtml: result.record.renderedHtml,
          finalizedAt: result.record.finalizedAt,
          parentId: result.record.parentId ?? null,
          documentIssuerMode,
          view: result.record.finalizedAt && hasHtml ? 'preview' : 'edit',
        })
        return
      }

      const result = await getClinicalDocument(item.id)
      if ('error' in result && result.error) {
        setError(result.error)
        return
      }
      if (!('document' in result) || !result.document) {
        setError('Documento não encontrado.')
        return
      }

      const doc = result.document
      const rxLocked = doc.documentType === 'prescription' && Boolean(doc.finalizedAt)
      const hasHtml = Boolean(doc.renderedHtml?.trim())
      const preferPreview =
        hasHtml && (doc.documentType !== 'prescription' || rxLocked)
      const docHeader = (doc.payload as { header?: { attendingProfessionalName?: string } }).header
      const documentIssuerMode = docHeader?.attendingProfessionalName?.trim()
        ? 'clinic'
        : 'professional'

      setMode({
        type: 'open-document',
        documentId: doc.id,
        documentType: doc.documentType,
        payload: doc.payload as Record<string, unknown>,
        renderedHtml: doc.renderedHtml,
        sourceFichaId: doc.sourceFichaId,
        finalizedAt: doc.finalizedAt,
        parentId: doc.parentId ?? null,
        documentIssuerMode,
        specialty:
          doc.documentType === 'declaration'
            ? (doc.payload as { specialtyContext?: ClinicalSpecialtyContext }).specialtyContext ??
              'optometria'
            : undefined,
        view: preferPreview ? 'preview' : 'edit',
      })
    } finally {
      setLoadingItemId(null)
    }
  }

  if (mode.type !== 'list') {
    return (
      <PatientClinicalEditorHost
        mode={mode}
        onSetMode={setMode}
        onBack={handleBackToList}
        businessId={businessId}
        businessPatientId={businessPatientId}
        professionalId={professionalId}
        patient={patient}
        editorContext={editorContext}
        accessMode={accessMode}
        prescriptionAccess={prescriptionAccess}
        allowedClinicalSchemas={allowedClinicalSchemas}
      />
    )
  }

  return (
    <section className="space-y-4">
      {accessMode !== 'readOnly' ? (
        <PatientClinicalActionBar
          accessMode={accessMode}
          prescriptionAccess={prescriptionAccess}
          schemas={allowedClinicalSchemas}
          onNewFicha={(input) =>
            setMode({
              type: 'new-ficha',
              schemaId: input.schemaId,
              specialty: input.specialty,
              schemaClinicalConfig: input.schemaClinicalConfig,
              documentIssuerMode: input.documentIssuerMode,
            })
          }
          onNewDocument={(documentType, specialty, options) =>
            setMode({
              type: 'new-document',
              documentType,
              specialty,
              declarationVariant: options?.declarationVariant,
            })
          }
        />
      ) : null}

      <div className="space-y-3 pt-1">
        <h2 className="text-sm font-bold tracking-tight text-on-surface">Histórico</h2>

        {loading ? (
          <div
            className="min-h-[20rem] space-y-3 py-2"
            aria-busy="true"
            aria-label="Carregando consultas"
          >
            <div className="flex items-center gap-2 text-sm text-on-surface-variant">
              <Loader2 className="h-4 w-4 animate-spin" />
              Carregando consultas…
            </div>
            <div className="h-16 animate-pulse rounded-xl bg-surface-container-high/50" />
            <div className="h-16 animate-pulse rounded-xl bg-surface-container-high/50" />
            <div className="h-16 animate-pulse rounded-xl bg-surface-container-high/50" />
            <div className="h-16 animate-pulse rounded-xl bg-surface-container-high/50" />
          </div>
        ) : null}
        {error ? <p className="text-sm text-error">{error}</p> : null}

        {!loading && !error ? (
          <ConsultationsList
            bookings={bookings}
            groups={groups}
            modularProntuarios={modularProntuarios}
            readOnly={readOnly}
            loadingItemId={loadingItemId}
            onOpenEntry={openTimelineEntry}
            patientPhone={patientPhone}
            patientName={patientName}
            businessId={businessId}
            businessPatientId={businessPatientId}
            contactPhoneAvailable={contactPhoneAvailable}
          />
        ) : null}
      </div>

      <ExternalClinicalArchivePanel
        businessId={businessId}
        businessPatientId={businessPatientId}
      />
    </section>
  )
}
