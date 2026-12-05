'use client'

import { useEffect, useRef, useState } from 'react'
import { CalendarPlus, Plus, UserRoundPlus, X } from 'lucide-react'

type QuickAction = {
  id: 'manual' | 'walk-in'
  label: string
  description: string
  icon: typeof CalendarPlus
  iconClassName: string
  disabled: boolean
  disabledReason?: string
  onSelect: () => void
}

type Props = {
  onManualBooking: () => void
  onWalkIn: () => void
  manualDisabled?: boolean
  manualDisabledReason?: string
  walkInDisabled?: boolean
  walkInDisabledReason?: string
  /** Oculta atendimento avulso (ex.: secretariado). */
  showWalkIn?: boolean
}

export function AgendaQuickActionsFab({
  onManualBooking,
  onWalkIn,
  manualDisabled = false,
  manualDisabledReason,
  walkInDisabled = false,
  walkInDisabledReason,
  showWalkIn = true,
}: Props) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const handle = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handle)
    return () => document.removeEventListener('mousedown', handle)
  }, [open])

  const actions: QuickAction[] = [
    {
      id: 'manual',
      label: 'Agendamento manual',
      description: 'Marcar horário na agenda',
      icon: CalendarPlus,
      iconClassName: 'bg-primary/10 text-primary',
      disabled: manualDisabled,
      disabledReason: manualDisabledReason,
      onSelect: () => {
        setOpen(false)
        onManualBooking()
      },
    },
    ...(showWalkIn
      ? [
          {
            id: 'walk-in' as const,
            label: 'Atender agora',
            description: 'Sem horário marcado',
            icon: UserRoundPlus,
            iconClassName: 'bg-secondary/10 text-secondary',
            disabled: walkInDisabled,
            disabledReason: walkInDisabledReason,
            onSelect: () => {
              setOpen(false)
              onWalkIn()
            },
          },
        ]
      : []),
  ]

  const allDisabled = actions.every((action) => action.disabled)

  return (
    <div
      ref={rootRef}
      className="fixed z-[45] right-4 bottom-[calc(1rem+4.5rem+env(safe-area-inset-bottom,0px))] md:right-6 md:bottom-6 flex flex-col items-end gap-3"
    >
      {open ? (
        <div
          role="menu"
          aria-label="Ações rápidas da agenda"
          className="min-w-[min(18rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-outline-variant/40 bg-surface-container-lowest py-1 shadow-xl"
        >
          {actions.map((action) => {
            const Icon = action.icon
            return (
              <button
                key={action.id}
                type="button"
                role="menuitem"
                disabled={action.disabled}
                title={action.disabled ? action.disabledReason : action.label}
                onClick={action.onSelect}
                className={[
                  'flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors',
                  action.disabled
                    ? 'cursor-not-allowed opacity-50'
                    : 'cursor-pointer hover:bg-surface-container-high',
                ].join(' ')}
              >
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${action.iconClassName}`}
                >
                  <Icon className="h-4 w-4" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-on-surface">{action.label}</span>
                  <span className="block text-xs text-on-surface-variant">{action.description}</span>
                </span>
              </button>
            )
          })}
        </div>
      ) : null}

      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="menu"
        disabled={allDisabled}
        title={
          allDisabled
            ? manualDisabledReason ?? walkInDisabledReason ?? 'Selecione um profissional na agenda'
            : 'Ações rápidas'
        }
        onClick={() => {
          if (allDisabled) return
          setOpen((value) => !value)
        }}
        className={[
          'inline-flex h-14 w-14 items-center justify-center rounded-full text-sm font-bold shadow-[0_16px_40px_rgba(0,80,97,0.28)] transition-all',
          allDisabled
            ? 'cursor-not-allowed bg-surface-container-high text-outline opacity-60'
            : 'cursor-pointer bg-primary text-on-primary hover:brightness-110',
        ].join(' ')}
      >
        {open ? <X className="h-6 w-6" aria-hidden /> : <Plus className="h-6 w-6" aria-hidden />}
        <span className="sr-only">{open ? 'Fechar ações rápidas' : 'Abrir ações rápidas'}</span>
      </button>
    </div>
  )
}
