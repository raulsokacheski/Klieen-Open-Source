'use client'

import { useMemo, useState } from 'react'
import { Building2, GitBranch, Layers, ShieldCheck, Sparkles } from 'lucide-react'
import type { AdminTemplateScope, BookingTemplateRow } from '@/lib/actions/admin-booking-notifications'
import { BookingTemplatesListForm } from '@/app/(admin)/admin/booking-notification-templates/BookingTemplatesListForm'
import { TemplateVarTestPanel } from './TemplateVarTestPanel'

interface Props {
  klieenRows: BookingTemplateRow[]
  businessDefaultRows: BookingTemplateRow[]
}

const SCOPE_META: Record<
  AdminTemplateScope,
  { label: string; icon: typeof ShieldCheck; description: string }
> = {
  klieen_official: {
    label: 'Global KLIEEN',
    icon: ShieldCheck,
    description:
      'Usado no envio pela instância oficial KLIEEN — quando o negócio ainda não conectou o WhatsApp próprio.',
  },
  business_default: {
    label: 'Global do Cliente',
    icon: Building2,
    description:
      'Padrão aplicado quando o negócio conecta o WhatsApp próprio, antes de personalizar os textos.',
  },
}

export function AdminBookingTemplatesTabs({ klieenRows, businessDefaultRows }: Props) {
  const [scope, setScope] = useState<AdminTemplateScope>('klieen_official')

  const rows = scope === 'klieen_official' ? klieenRows : businessDefaultRows
  const meta = SCOPE_META[scope]
  const ScopeIcon = meta.icon

  const distinctEvents = useMemo(() => new Set(rows.map((r) => r.event)).size, [rows])

  return (
    <div className="relative space-y-8">
      <TemplateVarTestPanel />
      <div
        className="pointer-events-none absolute inset-x-0 -top-4 h-40 rounded-[2rem] bg-gradient-to-br from-[#25D366]/10 via-transparent to-primary/5"
        aria-hidden
      />

      <div
        role="tablist"
        aria-label="Conjunto de templates globais"
        className="relative flex flex-col gap-2 sm:flex-row"
      >
        {(Object.keys(SCOPE_META) as AdminTemplateScope[]).map((key) => {
          const active = scope === key
          const TabIcon = SCOPE_META[key].icon
          return (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setScope(key)}
              className={[
                'flex flex-1 cursor-pointer flex-col gap-1 rounded-2xl border px-4 py-3 text-left transition',
                active
                  ? 'border-primary/50 bg-primary/10 shadow-sm ring-1 ring-primary/20'
                  : 'border-outline-variant/30 bg-surface-container-lowest hover:border-primary/25 hover:bg-surface-container-low',
              ].join(' ')}
            >
              <span className="flex items-center gap-2 text-sm font-semibold text-on-surface">
                <TabIcon className={`h-4 w-4 shrink-0 ${active ? 'text-primary' : 'text-outline'}`} />
                {SCOPE_META[key].label}
              </span>
              <span className="text-[11px] leading-snug text-on-surface-variant">
                {SCOPE_META[key].description}
              </span>
            </button>
          )
        })}
      </div>

      <header className="relative space-y-3">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-primary/12 text-primary">
            <ScopeIcon className="h-5 w-5" aria-hidden />
          </span>
          <div>
            <h3 className="text-base font-bold tracking-tight text-on-surface">{meta.label}</h3>
            <p className="max-w-2xl text-sm leading-relaxed text-on-surface-variant">
              {meta.description} Use variáveis como{' '}
              <code className="rounded bg-surface-container-high px-1 text-xs">{'{{patient_name}}'}</code>.
            </p>
          </div>
        </div>

        <dl className="flex flex-wrap gap-3">
          <div className="flex items-center gap-2 rounded-xl border border-outline-variant/30 bg-surface-container-high/80 px-3 py-2 text-xs shadow-sm">
            <Layers className="h-4 w-4 shrink-0 text-primary" />
            <div>
              <dd className="font-semibold tabular-nums text-on-surface">{rows.length}</dd>
              <span className="block text-[10px] font-medium uppercase tracking-wide text-outline">mensagens</span>
            </div>
          </div>
          <div className="flex items-center gap-2 rounded-xl border border-outline-variant/30 bg-surface-container-high/80 px-3 py-2 text-xs shadow-sm">
            <GitBranch className="h-4 w-4 shrink-0 text-primary" />
            <div>
              <dd className="font-semibold tabular-nums text-on-surface">{distinctEvents}</dd>
              <span className="block text-[10px] font-medium uppercase tracking-wide text-outline">eventos</span>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 self-center rounded-full border border-outline-variant/40 bg-surface-container-high px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-outline">
            <Sparkles className="h-3 w-3 text-primary" />
            Evolution nativo
          </span>
        </dl>
      </header>

      <BookingTemplatesListForm key={scope} rows={rows} scope={scope} />
    </div>
  )
}
