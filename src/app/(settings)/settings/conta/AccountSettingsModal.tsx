'use client'

import { useEffect, type ReactNode } from 'react'
import { ChevronRight, X } from 'lucide-react'

type Props = {
  open: boolean
  onClose: () => void
  title: string
  description?: string
  icon?: ReactNode
  children: ReactNode
  /** Impede fechar ao clicar fora (ex.: submit em andamento). */
  lockDismiss?: boolean
}

export function AccountSettingsModal({
  open,
  onClose,
  title,
  description,
  icon,
  children,
  lockDismiss = false,
}: Props) {
  useEffect(() => {
    if (!open) return

    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape' && !lockDismiss) onClose()
    }
    document.addEventListener('keydown', onKeyDown)

    return () => {
      document.body.style.overflow = prevOverflow
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open, lockDismiss, onClose])

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center p-0 sm:p-4 bg-slate-900/50 backdrop-blur-[2px] motion-reduce:backdrop-blur-none"
      role="dialog"
      aria-modal="true"
      aria-labelledby="account-settings-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !lockDismiss) onClose()
      }}
    >
      <div className="flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-3xl border border-outline-variant/40 bg-surface-container-lowest shadow-ambient sm:max-w-md sm:rounded-3xl">
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-outline-variant/30 px-4 py-4 sm:px-5">
          <div className="flex min-w-0 items-start gap-3">
            {icon ? (
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary-fixed/20 text-primary">
                {icon}
              </span>
            ) : null}
            <div className="min-w-0 pt-0.5">
              <h2
                id="account-settings-modal-title"
                className="text-base font-bold text-on-surface"
              >
                {title}
              </h2>
              {description ? (
                <p className="mt-0.5 text-xs leading-relaxed text-on-surface-variant">
                  {description}
                </p>
              ) : null}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={lockDismiss}
            className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl text-on-surface-variant transition-colors hover:bg-surface-container-high hover:text-on-surface disabled:cursor-not-allowed disabled:opacity-40"
            aria-label="Fechar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5 sm:py-5">
          {children}
        </div>
      </div>
    </div>
  )
}

export const accountFormActionsClass =
  'flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:flex-wrap sm:justify-end'

export const accountInputClass =
  'w-full rounded-xl border border-outline-variant/50 bg-surface-container-low px-3 py-2.5 text-sm text-on-surface placeholder:text-outline focus:outline-none focus:ring-2 focus:ring-primary/30'

export const accountPrimaryBtnClass =
  'inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-on-primary transition-opacity hover:opacity-90 disabled:opacity-60 sm:w-auto sm:min-h-11 sm:py-2'

export const accountSecondaryBtnClass =
  'w-full cursor-pointer rounded-xl px-3 py-2.5 text-sm font-medium text-on-surface-variant transition-colors hover:text-on-surface disabled:opacity-50 sm:w-auto sm:min-h-11 sm:py-2'

export const accountTriggerBtnClass =
  'inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary-fixed/15 px-4 py-2.5 text-sm font-semibold text-primary transition-colors hover:bg-primary-fixed/25 sm:w-auto sm:min-h-11 sm:py-2'

export const accountActionPanelClass =
  'flex w-full flex-col items-stretch gap-3 sm:max-w-md sm:ml-auto sm:items-end'

export const accountProviderListClass =
  'overflow-hidden rounded-xl border border-outline-variant/45 bg-surface-container-lowest dark:border-outline-variant/30 dark:bg-surface-container-low/40'

export const accountProviderRowClass =
  'group flex w-full cursor-pointer items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-surface-container-high/55 dark:hover:bg-surface-container-high/25 sm:px-5 sm:py-4'

export const accountProviderDividerClass = 'border-t border-outline-variant/30'

export const accountMfaOtpInputClass =
  'w-full rounded-xl border border-primary-fixed-dim/50 bg-gradient-to-b from-primary-fixed/8 to-surface-container-high/40 px-3 py-3.5 text-center font-mono text-lg font-bold tracking-[0.35em] text-primary placeholder:font-normal placeholder:tracking-[0.3em] placeholder:text-outline/60 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/40'

export const accountFormErrorClass =
  'rounded-lg bg-error-container/20 px-3 py-2 text-xs text-error'

export const accountFormSuccessClass = 'text-xs font-medium text-primary'

type AccountProviderBadgeProps = {
  children: ReactNode
  variant?: 'active' | 'inactive' | 'neutral' | 'warning'
}

export function AccountProviderBadge({
  children,
  variant = 'neutral',
}: AccountProviderBadgeProps) {
  const classes = {
    active:
      'bg-secondary-container/90 text-secondary dark:text-secondary-container',
    inactive: 'bg-surface-container-high text-on-surface-variant dark:bg-surface-container-highest',
    neutral: 'bg-surface-container-high text-on-surface-variant dark:bg-surface-container-highest',
    warning: 'bg-tertiary-container/15 text-tertiary',
  }[variant]

  return (
    <span
      className={`inline-flex max-w-[11rem] items-center gap-1 truncate rounded-md px-2 py-0.5 text-[11px] font-semibold sm:max-w-[14rem] ${classes}`}
    >
      {children}
    </span>
  )
}

type AccountProviderRowProps = {
  icon: ReactNode
  title: string
  badge?: ReactNode
  onClick?: () => void
  disabled?: boolean
  showChevron?: boolean
  /** Linha informativa — sem hover de ação. */
  static?: boolean
}

export function AccountProviderRow({
  icon,
  title,
  badge,
  onClick,
  disabled = false,
  showChevron = true,
  static: isStatic = false,
}: AccountProviderRowProps) {
  const interactive = !isStatic && Boolean(onClick) && !disabled

  const content = (
    <>
      <span className="flex h-8 w-8 shrink-0 items-center justify-center text-on-surface-variant">
        {icon}
      </span>
      <span className="min-w-0 flex-1 text-sm font-medium text-on-surface">{title}</span>
      {(badge || (showChevron && interactive)) && (
        <span className="ml-auto flex shrink-0 items-center gap-2.5">
          {badge}
          {showChevron && interactive && (
            <ChevronRight
              className="h-4 w-4 text-outline transition-transform group-hover:translate-x-0.5"
              aria-hidden
            />
          )}
        </span>
      )}
    </>
  )

  if (interactive) {
    return (
      <button
        type="button"
        disabled={disabled}
        onClick={onClick}
        className={`${accountProviderRowClass} disabled:cursor-not-allowed disabled:opacity-60`}
      >
        {content}
      </button>
    )
  }

  return (
    <div
      className={`${accountProviderRowClass} ${isStatic ? 'cursor-default hover:bg-transparent dark:hover:bg-transparent' : ''}`}
    >
      {content}
    </div>
  )
}
