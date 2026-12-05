import { CalendarClock } from 'lucide-react'
import { KpiHeroCard } from '@/components/dashboard/shared/KpiHeroCard'

export function BusinessHomeTodayHero({
  scheduled,
  inSession,
  done,
  pending,
}: {
  scheduled: number
  inSession: number
  done: number
  pending: number
}) {
  const total = scheduled + inSession + done + pending

  const sub =
    total === 0
      ? 'Nenhuma consulta marcada para hoje.'
      : total === 1
        ? '1 consulta na agenda de hoje.'
        : `${total} consultas na agenda de hoje.`

  return (
    <KpiHeroCard
      kicker="Hoje"
      label="Painel do dia"
      value={total}
      sub={sub}
      icon={CalendarClock}
      microItems={[
        { label: 'Em atendimento', value: inSession, tone: 'primary' },
        { label: 'Concluídas', value: done, tone: 'success' },
        { label: 'Pendentes', value: pending, tone: 'warning' },
      ]}
    />
  )
}
