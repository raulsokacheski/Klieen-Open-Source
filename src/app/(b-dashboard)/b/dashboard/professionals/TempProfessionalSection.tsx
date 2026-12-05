'use client'

import { useState, useTransition } from 'react'
import { Clock, Loader2, AlertTriangle } from 'lucide-react'
import { cancelProfessionalInvite } from '@/lib/actions/professionals'
import { SECRETARIADO_SECTION_TITLE } from '@/lib/professional-type'

interface TempProfRow {
  id: string
  name: string
  is_active: boolean
  temp_access_expires_at: string | null
  linked_user_email: string | null
  pendingInvite: { id: string; invited_email: string } | null
}

interface TempProfessionalSectionProps {
  tempProfessionals: TempProfRow[]
}

function formatExpiryLabel(iso: string | null): string {
  if (!iso) return 'Sem validade'
  const d = new Date(iso)
  const now = new Date()
  if (d <= now) return 'Expirado'
  return `Válido até ${d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' })}`
}

function isExpired(iso: string | null): boolean {
  if (!iso) return false
  return new Date(iso) <= new Date()
}

export function TempProfessionalSection({ tempProfessionals }: TempProfessionalSectionProps) {
  const [cancellingId, setCancellingId] = useState<string | null>(null)
  const [, startTransition] = useTransition()

  if (tempProfessionals.length === 0) return null

  function handleCancelInvite(inviteId: string) {
    setCancellingId(inviteId)
    startTransition(async () => {
      await cancelProfessionalInvite(inviteId)
      setCancellingId(null)
    })
  }

  return (
    <div className="mb-6">
      <div className="flex items-center gap-2 mb-3">
        <Clock className="w-4 h-4 text-secondary dark:text-secondary" />
        <h3 className="text-sm font-bold text-on-surface dark:text-on-surface">
          {SECRETARIADO_SECTION_TITLE}
        </h3>
        <span className="text-xs font-semibold tabular-nums text-on-surface-variant dark:text-on-surface-variant bg-surface-container dark:bg-surface-container px-2 py-0.5 rounded-full">
          {tempProfessionals.length}
        </span>
      </div>

      <div className="space-y-2">
        {tempProfessionals.map((p) => {
          const expired = isExpired(p.temp_access_expires_at)
          return (
            <div
              key={p.id}
              className={[
                'flex flex-col sm:flex-row sm:items-center gap-2 p-3 rounded-xl border',
                expired
                  ? 'border-error/20 bg-error/5 dark:bg-error/5'
                  : 'border-outline-variant/30 bg-surface-container-low dark:bg-surface-container-low',
              ].join(' ')}
            >
              <div className="flex items-center gap-2 flex-1 min-w-0">
                <div className={[
                  'w-7 h-7 rounded-lg flex items-center justify-center shrink-0',
                  expired ? 'bg-error/15' : 'bg-secondary/15 dark:bg-secondary/15',
                ].join(' ')}>
                  <Clock className={['w-3.5 h-3.5', expired ? 'text-error' : 'text-secondary dark:text-secondary'].join(' ')} />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-on-surface dark:text-on-surface truncate">{p.name}</p>
                  <p className="text-xs text-on-surface-variant dark:text-on-surface-variant">
                    {p.linked_user_email
                      ? `Vinculado · ${p.linked_user_email}`
                      : p.pendingInvite
                        ? `Convite pendente · ${p.pendingInvite.invited_email}`
                        : 'Sem conta vinculada'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className={[
                  'inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full',
                  expired
                    ? 'bg-error/15 text-error dark:text-error'
                    : 'bg-secondary/15 text-secondary dark:text-secondary',
                ].join(' ')}>
                  {expired && <AlertTriangle className="w-3 h-3" />}
                  {formatExpiryLabel(p.temp_access_expires_at)}
                </span>
                {p.pendingInvite && (
                  <button
                    type="button"
                    disabled={cancellingId === p.pendingInvite.id}
                    onClick={() => handleCancelInvite(p.pendingInvite!.id)}
                    className="text-[11px] font-semibold text-error dark:text-error hover:opacity-80 cursor-pointer disabled:opacity-50"
                  >
                    {cancellingId === p.pendingInvite.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      'Cancelar convite'
                    )}
                  </button>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
