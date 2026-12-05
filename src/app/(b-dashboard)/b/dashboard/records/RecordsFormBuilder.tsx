'use client'

import { useEffect, useState, useTransition } from 'react'
import {
  DndContext,
  PointerSensor,
  TouchSensor,
  closestCorners,
  pointerWithin,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import { Layers, Loader2, Save, Settings2 } from 'lucide-react'
import { useRouter } from 'next/navigation'
import type { ProntuarioSchema } from '@/lib/actions/prontuario'
import { saveSchemaWithModules } from '@/lib/actions/prontuario'
import { toast } from '@/lib/toast'
import { BuilderPalette } from './builder/BuilderPalette'
import { BuilderInspector } from './builder/BuilderInspector'
import { BuilderCanvas, handleBuilderDragEnd } from './builder/BuilderCanvas'
import { SchemaHeaderFields } from './builder/SchemaHeaderFields'
import { useRecordsBuilderState } from './builder/useRecordsBuilderState'
import {
  RECORD_FIELD_IDS,
  useRecordFormErrorFeedback,
} from './record-form-error-feedback'

interface Props {
  schema: ProntuarioSchema
  onSaved?: () => void
}

export function RecordsFormBuilder({ schema, onSaved }: Props) {
  const router = useRouter()
  const state = useRecordsBuilderState(schema)
  const [saveError, setSaveError] = useState<string | null>(null)
  const { fieldErrors, generalError, clearFieldError, clearFormErrors } = useRecordFormErrorFeedback({
    formError: saveError,
  })
  const [pending, startSave] = useTransition()
  const [mobilePanel, setMobilePanel] = useState<'palette' | 'inspector' | null>(null)

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 8 } }),
  )

  useEffect(() => {
    const scroll = document.getElementById('dashboard-main-scroll')
    const spacer = document.getElementById('dashboard-bottom-nav-spacer')
    if (!scroll) return

    scroll.dataset.recordsBuilder = 'true'
    scroll.classList.add('overflow-hidden')
    spacer?.classList.add('hidden')

    return () => {
      delete scroll.dataset.recordsBuilder
      scroll.classList.remove('overflow-hidden')
      spacer?.classList.remove('hidden')
    }
  }, [])

  useEffect(() => {
    if (!mobilePanel) return

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobilePanel(null)
    }
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = ''
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [mobilePanel])

  function onDragEnd(event: DragEndEvent) {
    handleBuilderDragEnd(event, state)
  }

  function handleSave() {
    clearFormErrors()
    if (!state.name.trim()) {
      setSaveError('Nome da ficha é obrigatório.')
      return
    }
    setSaveError(null)
    startSave(async () => {
      const res = await saveSchemaWithModules(
        state.schemaId,
        {
          name: state.name.trim(),
          description: state.description.trim() || null,
          color: state.color,
        },
        state.payload,
      )
      if (res.error) {
        setSaveError(res.error)
        return
      }
      const savedName = state.name.trim()
      state.setDirty(false)
      toast.success('Ficha salva!', { description: savedName })
      router.refresh()
      onSaved?.()
    })
  }

  const headerFieldProps = {
    nameError: fieldErrors[RECORD_FIELD_IDS.name],
    descriptionError: fieldErrors[RECORD_FIELD_IDS.description],
    onClearNameError: () => {
      clearFieldError(RECORD_FIELD_IDS.name)
      setSaveError(null)
    },
    onClearDescriptionError: () => {
      clearFieldError(RECORD_FIELD_IDS.description)
      setSaveError(null)
    },
  }

  return (
    <div
      className={[
        'flex flex-col overflow-hidden touch-manipulation',
        'max-lg:fixed max-lg:inset-x-0 max-lg:top-14 max-lg:z-20 max-lg:w-full max-lg:bg-surface',
        'max-lg:bottom-[calc(4.25rem+env(safe-area-inset-bottom,0px))]',
        'lg:-mx-8 lg:-mt-8 lg:-mb-8 lg:w-[calc(100%+4rem)] lg:h-[calc(100dvh-3.5rem)] lg:min-h-[520px]',
      ].join(' ')}
    >
      <div className="shrink-0 border-b border-outline-variant/20 bg-surface px-3 py-2 sm:px-4 max-lg:max-h-[38dvh] max-lg:overflow-y-auto max-lg:overscroll-contain">
        {/* Desktop: uma linha */}
        <div className="hidden lg:flex lg:items-center lg:gap-2.5">
          <div className="flex shrink-0 items-center gap-1.5">
            <span className="text-xs font-semibold text-on-surface">Ficha</span>
            {state.dirty && (
              <span className="shrink-0 rounded-full bg-amber-500/15 px-1.5 py-px text-[9px] font-bold uppercase tracking-wide text-amber-800 dark:text-amber-200">
                Não salvo
              </span>
            )}
          </div>
          <SchemaHeaderFields state={state} compact {...headerFieldProps} />
          <button
            type="button"
            disabled={pending}
            onClick={handleSave}
            className="ml-1 flex h-8 shrink-0 cursor-pointer items-center justify-center gap-1 rounded-lg bg-primary px-3 text-xs font-semibold text-on-primary hover:opacity-90 disabled:opacity-50"
          >
            {pending ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> …
              </>
            ) : (
              <>
                <Save className="h-3.5 w-3.5" /> Salvar
              </>
            )}
          </button>
        </div>

        {/* Mobile / tablet */}
        <div className="flex flex-col gap-2 lg:hidden">
          <div className="flex items-center gap-1.5">
            <div className="flex min-w-0 flex-1 items-center gap-1.5">
              <span className="truncate text-xs font-semibold text-on-surface">Configurar ficha</span>
              {state.dirty && (
                <span className="shrink-0 rounded-full bg-amber-500/15 px-1.5 py-px text-[9px] font-bold uppercase tracking-wide text-amber-800 dark:text-amber-200">
                  Não salvo
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => setMobilePanel(p => (p === 'palette' ? null : 'palette'))}
              aria-pressed={mobilePanel === 'palette'}
              aria-label="Abrir paleta de módulos"
              className="flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-1 rounded-xl border border-outline-variant/40 px-2.5 text-[11px] font-semibold text-on-surface-variant lg:hidden"
            >
              <Layers className="h-4 w-4 shrink-0" />
              <span className="hidden sm:inline">Paleta</span>
            </button>
            <button
              type="button"
              onClick={() => setMobilePanel(p => (p === 'inspector' ? null : 'inspector'))}
              aria-pressed={mobilePanel === 'inspector'}
              aria-label="Abrir propriedades"
              className="flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-1 rounded-xl border border-outline-variant/40 px-2.5 text-[11px] font-semibold text-on-surface-variant lg:hidden"
            >
              <Settings2 className="h-4 w-4 shrink-0" />
              <span className="hidden sm:inline">Props</span>
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={handleSave}
              aria-label={pending ? 'Salvando ficha' : 'Salvar ficha'}
              className="flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center gap-1 rounded-xl bg-primary px-3 text-xs font-semibold text-on-primary hover:opacity-90 disabled:opacity-50"
            >
              {pending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
            </button>
          </div>
          <SchemaHeaderFields state={state} {...headerFieldProps} />
        </div>
      </div>

      {generalError && (
        <div
          data-ficha-form-error-banner
          className="shrink-0 border-b border-error/20 bg-error-container/10 px-4 py-2 text-xs text-error sm:px-6"
        >
          {generalError}
        </div>
      )}

      <DndContext
        sensors={sensors}
        collisionDetection={args => {
          const pointerHits = pointerWithin(args)
          if (pointerHits.length > 0) return pointerHits
          return closestCorners(args)
        }}
        onDragEnd={onDragEnd}
      >
        <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
          <div
            className={`${
              mobilePanel === 'palette' ? 'fixed inset-0 z-50 flex lg:static lg:z-auto' : 'hidden lg:flex'
            } lg:h-full lg:shrink-0`}
          >
            {mobilePanel === 'palette' && (
              <button
                type="button"
                className="absolute inset-0 bg-inverse-surface/40 lg:hidden"
                aria-label="Fechar paleta"
                onClick={() => setMobilePanel(null)}
              />
            )}
            <div className="relative z-10 flex h-full w-full max-w-full flex-col bg-surface shadow-xl lg:w-auto lg:max-w-none lg:shadow-none">
              <BuilderPalette state={state} />
              {mobilePanel === 'palette' && (
                <button
                  type="button"
                  onClick={() => setMobilePanel(null)}
                  className="border-t border-outline-variant/20 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] text-center text-sm font-semibold text-primary lg:hidden cursor-pointer min-h-11"
                >
                  Fechar paleta
                </button>
              )}
            </div>
          </div>

          <BuilderCanvas state={state} />

          <div
            className={`${
              mobilePanel === 'inspector'
                ? 'fixed inset-0 z-50 flex lg:static lg:z-auto'
                : 'hidden lg:flex'
            } lg:h-full lg:shrink-0`}
          >
            {mobilePanel === 'inspector' && (
              <button
                type="button"
                className="absolute inset-0 bg-inverse-surface/40 lg:hidden"
                aria-label="Fechar propriedades"
                onClick={() => setMobilePanel(null)}
              />
            )}
            <div className="relative z-10 ml-auto flex h-full w-full max-w-full flex-col bg-surface shadow-xl lg:ml-0 lg:w-auto lg:max-w-none lg:shadow-none">
              <BuilderInspector state={state} />
              {mobilePanel === 'inspector' && (
                <button
                  type="button"
                  onClick={() => setMobilePanel(null)}
                  className="border-t border-outline-variant/20 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] text-center text-sm font-semibold text-primary lg:hidden cursor-pointer min-h-11"
                >
                  Fechar propriedades
                </button>
              )}
            </div>
          </div>
        </div>
      </DndContext>
    </div>
  )
}
