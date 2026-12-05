'use client'

import { useEffect, useState, useTransition } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { AlertTriangle, Loader2, Trash2, X } from 'lucide-react'
import {
  deleteSchema,
  getClinicalSchemaDeleteStats,
  toggleSchema,
  type ProntuarioSchema,
} from '@/lib/actions/prontuario'
import { DashboardPageContainer } from '@/components/dashboard/DashboardPageContainer'
import { BModuleQuickLinks } from '@/components/dashboard/BModuleQuickLinks'
import { toast } from '@/lib/toast'
import { RecordsDashboardPanel } from './RecordsDashboardPanel'
import { RecordsFormBuilder } from './RecordsFormBuilder'
import { ClinicalSchemaConfigPanel } from './ClinicalSchemaConfigPanel'
import { PsicanaliseSchemaConfigPanel } from './PsicanaliseSchemaConfigPanel'
import { NewSchemaDialog, type CreatedSchemaDraft, type NewSchemaTemplate } from './NewSchemaDialog'
import { ProfessionalFichaPickerDialog } from './ProfessionalFichaPickerDialog'
import { getProfessionalFichaCatalogEntry } from './professional-ficha-catalog'
import { PlanReadOnlyBanner } from '@/components/plans/PlanReadOnlyBanner'
import type { PaperSize } from '@/lib/clinical-documents/types/prescription'
import { isClinicalSchemaKind, isPsicanaliseSchemaKind } from '@/lib/clinical-documents/types/clinical-schema-config'

const RECORDS_BASE = '/b/dashboard/records'

interface Props {
  schemas: ProntuarioSchema[]
  defaultPaperSize?: PaperSize
  readOnly?: boolean
}

export function RecordsManager({
  schemas: initialSchemas,
  defaultPaperSize = 'a4',
  readOnly = false,
}: Props) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [schemas, setSchemas] = useState(initialSchemas)
  const [pending, startTransition] = useTransition()
  const [dashDeactivate, setDashDeactivate] = useState<ProntuarioSchema | null>(null)
  const [dashDelete, setDashDelete] = useState<ProntuarioSchema | null>(null)
  const [deleteStats, setDeleteStats] = useState<{
    fichaRecordCount: number
    distinctBookingCount: number
    modularProntuarioCount: number
  } | null>(null)
  const [showNewDialog, setShowNewDialog] = useState<NewSchemaTemplate | null>(null)

  useEffect(() => {
    setSchemas(prev => {
      const serverIds = new Set(initialSchemas.map(s => s.id))
      const pendingLocal = prev.filter(s => !serverIds.has(s.id))
      return pendingLocal.length > 0 ? [...initialSchemas, ...pendingLocal] : initialSchemas
    })
  }, [initialSchemas])

  const nova = searchParams.get('nova')
  const professionalTipo = searchParams.get('tipo')
  const catalogEntry = getProfessionalFichaCatalogEntry(professionalTipo)

  useEffect(() => {
    if (!dashDelete) {
      setDeleteStats(null)
      return
    }
    let cancelled = false
    void getClinicalSchemaDeleteStats(dashDelete.id).then(result => {
      if (cancelled) return
      if ('error' in result) {
        setDeleteStats(null)
        return
      }
      setDeleteStats(result)
    })
    return () => {
      cancelled = true
    }
  }, [dashDelete])

  const showProfessionalPicker = nova === 'profissional' && !catalogEntry

  const newSchemaTemplate: NewSchemaTemplate | null =
    nova === 'custom'
      ? 'modular'
      : nova === 'profissional' && catalogEntry
        ? catalogEntry.template
        : null
  const fichaId = searchParams.get('ficha')
  const editingSchema = fichaId ? schemas.find(s => s.id === fichaId) ?? null : null
  const isBuilderOpen = !!editingSchema

  useEffect(() => {
    setShowNewDialog(newSchemaTemplate)
  }, [newSchemaTemplate])

  useEffect(() => {
    if (readOnly && (newSchemaTemplate || showProfessionalPicker)) {
      router.replace(RECORDS_BASE, { scroll: false })
    }
  }, [readOnly, newSchemaTemplate, showProfessionalPicker, router])

  useEffect(() => {
    if (readOnly && fichaId) {
      router.replace(RECORDS_BASE, { scroll: false })
    }
  }, [readOnly, fichaId, router])

  useEffect(() => {
    // Só volta à lista se a ficha da URL realmente não existe (ex.: excluída),
    // não no instante entre criar e hidratar a lista.
    if (!fichaId || editingSchema || schemas.length === 0) return
    if (schemas.some(s => s.id === fichaId)) return
    const timer = window.setTimeout(() => {
      router.replace(RECORDS_BASE, { scroll: false })
    }, 1200)
    return () => window.clearTimeout(timer)
  }, [fichaId, editingSchema, schemas, router])

  const openAddCustom = () => {
    if (readOnly) return
    router.replace(`${RECORDS_BASE}?nova=custom`, { scroll: false })
  }

  const openAddProfessional = () => {
    if (readOnly) return
    router.replace(`${RECORDS_BASE}?nova=profissional`, { scroll: false })
  }

  const handleToggleActive = (schema: ProntuarioSchema, nextActive: boolean) => {
    startTransition(async () => {
      const res = await toggleSchema(schema.id, nextActive)
      if (res.error) {
        toast.error(res.error)
        return
      }
      router.refresh()
      setSchemas(prev =>
        prev.map(s => (s.id === schema.id ? { ...s, is_active: nextActive } : s)),
      )
      toast.success(nextActive ? 'Ficha ativada' : 'Ficha desativada', { description: schema.name })
    })
  }

  const openEdit = (schema: ProntuarioSchema) => {
    if (readOnly) return
    // Ficha de profissionais: ao configurar/abrir, ativa automaticamente se estiver inativa
    if (isClinicalSchemaKind(schema.schema_kind) && !schema.is_active) {
      handleToggleActive(schema, true)
    }
    router.replace(`${RECORDS_BASE}?ficha=${schema.id}`, { scroll: false })
  }

  const cancelBuilder = () => {
    router.replace(RECORDS_BASE, { scroll: false })
  }

  const handleCreated = (draft: CreatedSchemaDraft) => {
    const schemaKind =
      draft.template === 'modular'
        ? 'modular'
        : draft.template

    const optimistic: ProntuarioSchema = {
      id: draft.id,
      business_id: '',
      name: draft.name,
      description: draft.description,
      color: draft.color,
      is_active: true,
      sort_order: 0,
      schema_kind: schemaKind,
      clinical_config: null,
      created_at: new Date().toISOString(),
      modules: [],
    }

    setSchemas(prev => (prev.some(s => s.id === draft.id) ? prev : [...prev, optimistic]))
    setShowNewDialog(null)
    router.replace(`${RECORDS_BASE}?ficha=${draft.id}`, { scroll: false })
    router.refresh()
  }

  const handleDelete = (id: string) => {
    const schema = schemas.find(s => s.id === id)
    startTransition(async () => {
      const res = await deleteSchema(id)
      if (res.error) {
        toast.error(res.error)
        return
      }
      router.refresh()
      setSchemas(prev => prev.filter(s => s.id !== id))
      if (res.mode === 'archived') {
        toast.success('Ficha excluída do catálogo', {
          description: schema
            ? `${schema.name} — histórico dos pacientes preservado`
            : 'Histórico dos pacientes preservado',
        })
      } else {
        toast.success('Ficha excluída', { description: schema?.name })
      }
      if (fichaId === id) cancelBuilder()
    })
  }

  return (
    <>
      {isBuilderOpen && editingSchema ? (
        <div className="max-lg:-mx-4 max-lg:-mt-4 max-lg:min-h-[calc(100dvh-3.5rem-4.25rem-env(safe-area-inset-bottom,0px))] sm:max-lg:-mx-6 lg:contents">
          {isClinicalSchemaKind(editingSchema.schema_kind) ? (
            isPsicanaliseSchemaKind(editingSchema.schema_kind) ? (
              <PsicanaliseSchemaConfigPanel
                schema={editingSchema}
                onSaved={() => {
                  router.refresh()
                  cancelBuilder()
                }}
                onCancel={cancelBuilder}
              />
            ) : (
              <ClinicalSchemaConfigPanel
                schema={editingSchema}
                defaultPaperSize={defaultPaperSize}
                onSaved={() => {
                  router.refresh()
                  cancelBuilder()
                }}
                onCancel={cancelBuilder}
              />
            )
          ) : (
            <RecordsFormBuilder schema={editingSchema} onSaved={cancelBuilder} />
          )}
        </div>
      ) : (
        <DashboardPageContainer className="min-w-0 gap-5">
          {readOnly ? <PlanReadOnlyBanner motivo="prontuario" /> : null}
          <RecordsDashboardPanel
            schemas={schemas}
            pending={pending}
            readOnly={readOnly}
            onAddCustom={openAddCustom}
            onAddProfessional={openAddProfessional}
            onEdit={openEdit}
            onRequestDeactivate={s => setDashDeactivate(s)}
            onRequestDelete={s => setDashDelete(s)}
            onActivate={s => handleToggleActive(s, true)}
            pageTitle="Fichas clínicas"
            pageDescription="Fichas customizadas (módulos livres) e fichas de profissionais (Optometrista, Psicanálise). Ative e associe na gestão de cada profissional."
          />
          <BModuleQuickLinks context="records" />
        </DashboardPageContainer>
      )}

      {showProfessionalPicker ? (
        <ProfessionalFichaPickerDialog
          onClose={() => {
            router.replace(RECORDS_BASE, { scroll: false })
          }}
        />
      ) : null}

      {showNewDialog ? (
        <NewSchemaDialog
          template={showNewDialog}
          onClose={() => {
            setShowNewDialog(null)
            router.replace(RECORDS_BASE, { scroll: false })
          }}
          onBack={
            nova === 'profissional' && catalogEntry
              ? () => router.replace(`${RECORDS_BASE}?nova=profissional`, { scroll: false })
              : undefined
          }
          onCreated={handleCreated}
        />
      ) : null}

      {dashDeactivate && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="deactivate-schema-title"
          className="fixed inset-0 z-[100] flex items-center justify-center bg-inverse-surface/50 p-4 backdrop-blur-sm"
          onClick={e => {
            if (e.target === e.currentTarget) setDashDeactivate(null)
          }}
        >
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-outline-variant/40 bg-surface-container-lowest shadow-xl">
            <div className="flex items-start gap-3 border-b border-outline-variant/20 p-5">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-secondary-container text-on-secondary-container">
                <AlertTriangle className="h-5 w-5" aria-hidden />
              </span>
              <div className="min-w-0 flex-1 pt-0.5">
                <h2 id="deactivate-schema-title" className="text-base font-bold text-on-surface">
                  Desativar ficha?
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-on-surface-variant">
                  A ficha <strong className="text-on-surface">{dashDeactivate.name}</strong> deixa de
                  aparecer para novos atendimentos. Os dados já preenchidos permanecem salvos.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDashDeactivate(null)}
                disabled={pending}
                className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl text-on-surface-variant hover:bg-surface-container disabled:opacity-50"
                aria-label="Fechar"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex flex-col-reverse gap-3 p-5 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setDashDeactivate(null)}
                disabled={pending}
                className="w-full cursor-pointer rounded-xl border border-outline-variant px-4 py-2.5 text-sm font-semibold text-on-surface hover:bg-surface-container disabled:opacity-50 sm:w-auto"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  handleToggleActive(dashDeactivate, false)
                  setDashDeactivate(null)
                }}
                disabled={pending}
                className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-on-primary hover:opacity-90 disabled:opacity-50 sm:w-auto"
              >
                {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                {pending ? 'Aplicando…' : 'Sim, desativar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {dashDelete && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-schema-title"
          className="fixed inset-0 z-[100] flex items-center justify-center bg-inverse-surface/50 p-4 backdrop-blur-sm"
          onClick={e => {
            if (e.target === e.currentTarget) setDashDelete(null)
          }}
        >
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-outline-variant/40 bg-surface-container-lowest shadow-xl">
            <div className="flex items-start gap-3 border-b border-outline-variant/20 p-5">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-error-container text-on-error-container">
                <Trash2 className="h-5 w-5" aria-hidden />
              </span>
              <div className="min-w-0 flex-1 pt-0.5">
                <h2 id="delete-schema-title" className="text-base font-bold text-on-surface">
                  Excluir ficha?
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-on-surface-variant">
                  <strong className="text-on-surface">{dashDelete.name}</strong> sai do catálogo e
                  deixa de aparecer em novos atendimentos. Os dados já preenchidos nos pacientes e
                  atendimentos{' '}
                  <strong className="text-on-surface">permanecem no histórico</strong>.
                  {deleteStats &&
                  (deleteStats.fichaRecordCount > 0 || deleteStats.modularProntuarioCount > 0) ? (
                    <>
                      {' '}
                      {deleteStats.fichaRecordCount > 0 ? (
                        <>
                          Há{' '}
                          <strong className="text-on-surface">
                            {deleteStats.fichaRecordCount}
                          </strong>{' '}
                          ficha(s) clínica(s) salva(s)
                          {deleteStats.distinctBookingCount > 0 ? (
                            <>
                              {' '}
                              em{' '}
                              <strong className="text-on-surface">
                                {deleteStats.distinctBookingCount}
                              </strong>{' '}
                              atendimento(s)
                            </>
                          ) : null}
                          .
                        </>
                      ) : null}
                      {deleteStats.modularProntuarioCount > 0 ? (
                        <>
                          {deleteStats.fichaRecordCount > 0 ? ' ' : null}
                          Há{' '}
                          <strong className="text-on-surface">
                            {deleteStats.modularProntuarioCount}
                          </strong>{' '}
                          prontuário(s) customizado(s) vinculado(s).
                        </>
                      ) : null}
                    </>
                  ) : deleteStats ? (
                    <> Esta ficha ainda não tem histórico vinculado e será removida de forma permanente.</>
                  ) : null}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDashDelete(null)}
                disabled={pending}
                className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl text-on-surface-variant hover:bg-surface-container disabled:opacity-50"
                aria-label="Fechar"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex flex-col-reverse gap-3 p-5 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setDashDelete(null)}
                disabled={pending}
                className="w-full cursor-pointer rounded-xl border border-outline-variant px-4 py-2.5 text-sm font-semibold text-on-surface hover:bg-surface-container disabled:opacity-50 sm:w-auto"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  handleDelete(dashDelete.id)
                  setDashDelete(null)
                }}
                disabled={pending || deleteStats === null}
                className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-error px-4 py-2.5 text-sm font-semibold text-on-error hover:opacity-90 disabled:opacity-50 sm:w-auto"
              >
                {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                {pending
                  ? 'Excluindo…'
                  : deleteStats &&
                      (deleteStats.fichaRecordCount > 0 || deleteStats.modularProntuarioCount > 0)
                    ? 'Excluir do catálogo'
                    : 'Excluir permanentemente'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
