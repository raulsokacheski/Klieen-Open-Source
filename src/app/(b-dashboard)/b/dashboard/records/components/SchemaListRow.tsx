'use client'

import { ClipboardList, Stethoscope } from 'lucide-react'
import type { ProntuarioSchema } from '@/lib/actions/prontuario'
import { MODULE_TYPES } from '../builder/constants'
import { clinicalSchemaSummary, isClinicalProntuarioSchema, schemaCompleteness } from './schema-completeness'
import { SchemaCompletenessDots } from './SchemaCompletenessDots'
import { SchemaItemActions, type SchemaItemHandlers } from './SchemaCard'

export function SchemaListRow({ schema, ...handlers }: SchemaItemHandlers & { schema: ProntuarioSchema }) {
  const profile = schemaCompleteness(schema)
  const clinical = isClinicalProntuarioSchema(schema)
  const Icon = clinical ? Stethoscope : ClipboardList

  return (
    <li
      className={`rounded-xl border bg-surface-container-lowest transition-colors hover:border-primary/25 hover:bg-primary/[0.02] dark:bg-surface-container-low/30 ${
        schema.is_active ? 'border-outline-variant/35' : 'border-outline-variant/20 opacity-80'
      }`}
    >
      <div className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:gap-4 sm:p-4">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <span
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
            style={{ backgroundColor: schema.color + '33' }}
          >
            <Icon className="h-5 w-5" style={{ color: schema.color }} />
          </span>
          <div className="min-w-0 flex-1">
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
              {clinical ? (
                <span className="shrink-0 rounded-full bg-primary/10 px-1.5 py-0.5 text-[9px] font-bold uppercase text-primary">
                  Profissionais
                </span>
              ) : null}
            </div>
            {schema.description && (
              <p className="mt-1 line-clamp-1 text-[11px] text-on-surface-variant">{schema.description}</p>
            )}
            {clinical ? (
              <p className="mt-1 line-clamp-1 text-[11px] text-outline">{clinicalSchemaSummary(schema)}</p>
            ) : schema.modules.length > 0 ? (
              <p className="mt-1 line-clamp-1 text-[11px] text-outline">
                {schema.modules
                  .map(m => MODULE_TYPES.find(mt => mt.value === m.module_type)?.label)
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            ) : null}
            <SchemaCompletenessDots items={profile} className="mt-2" />
          </div>
        </div>
        <div className="border-t border-outline-variant/20 pt-3 sm:w-[min(100%,17.5rem)] sm:shrink-0 sm:border-t-0 sm:pt-0">
          <SchemaItemActions schema={schema} {...handlers} />
        </div>
      </div>
    </li>
  )
}
