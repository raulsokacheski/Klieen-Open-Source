import Link from 'next/link'
import type { ReactNode } from 'react'
import {
  BriefcaseBusiness,
  CalendarDays,
  ChevronLeft,
  MapPin,
  Sparkles,
} from 'lucide-react'
import type { PublicScheduleShareContext } from '@/lib/booking/public-schedule-share'
import { formatCampaignDateOptionLabel } from '@/lib/booking/selectable-booking-days'
import { PublicMediaImage } from '@/components/booking/PublicMediaImage'
import { ServicePriceHighlight } from '@/components/booking/ServicePriceHighlight'

type Props = {
  slug: string
  share: PublicScheduleShareContext
}

function AvatarFallback({ label }: { label: string }) {
  const initials = label
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()

  return (
    <span className="text-base font-extrabold text-white sm:text-lg">
      {initials || '?'}
    </span>
  )
}

function ShareAvatar({
  src,
  alt,
  fallbackLabel,
  layout = 'square',
  fit = 'contain',
  priority = false,
}: {
  src: string | null | undefined
  alt: string
  fallbackLabel: string
  layout?: 'square' | 'horizontal'
  fit?: 'contain' | 'cover'
  priority?: boolean
}) {
  const isHorizontal = layout === 'horizontal'

  return (
    <div
      className={[
        'relative flex shrink-0 items-center justify-center overflow-hidden rounded-2xl border-2 border-white/25 shadow-lg',
        src
          ? isHorizontal
            ? 'h-12 max-w-[min(14.5rem,52vw)] bg-white px-3 py-1.5 sm:h-14 sm:max-w-[min(16.5rem,48vw)]'
            : 'h-14 w-14 bg-white p-1.5 sm:h-16 sm:w-16'
          : 'h-14 w-14 bg-white/10 sm:h-16 sm:w-16',
      ].join(' ')}
    >
      {src ? (
        <PublicMediaImage
          src={src}
          alt={alt}
          width={isHorizontal ? 220 : 64}
          height={isHorizontal ? 56 : 64}
          className={
            fit === 'cover' && !isHorizontal
              ? 'h-full w-full object-cover'
              : 'max-h-full max-w-full object-contain'
          }
          priority={priority}
        />
      ) : (
        <AvatarFallback label={fallbackLabel} />
      )}
    </div>
  )
}

function DetailChip({
  icon: Icon,
  children,
}: {
  icon: typeof MapPin
  children: ReactNode
}) {
  return (
    <span className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-[11px] font-medium text-white/85 sm:text-xs">
      <Icon className="h-3.5 w-3.5 shrink-0 text-white/60" aria-hidden />
      <span className="truncate">{children}</span>
    </span>
  )
}

export function PublicScheduleShareHero({ slug, share }: Props) {
  const {
    businessName,
    businessAvatarUrl,
    businessAvatarLayout,
    professional,
    location,
    service,
    preferredDate,
    lockPreferredDate,
    showServicePrice,
    isCampaignLink,
  } = share

  const heroImage = professional?.avatar_url ?? businessAvatarUrl
  const heroLayout = professional?.avatar_url ? 'square' : businessAvatarLayout
  const heroFit = professional?.avatar_url ? 'cover' : 'contain'
  const heroTitle = professional?.name ?? service?.name ?? businessName
  const heroFallback = professional?.name ?? businessName

  const locationCity =
    location?.address_city && location?.address_state
      ? `${location.address_city} — ${location.address_state}`
      : location?.address_city ?? location?.address_state ?? null

  return (
    <div
      className="relative overflow-hidden text-white"
      style={{ background: 'linear-gradient(145deg, #001e27 0%, #003d4f 50%, #005061 100%)' }}
    >
      <div className="pointer-events-none absolute top-0 right-0 h-80 w-80 translate-x-1/2 -translate-y-1/2 rounded-full bg-[#18697d]/20 blur-3xl" />

      <div className="relative mx-auto max-w-3xl px-4 sm:px-5">
        <div className="flex min-h-11 items-center gap-3 py-1">
          {!isCampaignLink ? (
            <>
              <Link
                href={`/${slug}`}
                className="-mx-1 inline-flex min-h-11 items-center gap-1.5 rounded-lg px-1 text-xs font-semibold text-white/70 transition-colors hover:text-white touch-manipulation"
              >
                <ChevronLeft className="h-3.5 w-3.5 shrink-0" />
                Voltar
              </Link>
              <div className="h-4 w-px shrink-0 bg-white/15" aria-hidden />
            </>
          ) : null}
          <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-white/40">
            <Sparkles className="h-3 w-3 shrink-0" />
            KLIEEN
          </div>
        </div>

        <div className="pb-5 pt-1 sm:pb-6">
          {isCampaignLink && (professional || service || location || preferredDate) ? (
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:gap-5">
              <ShareAvatar
                src={heroImage}
                alt={heroTitle}
                fallbackLabel={heroFallback}
                layout={heroLayout}
                fit={heroFit}
                priority
              />

              <div className="min-w-0 flex-1">
                {professional ? (
                  <>
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-white/45">
                      Agendar com
                    </p>
                    <h1 className="mt-0.5 text-xl font-black leading-tight tracking-tight text-white sm:text-2xl">
                      {professional.name}
                    </h1>
                    {professional.specialty ? (
                      <p className="mt-1 text-sm font-medium text-white/65">
                        {professional.specialty}
                      </p>
                    ) : null}
                  </>
                ) : (
                  <>
                    <h1 className="text-xl font-black leading-tight tracking-tight text-white sm:text-2xl">
                      {heroTitle}
                    </h1>
                    <p className="mt-1 text-sm font-medium text-white/65">{businessName}</p>
                  </>
                )}

                <div className="mt-3 flex flex-wrap gap-2">
                  {location ? (
                    <DetailChip icon={MapPin}>
                      {locationCity ? `${location.name} · ${locationCity}` : location.name}
                    </DetailChip>
                  ) : null}
                  {service ? <DetailChip icon={BriefcaseBusiness}>{service.name}</DetailChip> : null}
                  {service && !service.isCampaignOnly ? (
                    <ServicePriceHighlight
                      variant="hero"
                      priceCents={service.priceCents}
                      isCampaignOnly={false}
                      showPrice={showServicePrice}
                    />
                  ) : null}
                  {preferredDate ? (
                    <DetailChip icon={CalendarDays}>
                      {lockPreferredDate ? 'Data fixa: ' : ''}
                      {formatCampaignDateOptionLabel(preferredDate)}
                    </DetailChip>
                  ) : null}
                </div>

                {service?.isCampaignOnly ? (
                  <ServicePriceHighlight
                    variant="hero"
                    priceCents={service.priceCents}
                    isCampaignOnly
                    showPrice={showServicePrice}
                  />
                ) : null}

                {professional ? (
                  <p className="mt-3 text-xs font-medium text-white/45">{businessName}</p>
                ) : null}
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-3 sm:gap-4">
              <ShareAvatar
                src={businessAvatarUrl}
                alt={businessName}
                fallbackLabel={businessName}
                layout={businessAvatarLayout}
                fit="contain"
                priority
              />
              <div className="min-w-0 flex-1">
                <h1 className="text-lg font-black leading-tight tracking-tight text-white sm:text-xl">
                  {businessName}
                </h1>
                <p className="mt-0.5 text-xs font-medium text-white/50 sm:text-sm">
                  Escolha o melhor horário para você
                </p>
              </div>
              <div className="ml-auto hidden shrink-0 items-center gap-1.5 rounded-full border border-white/12 bg-white/8 px-3 py-1.5 text-[11px] font-semibold text-white/60 sm:flex">
                <CalendarDays className="h-3 w-3" />
                Agendamento online
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
