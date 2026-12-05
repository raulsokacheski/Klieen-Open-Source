'use client'

import { useState, type ReactNode } from 'react'
import {
  Building2,
  ChevronDown,
  ExternalLink,
  Mail,
  MapPin,
  Phone,
  Settings2,
} from 'lucide-react'
import { AdminBusinessQrDownload } from '@/app/(admin)/admin/businesses/AdminBusinessQrDownload'
import {
  businessAccountStatusLabel,
  parseBusinessAccountStatus,
  type BusinessAccountStatus,
} from '@/lib/business/account-status'

const STATUS_BAR: Record<BusinessAccountStatus, string> = {
  active: 'bg-tertiary',
  pending_verification: 'bg-warning',
  suspended: 'bg-error',
}

const STATUS_BADGE: Record<BusinessAccountStatus, string> = {
  active: 'bg-tertiary/15 text-tertiary',
  pending_verification: 'bg-warning-container/50 text-warning',
  suspended: 'bg-error/15 text-error',
}

export type AdminAccountBusinessBlockProps = {
  name: string
  businessSlug: string | null
  email: string | null
  phone: string | null
  city: string | null
  state: string | null
  createdLabel: string
  accountStatus: string | null | undefined
  ownerName: string
  planControl: ReactNode
  children: ReactNode
}

export function AdminAccountBusinessBlock({
  name,
  businessSlug,
  email,
  phone,
  city,
  state,
  createdLabel,
  accountStatus,
  ownerName,
  planControl,
  children,
}: AdminAccountBusinessBlockProps) {
  const status = parseBusinessAccountStatus(accountStatus)
  const statusLabel = businessAccountStatusLabel(status)
  const needsAttention = status !== 'active'
  const [expanded, setExpanded] = useState(needsAttention)

  return (
    <article className="relative overflow-hidden rounded-2xl border border-outline-variant/25 bg-surface-container-lowest shadow-sm dark:bg-surface-container-high/40">
      <div className={`absolute inset-y-0 left-0 w-1 ${STATUS_BAR[status]}`} aria-hidden />

      <div className="pl-4 pr-4 pt-4 sm:pl-5 sm:pr-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <Building2 className="h-4 w-4 shrink-0 text-primary" aria-hidden />
              <h3 className="text-base font-bold leading-tight text-on-surface">{name}</h3>
              <span
                className={`inline-flex items-center rounded-lg px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${STATUS_BADGE[status]}`}
              >
                {statusLabel}
              </span>
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-2">
              {planControl}
              <span className="text-xs text-on-surface-variant">
                Dono: <span className="font-medium text-on-surface">{ownerName}</span>
              </span>
            </div>

            {businessSlug ? (
              <a
                href={`/${businessSlug}`}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1.5 inline-flex max-w-full cursor-pointer items-center gap-1 text-xs text-primary hover:underline"
              >
                <span className="truncate">/{businessSlug}</span>
                <ExternalLink className="h-3 w-3 shrink-0" aria-hidden />
              </a>
            ) : null}
          </div>

          <div className="flex shrink-0 items-center gap-1.5 self-start">
            {businessSlug ? <AdminBusinessQrDownload slug={businessSlug} /> : null}
            {businessSlug ? (
              <a
                href={`/${businessSlug}`}
                target="_blank"
                rel="noopener noreferrer"
                title="Abrir página pública"
                className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-outline-variant/30 bg-surface-container-high text-on-surface-variant transition hover:border-primary/30 hover:text-primary"
              >
                <ExternalLink className="h-4 w-4" aria-hidden />
              </a>
            ) : null}
            {email ? (
              <a
                href={`mailto:${email}`}
                title="Enviar e-mail do negócio"
                className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-outline-variant/30 bg-surface-container-high text-on-surface-variant transition hover:border-primary/30 hover:text-primary"
              >
                <Mail className="h-4 w-4" aria-hidden />
              </a>
            ) : null}
          </div>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          {city ? (
            <span className="inline-flex items-center gap-1.5 rounded-xl bg-surface-container-high/80 px-2.5 py-1.5 text-xs text-on-surface-variant">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-outline" aria-hidden />
              {city}
              {state ? `, ${state}` : ''}
            </span>
          ) : null}
          {phone ? (
            <span className="inline-flex items-center gap-1.5 rounded-xl bg-surface-container-high/80 px-2.5 py-1.5 text-xs text-on-surface-variant">
              <Phone className="h-3.5 w-3.5 shrink-0 text-outline" aria-hidden />
              {phone}
            </span>
          ) : null}
          <span className="inline-flex items-center rounded-xl bg-outline/5 px-2.5 py-1.5 text-xs text-outline">
            Criado {createdLabel}
          </span>
        </div>

        <div className="mt-4 border-t border-outline-variant/15 pt-3">
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl px-2 py-2.5 text-left transition hover:bg-surface-container-high/60"
            aria-expanded={expanded}
          >
            <span className="inline-flex items-center gap-2 text-sm font-semibold text-on-surface">
              <Settings2 className="h-4 w-4 text-primary" aria-hidden />
              Gerenciar negócio
              {needsAttention && !expanded ? (
                <span className="rounded-full bg-warning/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-warning">
                  Ação pendente
                </span>
              ) : null}
            </span>
            <ChevronDown
              className={`h-4 w-4 shrink-0 text-outline transition-transform ${expanded ? 'rotate-180' : ''}`}
              aria-hidden
            />
          </button>

          {expanded ? <div className="mt-2 space-y-3 pb-4">{children}</div> : null}
        </div>
      </div>
    </article>
  )
}
