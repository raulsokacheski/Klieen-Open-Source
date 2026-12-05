import Link from 'next/link'

import { Calendar, Activity, CheckCircle2, Inbox, UserCheck } from 'lucide-react'



type StatColor = 'blue' | 'green' | 'emerald' | 'yellow' | 'amber'



export function HomeStatCards({

  upcomingScheduledCount,

  waitingCount,

  inSessionCount,

  doneTodayCount,

  requestsCount,

}: {

  /** Confirmados com data ≥ hoje (agenda à frente) */

  upcomingScheduledCount: number

  waitingCount: number

  inSessionCount: number

  doneTodayCount: number

  requestsCount: number

}) {

  return (

    <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">

      <StatCardLink

        href="/p/dashboard/agenda"

        icon={<Calendar className="h-4 w-4" />}

        label="Agendados"

        hint="à frente"

        value={upcomingScheduledCount}

        color="blue"

        ariaLabel={`${upcomingScheduledCount} agendamentos à frente — abrir agenda`}

      />

      <StatCardLink
        href="/p/dashboard/check-in"
        icon={<UserCheck className="h-4 w-4" />}
        label="Aguardando"
        hint="check-in feito"
        value={waitingCount}
        color="amber"
        highlight={waitingCount > 0}
        ariaLabel={`${waitingCount} paciente${waitingCount === 1 ? '' : 's'} aguardando — abrir check-in`}
      />

      <StatCard

        icon={<Activity className="h-4 w-4" />}

        label="Em atendimento"

        hint="agora"

        value={inSessionCount}

        color="green"

      />

      <StatCard

        icon={<CheckCircle2 className="h-4 w-4" />}

        label="Concluídos"

        hint="hoje"

        value={doneTodayCount}

        color="emerald"

      />

      <StatCardLink

        href="/p/dashboard/requests"

        icon={<Inbox className="h-4 w-4" />}

        label="Solicitações"

        hint="abertas"

        value={requestsCount}

        color="yellow"

        ariaLabel={`${requestsCount} solicitações abertas — abrir fila`}

      />

    </div>

  )

}



function StatCardLink({

  href,

  icon,

  label,

  hint,

  value,

  color,

  ariaLabel,

  highlight = false,

}: {

  href: string

  icon: React.ReactNode

  label: string

  hint: string

  value: number

  color: StatColor

  ariaLabel: string

  highlight?: boolean

}) {

  return (

    <Link

      href={href}

      className={cardClassName(true, highlight)}

      aria-label={ariaLabel}

    >

      <StatCardBody icon={icon} label={label} hint={hint} value={value} color={color} />

    </Link>

  )

}



function StatCard({

  icon,

  label,

  hint,

  value,

  color,

  highlight = false,

}: {

  icon: React.ReactNode

  label: string

  hint: string

  value: number

  color: StatColor

  highlight?: boolean

}) {

  return (

    <div className={cardClassName(false, highlight)}>

      <StatCardBody icon={icon} label={label} hint={hint} value={value} color={color} />

    </div>

  )

}



function StatCardBody({

  icon,

  label,

  hint,

  value,

  color,

}: {

  icon: React.ReactNode

  label: string

  hint: string

  value: number

  color: StatColor

}) {

  const iconBg = {

    blue: 'bg-blue-100 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400',

    green: 'bg-green-100 text-green-600 dark:bg-green-900/30 dark:text-green-400',

    emerald: 'bg-emerald-100 text-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-400',

    yellow: 'bg-yellow-100 text-yellow-600 dark:bg-yellow-900/30 dark:text-yellow-400',

    amber: 'bg-amber-100 text-amber-700 dark:bg-amber-900/35 dark:text-amber-300',

  }[color]



  return (

    <>

      <div className="flex items-start justify-between gap-3">

        <div className="min-w-0">

          <span className="text-[10px] font-bold uppercase tracking-widest text-on-surface-variant">

            {label}

          </span>

          <p className="mt-0.5 text-[10px] font-medium text-outline">{hint}</p>

        </div>

        <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${iconBg}`}>

          {icon}

        </div>

      </div>

      <p className="text-2xl font-extrabold tabular-nums tracking-tight text-on-surface sm:text-[28px]">

        {value}

      </p>

    </>

  )

}



function cardClassName(interactive: boolean, highlight = false) {

  return [

    'flex h-full flex-col justify-between gap-3 rounded-2xl bg-surface-container-low p-4 sm:p-5 transition-all',

    interactive ? 'cursor-pointer hover:ring-2 hover:ring-primary/20' : '',

    highlight ? 'ring-2 ring-amber-400/50 bg-amber-50/50 dark:bg-amber-950/20' : '',

  ].join(' ')

}


