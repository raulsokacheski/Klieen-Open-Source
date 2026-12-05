import Image from 'next/image'
import Link from 'next/link'
import {
  Phone,
  Mail,
  MessageCircle,
  Globe,
  Instagram,
  Facebook,
  CalendarCheck,
  MapPin,
} from 'lucide-react'
import { formatPhone } from './lib'

type Business = {
  name: string
  description: string | null
  phone: string | null
  whatsapp: string | null
  email: string | null
  banner_url: string | null
  avatar_url: string | null
  website: string | null
  instagram: string | null
  facebook: string | null
  specialty: string | null
}

interface Props {
  slug: string
  business: Business
  credentialsLine: string | null
  whatsappUrl: string | null
  phoneUrl: string | null
  instagramUrl: string | null
  facebookUrl: string | null
  isOpenToday: boolean
  isOpenNow: boolean
  openStatusHint: string | null
  hasAddress: boolean
  addressParts: string[]
}

export function AgendaHero({
  slug,
  business,
  credentialsLine,
  whatsappUrl,
  phoneUrl,
  instagramUrl,
  facebookUrl,
  isOpenToday,
  isOpenNow,
  openStatusHint,
  hasAddress,
  addressParts,
}: Props) {
  const subtitle = credentialsLine ?? business.specialty ?? 'Clínica de Optometria'

  return (
    <>
      {/* Banner */}
      <div className="relative h-52 w-full overflow-hidden sm:h-72">
        {business.banner_url ? (
          <Image
            src={business.banner_url}
            alt=""
            fill
            className="object-cover"
            unoptimized
            priority
          />
        ) : (
          <div
            className="h-full w-full"
            style={{ background: 'linear-gradient(135deg, #003844 0%, #13677b 60%, #18697d 100%)' }}
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-background" />
      </div>

      {/* Profile card */}
      <div className="relative z-10 mx-auto -mt-24 w-full max-w-3xl px-4 sm:px-6">
        <div className="flex flex-col items-center rounded-[28px] border border-outline-variant/40 bg-surface-container-lowest px-6 py-8 text-center shadow-ambient sm:px-10">
          <div className="relative">
            <div className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-full bg-surface-container-high text-2xl font-extrabold text-primary ring-4 ring-surface-container-lowest">
              {business.avatar_url ? (
                <Image
                  src={business.avatar_url}
                  alt={business.name}
                  width={96}
                  height={96}
                  className="h-full w-full object-cover"
                  unoptimized
                />
              ) : (
                business.name.slice(0, 2).toUpperCase()
              )}
            </div>
            {isOpenNow && (
              <span className="absolute bottom-1 right-1 h-5 w-5 rounded-full border-[3px] border-surface-container-lowest bg-emerald-500" />
            )}
          </div>

          <h1 className="mt-5 text-2xl font-extrabold tracking-tight text-on-surface sm:text-3xl">
            {business.name}
          </h1>
          <p className="mt-1.5 text-base font-medium text-on-surface-variant">{subtitle}</p>

          <div className="mt-3">
            <StatusBadge isOpenNow={isOpenNow} isOpenToday={isOpenToday} hint={openStatusHint} />
          </div>

          {business.description && (
            <p className="mt-4 max-w-xl text-sm leading-relaxed text-on-surface-variant">
              {business.description}
            </p>
          )}

          {hasAddress && (
            <p className="mt-4 flex items-center gap-1.5 text-xs text-outline">
              <MapPin className="h-3.5 w-3.5 shrink-0" />
              {addressParts.slice(0, 2).join(' · ')}
            </p>
          )}

          {/* Contact chips */}
          <div className="mt-5 flex flex-wrap justify-center gap-2.5">
            {phoneUrl && business.phone && (
              <ContactChip href={phoneUrl} icon={<Phone className="h-4 w-4 text-secondary" />}>
                {formatPhone(business.phone)}
              </ContactChip>
            )}
            {whatsappUrl && (
              <ContactChip
                href={whatsappUrl}
                external
                icon={<MessageCircle className="h-4 w-4 text-[#25D366]" />}
              >
                WhatsApp
              </ContactChip>
            )}
            {business.email && (
              <ContactChip href={`mailto:${business.email}`} icon={<Mail className="h-4 w-4 text-secondary" />}>
                E-mail
              </ContactChip>
            )}
            {instagramUrl && (
              <ContactChip href={instagramUrl} external icon={<Instagram className="h-4 w-4 text-[#E1306C]" />}>
                Instagram
              </ContactChip>
            )}
            {facebookUrl && (
              <ContactChip href={facebookUrl} external icon={<Facebook className="h-4 w-4 text-[#1877F2]" />}>
                Facebook
              </ContactChip>
            )}
            {business.website && (
              <ContactChip href={business.website} external icon={<Globe className="h-4 w-4 text-secondary" />}>
                Site
              </ContactChip>
            )}
          </div>
        </div>

        {/* Primary CTA */}
        <div className="mt-6 flex flex-col items-center">
          <Link
            href={`/${slug}/schedule`}
            className="group flex w-full max-w-md items-center justify-center gap-3 rounded-[20px] gradient-primary px-6 py-5 text-on-primary shadow-ambient transition-transform hover:scale-[1.01] active:scale-[0.99]"
          >
            <CalendarCheck className="h-5 w-5" />
            <span className="text-lg font-extrabold">Agendar agora</span>
          </Link>
          <p className="mt-3 text-sm text-on-surface-variant">
            Escolha o melhor horário, 100% online
          </p>
        </div>
      </div>
    </>
  )
}

function StatusBadge({
  isOpenNow,
  isOpenToday,
  hint,
}: {
  isOpenNow: boolean
  isOpenToday: boolean
  hint: string | null
}) {
  if (isOpenNow) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-900/25 dark:text-emerald-300 dark:ring-emerald-800/40">
        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
        Aberto agora
        {hint && <span className="font-medium opacity-75">· {hint}</span>}
      </span>
    )
  }
  if (isOpenToday) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/8 px-3 py-1.5 text-xs font-bold text-primary">
        <span className="h-1.5 w-1.5 rounded-full bg-primary" />
        Aberto hoje
        {hint && <span className="font-medium opacity-75">· {hint}</span>}
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-surface-container-low px-3 py-1.5 text-xs font-semibold text-on-surface-variant">
      <span className="h-1.5 w-1.5 rounded-full bg-outline" />
      Fechado{hint && <span className="opacity-75"> · {hint}</span>}
    </span>
  )
}

function ContactChip({
  href,
  children,
  icon,
  external,
}: {
  href: string
  children: React.ReactNode
  icon: React.ReactNode
  external?: boolean
}) {
  return (
    <a
      href={href}
      {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
      className="inline-flex items-center gap-2 rounded-full bg-surface-container-low px-4 py-2 text-sm font-medium text-on-surface-variant transition-all hover:bg-surface-container-high active:scale-95"
    >
      {icon}
      {children}
    </a>
  )
}
