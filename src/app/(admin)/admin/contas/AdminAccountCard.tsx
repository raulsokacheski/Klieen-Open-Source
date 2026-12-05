import type { ReactNode } from 'react'
import { Building2, CheckCircle, Clock, Mail, UserRound, XCircle } from 'lucide-react'
import { AdminNewBadge } from '@/app/(admin)/components/AdminFilterChips'

type Props = {
  fullName: string
  email: string
  emailConfirmed: boolean
  createdLabel: string
  lastSignInLabel: string | null
  isNew: boolean
  isBusinessAccount: boolean
  passwordControl: ReactNode
  children: ReactNode
}

function emailVerifiedRow(confirmed: boolean) {
  return confirmed ? (
    <span className="flex items-center gap-1 text-xs text-primary">
      <CheckCircle className="h-3.5 w-3.5 shrink-0" />
      E-mail verificado
    </span>
  ) : (
    <span className="flex items-center gap-1 text-xs text-error">
      <XCircle className="h-3.5 w-3.5 shrink-0" />
      E-mail não verificado
    </span>
  )
}

export function AdminAccountCard({
  fullName,
  email,
  emailConfirmed,
  createdLabel,
  lastSignInLabel,
  isNew,
  isBusinessAccount,
  passwordControl,
  children,
}: Props) {
  return (
    <section className="overflow-hidden rounded-3xl border border-outline-variant/20 bg-surface-container-low shadow-sm dark:bg-surface-container">
      <header className="border-b border-outline-variant/15 bg-surface-container-high/40 px-4 py-4 sm:px-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-secondary/10 text-secondary">
                <UserRound className="h-4 w-4" aria-hidden />
              </div>
              <h2 className="text-base font-semibold leading-tight text-on-surface">
                {fullName || <span className="italic text-outline">Sem nome</span>}
              </h2>
              {isNew ? <AdminNewBadge /> : null}
              {isBusinessAccount ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold text-primary">
                  <Building2 className="h-3 w-3" />
                  Conta empresa
                </span>
              ) : null}
            </div>

            <div className="mt-2 space-y-1.5">
              {email ? (
                <a
                  href={`mailto:${email}`}
                  className="flex max-w-full cursor-pointer items-start gap-1.5 break-all text-xs text-on-surface-variant hover:text-primary"
                >
                  <Mail className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  {email}
                </a>
              ) : (
                <p className="text-xs text-outline">Sem e-mail</p>
              )}
              {emailVerifiedRow(emailConfirmed)}
            </div>

            <div className="mt-3 flex flex-wrap gap-4">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-outline">Cadastro</p>
                <p className="mt-0.5 text-xs text-on-surface-variant">{createdLabel}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-outline">Último acesso</p>
                {lastSignInLabel ? (
                  <span className="mt-0.5 flex items-center gap-1 text-xs text-on-surface-variant">
                    <Clock className="h-3 w-3 shrink-0" />
                    {lastSignInLabel}
                  </span>
                ) : (
                  <p className="mt-0.5 text-xs text-outline">Nunca</p>
                )}
              </div>
            </div>
          </div>

          {passwordControl ? <div className="shrink-0 self-start">{passwordControl}</div> : null}
        </div>
      </header>

      <div className="space-y-3 p-4 sm:p-5">{children}</div>
    </section>
  )
}
