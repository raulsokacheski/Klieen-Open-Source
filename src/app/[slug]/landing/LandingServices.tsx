import Link from 'next/link'
import Image from 'next/image'
import { BriefcaseBusiness, ArrowRight, CalendarDays } from 'lucide-react'
import { landingCardsGridClass } from '@/lib/landing-cards-grid'
import { landingDisplayImageUrl } from '@/lib/safeMediaUrl'
import type { PublicService } from '../agenda/lib'

interface Props {
  slug: string
  services: PublicService[]
  texts: {
    kicker: string | null
    title: string | null
    subtitle: string | null
  }
  uiTexts: {
    services_empty_text: string
    services_price_on_request_text: string
    services_cta_label: string
  }
}

function formatDuration(minutes: number) {
  if (minutes < 60) return `${minutes} min`
  if (minutes % 60 === 0) return `${minutes / 60}h`
  return `${Math.floor(minutes / 60)}h ${minutes % 60}min`
}

export function LandingServices({ slug, services, texts, uiTexts }: Props) {
  const kicker = texts.kicker?.trim() ?? ''
  const title = texts.title?.trim() ?? ''
  const subtitle = texts.subtitle?.trim() ?? ''
  const emptyText = uiTexts.services_empty_text.trim()
  const priceOnRequestText = uiTexts.services_price_on_request_text.trim()
  const scheduleLabel = uiTexts.services_cta_label.trim()

  return (
    <section
      className="lp-section"
      id="colecoes"
      data-section-key="colecoes"
      style={{ background: 'color-mix(in srgb, var(--lp-on-surface) 4%, var(--lp-surface))' }}
    >
      <div className="lp-container">
        <div className="text-center mb-10 max-w-2xl mx-auto">
          {kicker ? <span className="lp-kicker">{kicker}</span> : null}
          {title ? <h2 className="lp-title">{title}</h2> : null}
          {subtitle && <p className="lp-subtitle mx-auto">{subtitle}</p>}
        </div>

        {services.length > 0 ? (
          <div
            className={landingCardsGridClass(
              services.length,
              'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5',
              {
                oneMax: 'max-w-xs',
                twoMax: 'max-w-2xl',
                threeMax: 'max-w-4xl',
                threeCols: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3',
              },
            )}
          >
            {services.map((service) => {
              const cover = landingDisplayImageUrl(service.image_url)
              return (
              <article key={service.id} className="lp-card overflow-hidden">
                <div className="relative aspect-[4/3] bg-[color-mix(in_srgb,var(--lp-on-surface)_8%,transparent)]">
                  {cover ? (
                    <Image
                      src={cover}
                      alt={service.name}
                      fill
                      className="object-cover"
                      unoptimized
                    />
                  ) : (
                    <div className="absolute inset-0 flex items-center justify-center">
                      <span
                        className="lp-display text-5xl font-semibold"
                        style={{ color: 'color-mix(in srgb, var(--lp-on-surface) 25%, transparent)' }}
                      >
                        {service.name.slice(0, 1)}
                      </span>
                    </div>
                  )}
                </div>
                <div className="p-5 space-y-3">
                  <h3 className="lp-display text-xl font-semibold leading-tight">
                    {service.name}
                  </h3>
                  {(service.location_scope_label ?? service.location_name) ? (
                    <span
                      className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide rounded-full px-2 py-0.5"
                      title={service.location_scope_title ?? undefined}
                      style={{
                        color: 'var(--lp-primary)',
                        background: 'color-mix(in srgb, var(--lp-primary) 12%, transparent)',
                      }}
                    >
                      {service.location_scope_label ?? service.location_name}
                    </span>
                  ) : null}
                  <div className="flex items-center justify-between">
                    <span
                      className="inline-flex items-center gap-1.5 text-xs font-semibold"
                      style={{ color: 'var(--lp-muted)' }}
                    >
                      <BriefcaseBusiness className="w-3.5 h-3.5" />
                      {formatDuration(service.duration_min)}
                    </span>
                    {service.price_cents !== null ? (
                      <span
                        className="text-base font-bold tabular-nums"
                        style={{ color: 'var(--lp-primary)' }}
                      >
                        {(service.price_cents / 100).toLocaleString('pt-BR', {
                          style: 'currency',
                          currency: 'BRL',
                        })}
                      </span>
                    ) : (
                      priceOnRequestText ? (
                        <span className="text-xs italic" style={{ color: 'var(--lp-muted)' }}>
                          {priceOnRequestText}
                        </span>
                      ) : null
                    )}
                  </div>
                </div>
              </article>
            )
            })}
          </div>
        ) : (
          (emptyText ? <p className="text-center lp-text">{emptyText}</p> : null)
        )}

        {scheduleLabel ? (
          <div className="mt-10 text-center">
            <Link href={`/${slug}/schedule`} className="lp-btn lp-btn-primary">
              <CalendarDays className="w-4 h-4" />
              {scheduleLabel}
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        ) : null}
      </div>
    </section>
  )
}
