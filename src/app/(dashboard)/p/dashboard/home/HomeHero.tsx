import Image from 'next/image'
import Link from 'next/link'
import { ArrowRight, Calendar, RefreshCw } from 'lucide-react'
import type { ProfessionalSummary } from '@/lib/actions/professionals'
import { capitalize, getInitials, todayLabel } from './home-format'

type Business = { name: string }

export function HomeHero({
  business,
  selectedProf,
  onRefresh,
}: {
  business: Business
  selectedProf: ProfessionalSummary | null
  onRefresh: () => void
}) {
  return (
    <section className="rounded-3xl border border-outline-variant/40 bg-surface-container-lowest px-4 py-4 shadow-ambient sm:px-5 sm:py-5">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
        <div className="flex items-start gap-3 sm:gap-4">
          <div className="shrink-0">
            {selectedProf?.avatar_url ? (
              <Image
                src={selectedProf.avatar_url}
                alt={selectedProf.name}
                width={72}
                height={72}
                className="h-16 w-16 rounded-2xl object-cover ring-2 ring-primary/20 sm:h-[72px] sm:w-[72px]"
                unoptimized
              />
            ) : (
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10 ring-2 ring-primary/20 sm:h-[72px] sm:w-[72px]">
                <span className="text-lg font-extrabold text-primary sm:text-xl">
                  {selectedProf ? getInitials(selectedProf.name) : business.name.charAt(0).toUpperCase()}
                </span>
              </div>
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="space-y-1">
              <h1 className="truncate text-xl font-extrabold tracking-tight text-on-surface">
                {selectedProf ? selectedProf.name : `Bem-vindo · ${business.name}`}
              </h1>
              {selectedProf?.profession && (
                <p className="text-sm font-semibold text-on-surface-variant">{selectedProf.profession}</p>
              )}
            </div>
            {selectedProf?.practice_areas && selectedProf.practice_areas.length > 0 && (
              <p className="mt-2 text-sm leading-relaxed text-on-surface-variant">
                <span className="font-semibold text-on-surface">Especialidades:</span>{' '}
                {selectedProf.practice_areas.join(' · ')}
              </p>
            )}
            <p className="mt-2 text-sm font-medium text-on-surface-variant">
              {capitalize(todayLabel())} · Agenda do dia
            </p>
          </div>
        </div>

        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center lg:justify-end">
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-outline-variant/60 bg-surface-container-low px-3 text-sm font-semibold text-on-surface transition-colors hover:bg-surface-container sm:w-auto sm:shrink-0 sm:px-4"
            aria-label="Atualizar dados da página"
          >
            <RefreshCw className="h-4 w-4 shrink-0" />
            Atualizar
          </button>
          <Link
            href="/p/dashboard/agenda"
            className="inline-flex h-11 w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-outline-variant/60 bg-surface-container-low px-3 text-sm font-semibold text-on-surface transition-colors hover:bg-surface-container sm:w-auto sm:shrink-0 sm:gap-2 sm:px-4"
          >
            <Calendar className="h-4 w-4 shrink-0" />
            <span className="sm:hidden">Agenda</span>
            <span className="hidden sm:inline">Ver agenda completa</span>
            <ArrowRight className="h-3.5 w-3.5 shrink-0" />
          </Link>
        </div>
      </div>
    </section>
  )
}
