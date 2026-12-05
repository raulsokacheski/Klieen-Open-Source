'use client'

import { useEffect, useRef, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { ClinicalFichaEditor } from '@/components/clinical-documents/ClinicalFichaEditor'
import { PsicanaliseFichaEditor } from '@/components/clinical-documents/psicanalise/PsicanaliseFichaEditor'
import type { ClinicalEditorContext } from '@/lib/actions/clinical-editor-context'
import type { ProntuarioSchema } from '@/lib/actions/prontuario'
import {
  isPsicanaliseSchemaKind,
  normalizeClinicalSchemaConfig,
  normalizePsicanaliseSchemaConfig,
  specialtyFromSchemaKind,
} from '@/lib/clinical-documents/types/clinical-schema-config'
import {
  type ClinicalRecordPayload,
} from '@/lib/clinical-documents/types/clinical-record'
import {
  buildClinicalFichaEditorPayload,
  CLINICAL_FICHA_SESSION_LAYOUT,
} from '@/lib/clinical-documents/build-clinical-ficha-payload'
import {
  buildPsicanaliseFichaEditorPayload,
} from '@/lib/clinical-documents/build-psicanalise-ficha-payload'
import type { PsicanaliseRecordPayload } from '@/lib/clinical-documents/types/psicanalise-record'
import type { ClinicalSpecialtyContext } from '@/lib/clinical-documents/types/specialty-context'
import {
  getCachedClinicalFichaForSession,
  getResolvedClinicalFichaSession,
} from '@/lib/clinical-documents/clinical-ficha-session-cache'

/** Dados já carregados pelo pai — evita round-trip duplicado ao abrir a ficha. */
export type ClinicalFichaSessionPrefetch = {
  recordId: string | null
  payload: Record<string, unknown> | null
  finalizedAt: string | null
  parentId?: string | null
} | null

type Props = {
  schema: ProntuarioSchema
  businessId: string
  bookingId: string
  businessPatientId: string | null
  professionalId: string
  editorContext: ClinicalEditorContext
  patient: {
    fullName: string
    birthDate?: string | null
    phone?: string | null
    occupation?: string | null
    cpf?: string | null
    city?: string | null
  }
  readOnly?: boolean
  hideDocumentActions?: boolean
  /** Autosave de rascunho (debounce); não finaliza. */
  enableAutosave?: boolean
  /** Permite Corrigir (adendo) com ficha finalizada / sessão encerrada. */
  allowAddendum?: boolean
  /** Id da ficha raiz para novos adendos (quando a versão exibida é um adendo). */
  addendumRootId?: string | null
  onAutosaveStatus?: (status: 'saving' | 'saved' | 'error') => void
  /** Quando definido, pula o fetch inicial (null = sem registro no atendimento). */
  prefetchedSession?: ClinicalFichaSessionPrefetch
  onPayloadChange?: (payload: ClinicalRecordPayload) => void
  onSaved?: (id: string) => void
  onPrescriptionCreated?: (documentId: string) => void
  onDeclarationCreated?: (documentId: string, specialty: ClinicalSpecialtyContext) => void
}

type LoadedSessionState =
  | {
      kind: 'ocular'
      recordId: string | null
      initialPayload: ClinicalRecordPayload
      finalizedAt: string | null
      parentId: string | null
    }
  | {
      kind: 'psicanalise'
      recordId: string | null
      initialPayload: PsicanaliseRecordPayload
      finalizedAt: string | null
      parentId: string | null
    }

function buildPsicanaliseSessionState(
  schema: ProntuarioSchema,
  editorContext: ClinicalEditorContext,
  patient: Props['patient'],
  record: {
    id: string
    payload: Record<string, unknown>
    finalizedAt: string | null
    parentId?: string | null
  } | null,
): LoadedSessionState {
  const issuerMode =
    normalizePsicanaliseSchemaConfig(schema.clinical_config ?? undefined).documentIssuerMode ??
    'professional'

  const initialPayload = buildPsicanaliseFichaEditorPayload({
    editorContext,
    patient,
    documentIssuerMode: issuerMode,
    schemaClinicalConfig: schema.clinical_config,
    storedPayload: record?.payload ?? null,
  })

  return {
    kind: 'psicanalise',
    recordId: record?.id ?? null,
    finalizedAt: record?.finalizedAt ?? null,
    parentId: record?.parentId ?? null,
    initialPayload,
  }
}

function buildSessionState(
  schema: ProntuarioSchema,
  editorContext: ClinicalEditorContext,
  patient: Props['patient'],
  record: {
    id: string
    payload: Record<string, unknown>
    finalizedAt: string | null
    parentId?: string | null
  } | null,
): LoadedSessionState {
  const issuerMode =
    normalizeClinicalSchemaConfig(schema.clinical_config ?? undefined).documentIssuerMode ??
    'professional'

  const initialPayload = buildClinicalFichaEditorPayload({
    editorContext,
    patient,
    documentIssuerMode: issuerMode,
    schemaClinicalConfig: schema.clinical_config,
    storedPayload: record?.payload ?? null,
  })

  return {
    kind: 'ocular',
    recordId: record?.id ?? null,
    finalizedAt: record?.finalizedAt ?? null,
    parentId: record?.parentId ?? null,
    initialPayload,
  }
}

function buildLoadedSessionState(
  schema: ProntuarioSchema,
  editorContext: ClinicalEditorContext,
  patient: Props['patient'],
  record: {
    id: string
    payload: Record<string, unknown>
    finalizedAt: string | null
    parentId?: string | null
  } | null,
): LoadedSessionState {
  if (isPsicanaliseSchemaKind(schema.schema_kind)) {
    return buildPsicanaliseSessionState(schema, editorContext, patient, record)
  }
  return buildSessionState(schema, editorContext, patient, record)
}

function buildFromPrefetch(
  schema: ProntuarioSchema,
  editorContext: ClinicalEditorContext,
  patient: Props['patient'],
  prefetched: ClinicalFichaSessionPrefetch,
): LoadedSessionState {
  const record = prefetched
    ? {
        id: prefetched.recordId ?? '',
        payload: prefetched.payload ?? {},
        finalizedAt: prefetched.finalizedAt,
        parentId: prefetched.parentId ?? null,
      }
    : null
  if (isPsicanaliseSchemaKind(schema.schema_kind)) {
    return buildPsicanaliseSessionState(schema, editorContext, patient, record)
  }
  return buildSessionState(schema, editorContext, patient, record)
}

export function ClinicalProntuarioFichaPanel({
  schema,
  businessId,
  bookingId,
  businessPatientId,
  professionalId,
  editorContext,
  patient,
  readOnly = false,
  hideDocumentActions = false,
  enableAutosave = false,
  allowAddendum = false,
  addendumRootId = null,
  onAutosaveStatus,
  prefetchedSession,
  onPayloadChange,
  onSaved,
  onPrescriptionCreated,
  onDeclarationCreated,
}: Props) {
  const specialty = specialtyFromSchemaKind(schema.schema_kind)
  const isPsicanalise = isPsicanaliseSchemaKind(schema.schema_kind)
  const documentIssuerMode = isPsicanalise
    ? normalizePsicanaliseSchemaConfig(schema.clinical_config ?? undefined).documentIssuerMode ??
      'professional'
    : normalizeClinicalSchemaConfig(schema.clinical_config ?? undefined).documentIssuerMode ??
      'professional'

  const loadKey = `${businessId}:${bookingId}:${schema.id}`
  const initialPrefetchKey =
    prefetchedSession !== undefined
      ? `${loadKey}:${prefetchedSession?.recordId ?? 'new'}`
      : null
  const loadedKeyRef = useRef<string | null>(
    prefetchedSession !== undefined ? loadKey : null,
  )
  const appliedPrefetchKeyRef = useRef<string | null>(initialPrefetchKey)

  const cachedResolved =
    prefetchedSession === undefined
      ? getResolvedClinicalFichaSession(businessId, bookingId, schema.id)
      : null

  const [loading, setLoading] = useState(() => {
    if (prefetchedSession !== undefined) return false
    return cachedResolved === null
  })
  const [loadError, setLoadError] = useState<string | null>(() => {
    if (cachedResolved && 'error' in cachedResolved) return cachedResolved.error
    return null
  })
  const [loaded, setLoaded] = useState<LoadedSessionState | null>(() => {
    if (prefetchedSession !== undefined) {
      return buildFromPrefetch(schema, editorContext, patient, prefetchedSession)
    }
    if (cachedResolved && !('error' in cachedResolved)) {
      loadedKeyRef.current = loadKey
      return buildLoadedSessionState(
        schema,
        editorContext,
        patient,
        cachedResolved.record
          ? {
              id: cachedResolved.record.id,
              payload: cachedResolved.record.payload,
              finalizedAt: cachedResolved.record.finalizedAt,
              parentId: cachedResolved.record.parentId ?? null,
            }
          : null,
      )
    }
    return null
  })

  const editorContextRef = useRef(editorContext)
  const patientRef = useRef(patient)
  const schemaRef = useRef(schema)
  editorContextRef.current = editorContext
  patientRef.current = patient
  schemaRef.current = schema

  useEffect(() => {
    if (prefetchedSession !== undefined) {
      const prefetchKey = `${loadKey}:${prefetchedSession?.recordId ?? 'new'}`
      if (
        appliedPrefetchKeyRef.current === prefetchKey &&
        loadedKeyRef.current === loadKey
      ) {
        return
      }
      const prevPrefetchKey = appliedPrefetchKeyRef.current
      const becamePersisted =
        loadedKeyRef.current === loadKey &&
        typeof prevPrefetchKey === 'string' &&
        prevPrefetchKey.endsWith(':new') &&
        Boolean(prefetchedSession?.recordId)
      appliedPrefetchKeyRef.current = prefetchKey
      if (becamePersisted) {
        return
      }
      setLoading(false)
      setLoadError(null)
      setLoaded(buildFromPrefetch(schemaRef.current, editorContextRef.current, patientRef.current, prefetchedSession))
      loadedKeyRef.current = loadKey
      return
    }

    const isFirstLoadForKey = loadedKeyRef.current !== loadKey
    if (!isFirstLoadForKey) return

    let cancelled = false
    const resolved = getResolvedClinicalFichaSession(businessId, bookingId, schema.id)
    if (resolved) {
      if ('error' in resolved) {
        setLoadError(resolved.error)
        setLoading(false)
        return
      }
      setLoaded(
        buildLoadedSessionState(
          schemaRef.current,
          editorContextRef.current,
          patientRef.current,
          resolved.record
            ? {
                id: resolved.record.id,
                payload: resolved.record.payload,
                finalizedAt: resolved.record.finalizedAt,
                parentId: resolved.record.parentId ?? null,
              }
            : null,
        ),
      )
      loadedKeyRef.current = loadKey
      setLoading(false)
      return
    }

    setLoading(true)
    setLoadError(null)

    void getCachedClinicalFichaForSession(businessId, bookingId, schema.id).then(result => {
      if (cancelled) return
      if ('error' in result) {
        setLoadError(result.error)
        setLoading(false)
        return
      }

      setLoaded(
        buildLoadedSessionState(
          schemaRef.current,
          editorContextRef.current,
          patientRef.current,
          result.record
            ? {
                id: result.record.id,
                payload: result.record.payload,
                finalizedAt: result.record.finalizedAt,
                parentId: result.record.parentId ?? null,
              }
            : null,
        ),
      )
      loadedKeyRef.current = loadKey
      setLoading(false)
    })

    return () => {
      cancelled = true
    }
  }, [businessId, bookingId, loadKey, prefetchedSession, schema.id])

  if (!specialty) {
    return (
      <p className="px-4 py-3 text-sm text-error">Configuração de ficha clínica inválida.</p>
    )
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 px-4 py-12 text-sm text-on-surface-variant">
        <Loader2 className="h-4 w-4 animate-spin" />
        Carregando ficha clínica…
      </div>
    )
  }

  if (loadError || !loaded) {
    return (
      <p className="px-4 py-3 text-sm text-error" role="alert">
        {loadError ?? 'Não foi possível carregar a ficha clínica.'}
      </p>
    )
  }

  return (
    <div className="py-1 sm:py-2">
      {loaded.kind === 'psicanalise' ? (
        <PsicanaliseFichaEditor
          key={loadKey}
          businessId={businessId}
          businessPatientId={businessPatientId}
          professionalId={professionalId}
          bookingId={bookingId}
          schemaId={schema.id}
          specialtyContext={specialty}
          editorContext={editorContext}
          patient={patient}
          initialRecordId={loaded.recordId}
          initialPayload={loaded.initialPayload}
          initialFinalizedAt={loaded.finalizedAt}
          schemaClinicalConfig={schema.clinical_config}
          documentIssuerMode={documentIssuerMode}
          {...CLINICAL_FICHA_SESSION_LAYOUT}
          hideDocumentActions={hideDocumentActions}
          enableAutosave={enableAutosave}
          onAutosaveStatus={onAutosaveStatus}
          onSaved={onSaved}
          readOnly={readOnly || Boolean(loaded.finalizedAt)}
          onDeclarationCreated={onDeclarationCreated}
        />
      ) : (
        <ClinicalFichaEditor
          key={loadKey}
          businessId={businessId}
          businessPatientId={businessPatientId}
          professionalId={professionalId}
          bookingId={bookingId}
          schemaId={schema.id}
          specialtyContext={specialty}
          editorContext={editorContext}
          patient={patient}
          initialRecordId={loaded.recordId}
          initialPayload={loaded.initialPayload}
          initialFinalizedAt={loaded.finalizedAt}
          initialParentId={loaded.parentId}
          schemaClinicalConfig={schema.clinical_config}
          documentIssuerMode={documentIssuerMode}
          {...CLINICAL_FICHA_SESSION_LAYOUT}
          hideDocumentActions={hideDocumentActions}
          enableAutosave={enableAutosave}
          onAutosaveStatus={onAutosaveStatus}
          onPayloadChange={onPayloadChange}
          onSaved={onSaved}
          readOnly={readOnly || Boolean(loaded.finalizedAt)}
          allowAddendum={allowAddendum}
          addendumRootId={addendumRootId ?? loaded.parentId ?? loaded.recordId}
          onPrescriptionCreated={onPrescriptionCreated}
          onDeclarationCreated={onDeclarationCreated}
        />
      )}
    </div>
  )
}
