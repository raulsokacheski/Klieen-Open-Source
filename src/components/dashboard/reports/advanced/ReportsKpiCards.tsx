import type { ElementType } from 'react'
import {
  ArrowDownRight,
  ArrowUpRight,
  Ban,
  CalendarCheck,
  CalendarDays,
  Clock3,
  Minus,
  Receipt,
  UserCheck,
  UserX,
  Users,
  Wallet,
} from 'lucide-react'

import type { ReportSummary } from '@/lib/reports/report-queries'
import {
  deltaPct,
  deltaPts,
  formatCents,
  formatHours,
  formatInt,
  formatPct,
  ratioPct,
} from '@/components/dashboard/reports/advanced/report-format'

type Polarity = 'up_good' | 'up_bad' | 'neutral'

function DeltaBadge({
  value,
  unit,
  polarity,
  compareLabel,
}: {
  value: number | null
  unit: '%' | 'pts'
  polarity: Polarity
  compareLabel: string
}) {
  if (value == null) {
    return <span className="text-[11px] text-outline">sem base de comparação</span>
  }
  const rounded = Math.round(value * 10) / 10
  const flat = Math.abs(rounded) < 0.5
  const up = rounded > 0
  const good = polarity === 'neutral' || flat ? null : (polarity === 'up_good') === up
  const tone =
    good == null
      ? 'bg-surface-container-high text-on-surface-variant'
      : good
        ? 'bg-secondary/15 text-secondary'
        : 'bg-error/10 text-error'
  const Icon = flat ? Minus : up ? ArrowUpRight : ArrowDownRight
  const txt = `${up ? '+' : ''}${rounded.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}${unit === '%' ? '%' : ' p.p.'}`
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <span
        className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[11px] font-bold tabular-nums ${tone}`}
      >
        <Icon className="h-3 w-3" aria-hidden />
        {flat ? 'estável' : txt}
      </span>
      <span className="text-[11px] text-outline">vs. {compareLabel}</span>
    </span>
  )
}

function KpiCard({
  label,
  value,
  sub,
  icon: Icon,
  delta,
  emphasis,
}: {
  label: string
  value: string
  sub?: string
  icon: ElementType
  delta?: React.ReactNode
  emphasis?: boolean
}) {
  return (
    <div
      className={`flex min-w-0 flex-col justify-between gap-3 rounded-2xl p-4 sm:p-5 ${
        emphasis ? 'bg-primary/8 ring-1 ring-primary/20' : 'bg-surface-container-low'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="min-w-0 text-[10px] font-bold uppercase leading-tight tracking-wide text-on-surface-variant">
          {label}
        </span>
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <Icon className="h-4 w-4" aria-hidden />
        </span>
      </div>
      <div className="min-w-0">
        <p className="break-words text-2xl font-extrabold leading-tight tabular-nums tracking-tight text-on-surface 2xl:text-[28px]">
          {value}
        </p>
        {sub ? <p className="mt-0.5 text-[11px] leading-snug text-on-surface-variant">{sub}</p> : null}
        {delta ? <div className="mt-2">{delta}</div> : null}
      </div>
    </div>
  )
}

export function ReportsKpiCards({
  cur,
  prev,
  compareShortLabel,
}: {
  cur: ReportSummary
  prev: ReportSummary | null
  compareShortLabel: string
}) {
  const showRevenue = cur.chargedCents != null
  const attendance = ratioPct(cur.done, cur.done + cur.late)
  const prevAttendance = prev ? ratioPct(prev.done, prev.done + prev.late) : null
  const noShow = ratioPct(cur.late, cur.done + cur.late)
  const prevNoShow = prev ? ratioPct(prev.late, prev.done + prev.late) : null
  const cancelRate = ratioPct(cur.cancelled, cur.total)
  const prevCancelRate = prev ? ratioPct(prev.cancelled, prev.total) : null
  const ticket = cur.chargedCount ? (cur.chargedCents ?? 0) / cur.chargedCount : null
  const prevTicket = prev?.chargedCount ? (prev.chargedCents ?? 0) / prev.chargedCount : null

  const d = (value: number | null, unit: '%' | 'pts', polarity: Polarity) =>
    prev ? <DeltaBadge value={value} unit={unit} polarity={polarity} compareLabel={compareShortLabel} /> : undefined

  return (
    <section aria-label="Indicadores principais" className="flex min-w-0 flex-col gap-5">
      <div>
        <p className="mb-2 px-1 text-[10px] font-bold uppercase tracking-widest text-outline">Agenda</p>
        <div className="grid min-w-0 grid-cols-1 gap-3 min-[420px]:grid-cols-2 xl:grid-cols-4">
      <KpiCard
        label="Agendamentos no período"
        value={formatInt(cur.total)}
        sub={`${formatInt(cur.scheduledUpcoming)} a acontecer · ${formatInt(cur.pending + cur.contacted)} sem resposta`}
        icon={CalendarDays}
        delta={d(deltaPct(cur.total, prev?.total ?? null), '%', 'up_good')}
      />
      <KpiCard
        label="Atendimentos realizados"
        value={formatInt(cur.done)}
        sub={`${formatHours(cur.minutesDone)} de atendimento`}
        icon={CalendarCheck}
        delta={d(deltaPct(cur.done, prev?.done ?? null), '%', 'up_good')}
        emphasis
      />
      <KpiCard
        label="Taxa de comparecimento"
        value={formatPct(attendance, 1)}
        sub={`${formatInt(cur.done)} vieram de ${formatInt(cur.done + cur.late)} com desfecho`}
        icon={UserCheck}
        delta={d(deltaPts(attendance, prevAttendance), 'pts', 'up_good')}
      />
      <KpiCard
        label="Faltas (não compareceu)"
        value={formatInt(cur.late)}
        sub={`${formatPct(noShow, 1)} dos atendimentos com desfecho`}
        icon={UserX}
        delta={d(deltaPts(noShow, prevNoShow), 'pts', 'up_bad')}
      />
      <KpiCard
        label="Cancelamentos"
        value={formatInt(cur.cancelled)}
        sub={`${formatPct(cancelRate, 1)} das consultas do período`}
        icon={Ban}
        delta={d(deltaPts(cancelRate, prevCancelRate), 'pts', 'up_bad')}
      />
        </div>
      </div>
      <div>
        <p className="mb-2 px-1 text-[10px] font-bold uppercase tracking-widest text-outline">Pacientes e valores</p>
        <div className="grid min-w-0 grid-cols-1 gap-3 min-[420px]:grid-cols-2 xl:grid-cols-4">
      {showRevenue ? (
        <>
          <KpiCard
            label="Faturamento registrado"
            value={formatCents(cur.chargedCents)}
            sub={`${formatInt(cur.chargedCount ?? 0)} cobranças · ${formatInt(cur.billingPendingCount ?? 0)} sem registro`}
            icon={Wallet}
            delta={d(deltaPct(cur.chargedCents, prev?.chargedCents ?? null), '%', 'up_good')}
            emphasis
          />
          <KpiCard
            label="Ticket médio"
            value={ticket == null ? '—' : formatCents(Math.round(ticket))}
            sub="Por atendimento cobrado"
            icon={Receipt}
            delta={d(deltaPct(ticket, prevTicket), '%', 'up_good')}
          />
        </>
      ) : (
        <KpiCard
          label="Antecedência média"
          value={cur.avgLeadDays == null ? '—' : `${cur.avgLeadDays.toLocaleString('pt-BR')} dias`}
          sub="Entre o pedido e a data marcada"
          icon={Clock3}
          delta={d(deltaPct(cur.avgLeadDays, prev?.avgLeadDays ?? null), '%', 'neutral')}
        />
      )}
      <KpiCard
        label="Pacientes únicos"
        value={formatInt(cur.patients)}
        sub={`${formatInt(cur.newPatients)} novos · ${formatInt(cur.returningPatients)} recorrentes`}
        icon={Users}
        delta={d(deltaPct(cur.patients, prev?.patients ?? null), '%', 'up_good')}
      />
        </div>
      </div>
    </section>
  )
}
