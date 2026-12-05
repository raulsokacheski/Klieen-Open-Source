'use client'

import Link from 'next/link'
import { useMemo } from 'react'
import { AlertCircle, ArrowRight, Calendar, CalendarRange, Clock, Link2, User, UserCheck } from 'lucide-react'
import { useLinkedDelegationNav } from '@/app/(dashboard)/LinkedDelegationNavContext'
import { filterNavItemsForSecretariado } from '@/lib/secretariado/nav-filter'

const QUICK_ACTIONS = [
  {
    href: '/p/dashboard/check-in',
    icon: <UserCheck className="h-4 w-4" />,
    label: 'Check-in',
    badgeKey: 'checkIn' as const,
    badgeTone: 'amber' as const,
  },
  {
    href: '/p/dashboard/config/compartilhamento',
    icon: <Link2 className="h-4 w-4" />,
    label: 'Link de campanha',
  },
  {
    href: '/p/dashboard/requests',
    icon: <AlertCircle className="h-4 w-4" />,
    label: 'Solicitações',
    badgeKey: 'requests' as const,
  },
  {
    href: '/p/dashboard/consultas',
    icon: <CalendarRange className="h-4 w-4" />,
    label: 'Consultas do período',
  },
  {
    href: '/p/dashboard/config/my-schedule',
    icon: <Clock className="h-4 w-4" />,
    label: 'Meus horários',
  },
  {
    href: '/p/dashboard/patients',
    icon: <User className="h-4 w-4" />,
    label: 'Pacientes',
  },
  {
    href: '/p/dashboard/agenda',
    icon: <Calendar className="h-4 w-4" />,
    label: 'Agenda',
  },
] as const

export function HomeQuickActions({
  pendingRequestsCount,
  waitingCheckInCount,
}: {
  pendingRequestsCount: number
  waitingCheckInCount: number
}) {
  const { isTempProfessional, secretariadoPermissions } = useLinkedDelegationNav()

  const visibleActions = useMemo(
    () =>
      filterNavItemsForSecretariado(
        [...QUICK_ACTIONS],
        isTempProfessional,
        secretariadoPermissions,
      ),
    [isTempProfessional, secretariadoPermissions],
  )

  if (visibleActions.length === 0) return null

  return (
    <div className="rounded-2xl border border-outline-variant/40 bg-surface-variant/30 p-5 dark:bg-surface-variant/20">
      <h2 className="mb-3 text-sm font-semibold text-on-surface">Acesso rápido</h2>
      <div className="space-y-2">
        {visibleActions.map((action) => {
          const badgeKey = 'badgeKey' in action ? action.badgeKey : undefined
          const badge =
            badgeKey === 'checkIn' && waitingCheckInCount > 0
              ? { count: waitingCheckInCount, tone: 'amber' as const }
              : badgeKey === 'requests' && pendingRequestsCount > 0
                ? { count: pendingRequestsCount, tone: 'error' as const }
                : null
          return (
            <QuickAction
              key={action.href}
              href={action.href}
              icon={action.icon}
              label={action.label}
              badgeCount={badge?.count}
              badgeTone={badge?.tone}
            />
          )
        })}
      </div>
    </div>
  )
}

function QuickAction({
  href,
  icon,
  label,
  badgeCount,
  badgeTone = 'error',
}: {
  href: string
  icon: React.ReactNode
  label: string
  badgeCount?: number
  badgeTone?: 'error' | 'amber'
}) {
  const badgeClass =
    badgeTone === 'amber'
      ? 'bg-amber-500/15 text-amber-800 dark:text-amber-200'
      : 'bg-error/15 text-error'

  return (
    <Link
      href={href}
      className="flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-on-surface transition-colors hover:bg-surface-variant/60"
    >
      <span className="text-on-surface-variant">{icon}</span>
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {badgeCount !== undefined && (
        <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-bold ${badgeClass}`}>
          {badgeCount > 99 ? '99+' : badgeCount}
        </span>
      )}
      <ArrowRight className="ml-auto h-3.5 w-3.5 shrink-0 text-on-surface-variant" />
    </Link>
  )
}
