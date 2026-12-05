'use client'

import { useCallback, useMemo, useState } from 'react'
import { Check, CheckCircle2, Loader2, ClipboardList, Search } from 'lucide-react'
import { saveProfessionalProntuarioSchemaIds } from '@/lib/actions/professionals'
import type { ProntuarioSchema } from '@/lib/actions/prontuario'
import { isClinicalSchemaKind } from '@/lib/clinical-documents/types/clinical-schema-config'
import { ProfileAutoSaveStatus } from '@/app/(b-dashboard)/b/dashboard/profile/ProfileAutoSaveStatus'
import { useDebouncedAutoSave } from '@/app/(b-dashboard)/b/dashboard/profile/useDebouncedAutoSave'
import { useProfessionalManageFormErrorFeedback } from '@/app/(b-dashboard)/b/dashboard/professionals/professional-manage-form-error-feedback'

interface Props {
  professionalId: string
  professionalName: string
  schemas: ProntuarioSchema[]
  initialSelectedIds: string[]
  variant?: 'default' | 'manage'
}

export function ProntuarioSchemaSelect({
  professionalId,
  professionalName,
  schemas,
  initialSelectedIds,
  variant = 'default',
}: Props) {
  const isManageVariant = variant === 'manage'
  const [selected, setSelected] = useState<Set<string>>(() => new Set(initialSelectedIds))
  const [schemaSearch, setSchemaSearch] = useState('')

  const selectedIds = useMemo(() => Array.from(selected).sort(), [selected])

  const saveSelection = useCallback(
    async (ids: string[]) => saveProfessionalProntuarioSchemaIds(professionalId, ids),
    [professionalId],
  )

  const { status, errorMessage } = useDebouncedAutoSave({
    values: selectedIds,
    enabled: schemas.length > 0,
    debounceMs: 480,
    save: saveSelection,
  })

  const { generalError } = useProfessionalManageFormErrorFeedback({ formError: errorMessage })

  function toggle(id: string) {
    setSelected(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const allSelected = selected.size === 0

  const filteredSchemas = useMemo(() => {
    const q = schemaSearch.trim().toLowerCase()
    if (!q) return schemas
    return schemas.filter((schema) => schema.name.toLowerCase().includes(q))
  }, [schemas, schemaSearch])

  const selectionLabel =
    selected.size === 0
      ? 'Mostrando todos os prontuários'
      : `${selected.size} prontuário${selected.size !== 1 ? 's' : ''} selecionado${selected.size !== 1 ? 's' : ''}`

  return (
    <div className="divide-y divide-outline-variant/20">
      {!isManageVariant ? (
        <ProfileAutoSaveStatus status={status} errorMessage={errorMessage} toastScope="prontuario-schemas" />
      ) : null}
      <div className="flex items-start gap-3 px-3 py-4 sm:px-1 sm:pt-0">
        <span className="flex items-center justify-center w-8 h-8 rounded-xl bg-surface-container shrink-0 text-on-surface-variant mt-0.5">
          <ClipboardList className="w-4 h-4" />
        </span>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-on-surface leading-tight">
            Prontuários habilitados
          </p>
          <p className="text-xs text-on-surface-variant mt-0.5 leading-relaxed">
            Escolha quais fichas aparecem para o profissional{' '}
            <span className="font-semibold text-primary">{professionalName}</span>.
            Nenhuma seleção = todos os prontuários ativos aparecem.
          </p>
        </div>
      </div>

      <div className="px-3 py-4 sm:px-1">
        {schemas.length === 0 ? (
          <p className="text-sm text-on-surface-variant italic">
            Nenhum prontuário ativo cadastrado para este negócio.
          </p>
        ) : (
          <div className="space-y-3">
            {isManageVariant && schemas.length > 4 ? (
              <label className="relative block">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-outline" aria-hidden />
                <input
                  type="search"
                  value={schemaSearch}
                  onChange={(e) => setSchemaSearch(e.target.value)}
                  placeholder="Buscar ficha de prontuário…"
                  className="w-full rounded-xl border border-outline-variant/35 bg-surface-container-high py-2.5 pl-9 pr-3 text-sm text-on-surface placeholder:text-outline focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25"
                />
              </label>
            ) : null}

            <button
              type="button"
              onClick={() => setSelected(new Set())}
              className={`flex items-center gap-3 w-full px-3 py-2.5 rounded-xl border text-sm font-medium transition-colors cursor-pointer ${
                allSelected
                  ? 'border-primary bg-primary/8 text-primary'
                  : 'border-outline-variant/40 text-on-surface-variant hover:border-primary/30 hover:bg-surface-container'
              }`}
            >
              <span className={`w-4.5 h-4.5 flex items-center justify-center rounded border-[1.5px] shrink-0 transition-colors ${
                allSelected ? 'border-primary bg-primary' : 'border-outline-variant'
              }`}>
                {allSelected && <Check className="w-3 h-3 text-on-primary" />}
              </span>
              Todos (padrão)
            </button>

            {filteredSchemas.length === 0 ? (
              <p className="rounded-xl border border-dashed border-outline-variant/40 px-4 py-6 text-center text-sm text-on-surface-variant">
                Nenhuma ficha encontrada para &quot;{schemaSearch.trim()}&quot;.
              </p>
            ) : (
              <div className={isManageVariant ? 'grid grid-cols-1 gap-2 sm:grid-cols-2' : 'space-y-2'}>
                {filteredSchemas.map(schema => {
                  const isOn = selected.has(schema.id)
                  return (
                    <button
                      key={schema.id}
                      type="button"
                      onClick={() => toggle(schema.id)}
                      className={`flex items-center gap-3 w-full px-3 py-2.5 rounded-xl border text-sm font-medium transition-colors cursor-pointer ${
                        isOn
                          ? 'border-primary bg-primary/8 text-primary'
                          : 'border-outline-variant/40 text-on-surface-variant hover:border-primary/30 hover:bg-surface-container'
                      }`}
                    >
                      <span className={`w-4.5 h-4.5 flex items-center justify-center rounded border-[1.5px] shrink-0 transition-colors ${
                        isOn ? 'border-primary bg-primary' : 'border-outline-variant'
                      }`}>
                        {isOn && <Check className="w-3 h-3 text-on-primary" />}
                      </span>
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: schema.color }}
                      />
                      <span className="min-w-0 flex-1 text-left break-words">
                        {schema.name}
                        {isClinicalSchemaKind(schema.schema_kind) ? (
                          <span className="mt-0.5 block text-[10px] font-normal text-on-surface-variant">
                            Ficha de profissionais
                          </span>
                        ) : null}
                      </span>
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {schemas.length > 0 && (
        <div className="flex flex-col gap-3 px-3 py-4 sm:px-1 sm:pb-0">
          {generalError ? (
            <div
              data-prof-manage-error-banner
              className="min-w-0 rounded-xl border border-error/30 bg-error-container/20 px-3 py-2 text-xs text-error"
            >
              {generalError}
            </div>
          ) : (
            <span className="text-xs text-on-surface-variant">
              {selectionLabel}
              {isManageVariant ? ' · salvamento automático' : ''}
            </span>
          )}
          {isManageVariant && (status === 'saving' || status === 'saved') ? (
            <div
              className={[
                'flex items-center gap-2 rounded-xl px-3 py-2.5 text-xs font-semibold transition-colors',
                status === 'saving'
                  ? 'bg-surface-container-high/80 text-on-surface-variant'
                  : 'bg-primary/10 text-primary',
              ].join(' ')}
              aria-live="polite"
            >
              {status === 'saving' ? (
                <>
                  <Loader2 className="h-4 w-4 shrink-0 animate-spin text-primary" aria-hidden />
                  <span>Salvando…</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden />
                  <span>Salvo</span>
                </>
              )}
            </div>
          ) : null}
        </div>
      )}
    </div>
  )
}
