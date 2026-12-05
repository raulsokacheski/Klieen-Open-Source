'use client'

import { useState, useTransition } from 'react'
import Image from 'next/image'
import {
  UserCheck,
  Briefcase,
  Building2,
  Check,
  X,
  Loader2,
  Link2,
} from 'lucide-react'
import {
  respondToInvite,
  respondToBusinessConnection,
  type ProfessionalInviteData,
  type BusinessConnectionRequest,
} from '@/lib/actions/professionals'

export function ProfessionalInviteCard({
  invite,
  onDone,
  compact = false,
}: {
  invite: ProfessionalInviteData
  onDone: (id: string, accepted: boolean) => void
  compact?: boolean
}) {
  const [, startTransition] = useTransition()
  const [pending, setPending] = useState<'accept' | 'reject' | null>(null)
  const [error, setError] = useState<string | null>(null)

  function handleRespond(accept: boolean) {
    setPending(accept ? 'accept' : 'reject')
    setError(null)
    startTransition(async () => {
      const res = await respondToInvite(invite.id, accept)
      setPending(null)
      if ('error' in res) {
        setError(res.error)
      } else {
        onDone(invite.id, accept)
      }
    })
  }

  const initials = invite.professionalName
    .split(' ')
    .map(w => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()

  return (
    <div className={compact ? '' : 'p-4 border-b border-outline-variant/20 last:border-0 dark:border-outline-variant/20'}>
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-xl bg-primary/10 dark:bg-primary/15 flex items-center justify-center font-bold text-xs text-primary dark:text-primary shrink-0 overflow-hidden">
          {invite.professionalAvatarUrl ? (
            <Image
              src={invite.professionalAvatarUrl}
              alt={invite.professionalName}
              width={40}
              height={40}
              className="object-cover w-full h-full"
              unoptimized
            />
          ) : (
            initials
          )}
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1 mb-0.5">
            <UserCheck className="w-3 h-3 text-primary dark:text-primary shrink-0" />
            <span className="text-[10px] font-bold uppercase tracking-wider text-primary dark:text-primary">
              Convite profissional
            </span>
          </div>
          <p className="text-sm font-semibold text-on-surface dark:text-on-surface truncate">
            {invite.professionalName}
          </p>
          {invite.professionalSpecialty && (
            <p className="text-xs text-on-surface-variant dark:text-on-surface-variant flex items-center gap-1 mt-0.5">
              <Briefcase className="w-2.5 h-2.5 shrink-0" />
              {invite.professionalSpecialty}
            </p>
          )}
          <p className="text-xs text-on-surface-variant dark:text-on-surface-variant flex items-center gap-1 mt-0.5">
            <Building2 className="w-2.5 h-2.5 shrink-0" />
            {invite.businessName}
          </p>

          {error && (
            <p className="mt-1.5 text-xs text-error dark:text-error bg-error-container/20 dark:bg-error-container/20 px-2 py-1 rounded-lg">
              {error}
            </p>
          )}

          <div className="flex gap-2 mt-3">
            <button
              type="button"
              disabled={!!pending}
              onClick={() => handleRespond(true)}
              className="flex-1 flex items-center justify-center gap-1 py-1.5 rounded-lg text-xs font-semibold text-on-primary dark:text-on-primary disabled:opacity-50 cursor-pointer hover:opacity-90 transition-opacity"
              style={{ background: 'linear-gradient(135deg, #005061, #18697d)' }}
            >
              {pending === 'accept'
                ? <Loader2 className="w-3 h-3 animate-spin" />
                : <Check className="w-3 h-3" />}
              Aceitar
            </button>
            <button
              type="button"
              disabled={!!pending}
              onClick={() => handleRespond(false)}
              className="flex-1 flex items-center justify-center gap-1 py-1.5 rounded-lg text-xs font-semibold text-on-surface-variant dark:text-on-surface-variant border border-outline-variant/30 dark:border-outline-variant/30 hover:bg-surface-container dark:hover:bg-surface-container transition-colors cursor-pointer disabled:opacity-50"
            >
              {pending === 'reject'
                ? <Loader2 className="w-3 h-3 animate-spin" />
                : <X className="w-3 h-3" />}
              Recusar
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

export function BusinessConnectionCard({
  request,
  onDone,
  compact = false,
}: {
  request: BusinessConnectionRequest
  onDone: (id: string, accepted: boolean) => void
  compact?: boolean
}) {
  const [, startTransition] = useTransition()
  const [pending, setPending] = useState<'accept' | 'reject' | null>(null)
  const [error, setError] = useState<string | null>(null)

  function handleRespond(accept: boolean) {
    setPending(accept ? 'accept' : 'reject')
    setError(null)
    startTransition(async () => {
      const res = await respondToBusinessConnection(request.id, accept)
      setPending(null)
      if (res.error) {
        setError(res.error)
      } else {
        onDone(request.id, accept)
      }
    })
  }

  return (
    <div className={compact ? '' : 'p-4 border-b border-outline-variant/20 last:border-0 dark:border-outline-variant/20'}>
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-xl bg-secondary/10 dark:bg-secondary/15 flex items-center justify-center shrink-0">
          <Link2 className="w-5 h-5 text-secondary dark:text-secondary" />
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1 mb-0.5">
            <Building2 className="w-3 h-3 text-secondary dark:text-secondary shrink-0" />
            <span className="text-[10px] font-bold uppercase tracking-wider text-secondary dark:text-secondary">
              Pedido de conexão
            </span>
          </div>
          <p className="text-sm font-semibold text-on-surface dark:text-on-surface truncate">
            {request.businessName}
          </p>
          <p className="text-xs text-on-surface-variant dark:text-on-surface-variant mt-0.5 leading-relaxed">
            Quer conectar sua conta para que você acesse o painel deles.
          </p>

          {error && (
            <p className="mt-1.5 text-xs text-error dark:text-error bg-error-container/20 dark:bg-error-container/20 px-2 py-1 rounded-lg">
              {error}
            </p>
          )}

          <div className="flex gap-2 mt-3">
            <button
              type="button"
              disabled={!!pending}
              onClick={() => handleRespond(true)}
              className="flex-1 flex items-center justify-center gap-1 py-1.5 rounded-lg text-xs font-semibold text-on-primary dark:text-on-primary disabled:opacity-50 cursor-pointer hover:opacity-90 transition-opacity"
              style={{ background: 'linear-gradient(135deg, #005061, #18697d)' }}
            >
              {pending === 'accept'
                ? <Loader2 className="w-3 h-3 animate-spin" />
                : <Check className="w-3 h-3" />}
              Aceitar
            </button>
            <button
              type="button"
              disabled={!!pending}
              onClick={() => handleRespond(false)}
              className="flex-1 flex items-center justify-center gap-1 py-1.5 rounded-lg text-xs font-semibold text-on-surface-variant dark:text-on-surface-variant border border-outline-variant/30 dark:border-outline-variant/30 hover:bg-surface-container dark:hover:bg-surface-container transition-colors cursor-pointer disabled:opacity-50"
            >
              {pending === 'reject'
                ? <Loader2 className="w-3 h-3 animate-spin" />
                : <X className="w-3 h-3" />}
              Recusar
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
