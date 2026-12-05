'use client'

import { ClipboardList, Eye, EyeOff, PencilLine, Stethoscope, Trash2 } from 'lucide-react'
import type { ProntuarioSchema } from '@/lib/actions/prontuario'
import { MODULE_TYPES } from '../builder/constants'
import { clinicalSchemaSummary, isClinicalProntuarioSchema, schemaCompleteness } from './schema-completeness'
import { SchemaCompletenessDots } from './SchemaCompletenessDots'

export type SchemaItemHandlers = {
  pending: boolean
  readOnly?: boolean
  onEdit: (schema: ProntuarioSchema) => void
  onRequestDeactivate: (schema: ProntuarioSchema) => void
  onRequestDelete: (schema: ProntuarioSchema) => void
  onActivate: (schema: ProntuarioSchema) => void
}

function SchemaThumbnail({ schema }: { schema: ProntuarioSchema }) {
  const clinical = isClinicalProntuarioSchema(schema)
  const Icon = clinical ? Stethoscope : ClipboardList
  return (
    <span
      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-opacity ${
        schema.is_active ? '' : 'opacity-60'
      }`}
      style={{ backgroundColor: schema.color + '33' }}
      aria-hidden
    >
      <Icon className="h-5 w-5" style={{ color: schema.color }} />
    </span>
  )
}

function SchemaMeta({ schema }: { schema: ProntuarioSchema }) {
  return (
    <>
      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
        <h3 className="min-w-0 truncate text-sm font-bold text-on-surface">{schema.name}</h3>
        <span
          className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase ${
            schema.is_active
              ? 'bg-green-500/12 text-green-700 dark:text-green-300'
              : 'bg-surface-container-high text-on-surface-variant'
          }`}
        >
          {schema.is_active ? 'Ativa' : 'Inativa'}
        </span>
        {isClinicalProntuarioSchema(schema) ? (
          <span className="shrink-0 rounded-full bg-primary/10 px-1.5 py-0.5 text-[9px] font-bold uppercase text-primary">
            Profissionais
          </span>
        ) : null}
      </div>
      {schema.description ? (
        <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-on-surface-variant">
          {schema.description}
        </p>
      ) : (
        <p className="mt-1 text-[11px] italic text-on-surface-variant/50">Sem descrição</p>
      )}
      {isClinicalProntuarioSchema(schema) ? (
        <p className="mt-1.5 text-[11px] text-outline">{clinicalSchemaSummary(schema)}</p>
      ) : schema.modules.length > 0 ? (
        <p className="mt-1.5 line-clamp-1 text-[11px] text-outline">
          {schema.modules
            .map(m => MODULE_TYPES.find(mt => mt.value === m.module_type)?.label ?? m.module_type)
            .join(' · ')}
        </p>
      ) : (
        <p className="mt-1.5 text-[11px] italic text-outline">Nenhum módulo configurado</p>
      )}
    </>
  )
}

export function SchemaItemActions({
  schema,
  pending,
  readOnly,
  onEdit,
  onRequestDeactivate,
  onRequestDelete,
  onActivate,
}: SchemaItemHandlers & { schema: ProntuarioSchema }) {
  if (readOnly) return null
  const clinical = isClinicalProntuarioSchema(schema)
  const editLabel = clinical ? 'Configurar' : 'Editar'

  const btnBase =
    'inline-flex h-9 w-full min-w-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50'

  return (
    <div className="grid w-full grid-cols-3 gap-2">
      <button
        type="button"
        disabled={pending}
        onClick={() => onEdit(schema)}
        className={`${btnBase} bg-primary text-on-primary hover:opacity-90`}
      >
        <PencilLine className="h-3.5 w-3.5 shrink-0" aria-hidden />
        <span className="truncate">{editLabel}</span>
      </button>
      {schema.is_active ? (
        <button
          type="button"
          disabled={pending}
          onClick={() => onRequestDeactivate(schema)}
          className={`${btnBase} border border-outline-variant/40 bg-surface text-on-surface-variant hover:border-error/30 hover:bg-error/5 hover:text-error`}
        >
          <EyeOff className="h-3.5 w-3.5 shrink-0" aria-hidden />
          <span className="truncate">Desativar</span>
        </button>
      ) : (
        <button
          type="button"
          disabled={pending}
          onClick={() => onActivate(schema)}
          className={`${btnBase} border border-primary/30 bg-surface text-primary hover:bg-primary/8`}
        >
          <Eye className="h-3.5 w-3.5 shrink-0" aria-hidden />
          <span className="truncate">Ativar</span>
        </button>
      )}
      <button
        type="button"
        disabled={pending}
        onClick={() => onRequestDelete(schema)}
        className={`${btnBase} border border-error/25 bg-surface text-error hover:bg-error/8`}
      >
        <Trash2 className="h-3.5 w-3.5 shrink-0" aria-hidden />
        <span className="truncate">Excluir</span>
      </button>
    </div>
  )
}

export function SchemaCard({ schema, ...handlers }: SchemaItemHandlers & { schema: ProntuarioSchema }) {
  const profile = schemaCompleteness(schema)

  return (
    <li
      className={`group relative flex flex-col overflow-hidden rounded-2xl border bg-surface-container-lowest transition-shadow hover:shadow-lg dark:bg-surface-container-low/30 ${
        schema.is_active
          ? 'border-outline-variant/30 shadow-[0_2px_12px_rgba(0,80,97,0.07)]'
          : 'border-outline-variant/20 opacity-80 shadow-sm'
      }`}
    >
      <div
        className="h-1 w-full shrink-0"
        style={{ backgroundColor: schema.color }}
        aria-hidden
      />
      <div className="flex flex-1 flex-col p-5">
        <div className="flex min-w-0 items-start gap-3">
          <SchemaThumbnail schema={schema} />
          <div className="min-w-0 flex-1 pt-0.5">
            <SchemaMeta schema={schema} />
          </div>
        </div>
        <SchemaCompletenessDots items={profile} className="mt-3 border-t border-outline-variant/15 pt-3" />
        <div className="mt-auto pt-3">
          <SchemaItemActions schema={schema} {...handlers} />
        </div>
      </div>
    </li>
  )
}
