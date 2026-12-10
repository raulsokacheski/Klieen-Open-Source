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
import {
  resolveServicePriceDisplay,
  type ServicePriceDisplay,
} from '@/lib/booking/service-price-display'

type Props = {
  slug: string
  share: PublicScheduleShareContext
}

function AvatarFallback({ label, large = false }: { label: string; large?: boolean }) {
  const initials = label
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()

  return (
    <span className={large ? 'text-2xl font-extrabold text-white sm:text-3xl' : 'text-base font-extrabold text-white sm:text-lg'}>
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
  size = 'compact',
}: {
  src: string | null | undefined
  alt: string
  fallbackLabel: string
  layout?: 'square' | 'horizontal'
  fit?: 'contain' | 'cover'
  priority?: boolean
  size?: 'compact' | 'campaign'
}) {
  const isHorizontal = layout === 'horizontal'
  const campaign = size === 'campaign'
  const frame = campaign
    ? isHorizontal
      ? 'h-16 w-[9.5rem] bg-white px-3 sm:h-[4.5rem] sm:w-44'
      : 'h-24 w-24 bg-white/10 ring-2 ring-white/30 sm:h-28 sm:w-28'
    : src
      ? isHorizontal
        ? 'h-12 max-w-[min(14.5rem,52vw)] bg-white px-3 py-1.5 sm:h-14 sm:max-w-[min(16.5rem,48vw)]'
        : 'h-14 w-14 bg-white p-1.5 sm:h-16 sm:w-16'
      : 'h-14 w-14 bg-white/10 sm:h-16 sm:w-16'

  return (
    <div
      className={[
        'relative flex shrink-0 items-center justify-center overflow-hidden rounded-2xl border-2 border-white/25 shadow-lg',
        frame,
      ].join(' ')}
    >
      {src ? (
        <PublicMediaImage
          src={src}
          alt={alt}
          width={isHorizontal ? 256 : campaign ? 224 : 64}
          height={isHorizontal ? 112 : campaign ? 224 : 64}
          className={
            fit === 'cover' && !isHorizontal
              ? 'h-full w-full object-cover'
              : 'max-h-full max-w-full object-contain'
          }
          priority={priority}
        />
      ) : (
        <AvatarFallback label={fallbackLabel} large={campaign} />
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

function sameVisibleName(a: string, b: string): boolean {
  return a.trim().toLocaleLowerCase('pt-BR') === b.trim().toLocaleLowerCase('pt-BR')
}

function CampaignPriceCard({
  price,
  className,
}: {
  price: Extract<ServicePriceDisplay, { visible: true }>
  className: string
}) {
  return (
    <div className={className}>
      <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#003d4f]/70">
        {price.lead ?? 'Valor'}
      </p>
      <p className="mt-1 text-2xl font-black tabular-nums leading-none tracking-tight text-[#003d4f]">
        {price.amount}
      </p>
    </div>
  )
}

function CampaignFact({
  icon: Icon,
  label,
  children,
  className = '',
}: {
  icon: typeof MapPin
  label: string
  children: ReactNode
  className?: string
}) {
  return (
    <div className={`flex min-w-0 gap-3 rounded-2xl bg-white/10 px-3.5 py-3 ring-1 ring-white/15 ${className}`}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-white/70" aria-hidden />
      <div className="min-w-0">
        <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-white/45">{label}</p>
        <div className="mt-1 text-sm font-semibold leading-snug text-white">{children}</div>
      </div>
    </div>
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
  const locationAddress = location?.address_line?.trim() || null
  const campaignPrice = resolveServicePriceDisplay({
    priceCents: service?.priceCents,
    isCampaignOnly: service?.isCampaignOnly,
    showPrice: showServicePrice,
  })
  const showBusinessName = !professional || !sameVisibleName(professional.name, businessName)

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
            <div className="pb-1">
              <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                <div className="flex min-w-0 items-center gap-4">
                  <ShareAvatar
                    src={heroImage}
                    alt={heroTitle}
                    fallbackLabel={heroFallback}
                    layout={heroLayout}
                    fit={heroFit}
                    priority
                    size="campaign"
                  />
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/50">
                      {professional ? 'Agendar com' : 'Agendamento'}
                    </p>
                    <h1 className="mt-1 text-2xl font-black leading-tight tracking-tight text-white sm:text-3xl">
                      {heroTitle}
                    </h1>
                    {professional?.specialty ? (
                      <p className="mt-1.5 text-sm leading-snug text-white/75">{professional.specialty}</p>
                    ) : null}
                    {showBusinessName ? (
                      <p className="mt-1 text-xs font-medium text-white/50">{businessName}</p>
                    ) : null}
                  </div>
                </div>
                {campaignPrice.visible ? (
                  <CampaignPriceCard
                    price={campaignPrice}
                    className="hidden shrink-0 rounded-2xl bg-white px-5 py-3.5 text-right shadow-sm md:block"
                  />
                ) : null}
              </div>

              <div className="mt-4 grid gap-2 sm:grid-cols-2">
                {location ? (
                  <CampaignFact icon={MapPin} label="Onde" className="sm:col-span-2">
                    <p>{location.name}</p>
                    {locationAddress || locationCity ? (
                      <p className="mt-0.5 font-medium text-white/75">
                        {locationAddress ?? locationCity}
                      </p>
                    ) : null}
                  </CampaignFact>
                ) : null}
                {service ? (
                  <CampaignFact icon={BriefcaseBusiness} label="Serviço">
                    {service.name}
                  </CampaignFact>
                ) : null}
                {preferredDate ? (
                  <CampaignFact icon={CalendarDays} label="Data">
                    {formatCampaignDateOptionLabel(preferredDate)}
                  </CampaignFact>
                ) : null}
              </div>

              {campaignPrice.visible ? (
                <CampaignPriceCard
                  price={campaignPrice}
                  className="mt-2 rounded-2xl bg-white px-4 py-3 md:hidden"
                />
              ) : null}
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
