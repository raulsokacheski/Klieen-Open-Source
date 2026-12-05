import Image from 'next/image'
import Link from 'next/link'
import { Eye, Clock, ChevronRight, CalendarDays } from 'lucide-react'
import { buildPublicSchedulePath } from '@/lib/booking/public-schedule-url'
import type { PublicService } from './lib'

interface Props {
  slug: string
  activeServices: PublicService[]
}

function formatDuration(minutes: number) {
  if (minutes < 60) return `${minutes} min`
  if (minutes % 60 === 0) return `${minutes / 60}h`
  return `${Math.floor(minutes / 60)}h ${minutes % 60}min`
}

function formatPrice(cents: number) {
  return (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

export function AgendaServicesGrid({ slug, activeServices }: Props) {
  if (activeServices.length === 0) {
    return (
      <section className="rounded-[24px] border border-outline-variant/40 bg-surface-container-lowest p-8 text-center shadow-ambient">
        <p className="text-sm text-on-surface-variant">
          Escolha um horário disponível de forma rápida e online.
        </p>
        <Link
          href={`/${slug}/schedule`}
          className="mt-5 inline-flex items-center gap-2 rounded-2xl gradient-primary px-6 py-3 text-sm font-bold text-on-primary shadow-ambient transition hover:brightness-110"
        >
          <CalendarDays className="h-4 w-4" />
          Ver horários disponíveis
        </Link>
      </section>
    )
  }

  return (
    <section className="space-y-4">
      <h2 className="px-1 text-xl font-extrabold tracking-tight text-on-surface">Nossos serviços</h2>

      <div className="space-y-3">
        {activeServices.map((service) => {
          const scope = service.location_scope_label ?? service.location_name
          return (
            <Link
              key={service.id}
              href={buildPublicSchedulePath(slug, { serviceId: service.id })}
              className="group flex items-center gap-4 rounded-[20px] border border-transparent bg-surface-container-lowest p-4 shadow-ambient transition-all hover:border-primary/40 active:scale-[0.99] sm:p-5"
            >
              <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-secondary-container text-on-secondary-container">
                {service.image_url ? (
                  <Image
                    src={service.image_url}
                    alt=""
                    width={56}
                    height={56}
                    className="h-full w-full object-cover"
                    unoptimized
                  />
                ) : (
                  <Eye className="h-6 w-6" />
                )}
              </div>

              <div className="min-w-0 flex-1">
                <h3 className="truncate text-base font-bold text-on-surface group-hover:text-primary">
                  {service.name}
                </h3>
                <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1">
                  <span className="inline-flex items-center gap-1 text-sm text-on-surface-variant">
                    <Clock className="h-3.5 w-3.5" />
                    {formatDuration(service.duration_min)}
                  </span>
                  {scope && (
                    <span
                      className="inline-flex items-center rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-primary"
                      title={service.location_scope_title ?? undefined}
                    >
                      {scope}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1.5 text-right">
                {service.price_cents !== null ? (
                  <span className="text-base font-extrabold tabular-nums text-primary">
                    {formatPrice(service.price_cents)}
                  </span>
                ) : (
                  <span className="text-xs italic text-outline">Sob consulta</span>
                )}
                <ChevronRight className="h-5 w-5 text-outline transition-transform group-hover:translate-x-1 group-hover:text-primary" />
              </div>
            </Link>
          )
        })}
      </div>
    </section>
  )
}
