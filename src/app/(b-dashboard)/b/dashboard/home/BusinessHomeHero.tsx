'use client'

import {
  capitalize,
  getInitials,
  todayLabel,
} from '@/app/(dashboard)/p/dashboard/home/home-format'
import {
  DashboardPageHeader,
  DashboardPageHeaderAvatar,
} from '@/components/dashboard/shared/DashboardPageHeader'

function buildAccent({
  todayCount,
  pendingRequests,
  overdueRecallCount,
}: {
  todayCount: number
  pendingRequests: number
  overdueRecallCount: number
}) {
  if (todayCount === 0 && pendingRequests === 0 && overdueRecallCount === 0) {
    return 'Sem consultas, sem solicitações pendentes e sem retornos vencidos.'
  }

  const parts: string[] = []
  if (todayCount > 0) {
    parts.push(
      `${todayCount} ${todayCount === 1 ? 'consulta hoje' : 'consultas hoje'}`,
    )
  } else {
    parts.push('Sem consultas hoje')
  }
  if (pendingRequests > 0) {
    parts.push(
      `${pendingRequests} ${pendingRequests === 1 ? 'pedido pendente' : 'pedidos pendentes'}`,
    )
  }
  if (overdueRecallCount > 0) {
    parts.push(
      `${overdueRecallCount} ${overdueRecallCount === 1 ? 'retorno vencido' : 'retornos vencidos'}`,
    )
  }
  return parts.join(' · ')
}

export function BusinessHomeHero({
  businessName,
  todayCount,
  pendingRequests,
  overdueRecallCount,
}: {
  businessName: string
  todayCount: number
  pendingRequests: number
  overdueRecallCount: number
}) {
  const accent = buildAccent({ todayCount, pendingRequests, overdueRecallCount })

  return (
    <DashboardPageHeader
      avatar={
        <DashboardPageHeaderAvatar tone="primary" size={56}>
          {getInitials(businessName)}
        </DashboardPageHeaderAvatar>
      }
      title={businessName}
      accent={accent}
      meta={`${capitalize(todayLabel())} · Atualiza automaticamente a cada 1 minuto`}
    />
  )
}
