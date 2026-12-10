import type { Metadata } from 'next'
import { formatCampaignDateOptionLabel } from '@/lib/booking/selectable-booking-days'
import {
  formatServicePricePhrase,
  resolveServicePriceDisplay,
} from '@/lib/booking/service-price-display'
import type { ValidatedSchedulePrefill } from '@/lib/booking/validate-schedule-prefill'
import { getMetadataBase } from '@/lib/site-url'
import type { LandingLogoLayout } from '@/lib/landing-types'
import { normalizeLogoLayout } from '@/lib/logo-layout'

export type PublicScheduleShareEntity = {
  id: string
  name: string
}

export type PublicScheduleShareProfessional = PublicScheduleShareEntity & {
  avatar_url: string | null
  specialty: string | null
}

export type PublicScheduleShareLocation = PublicScheduleShareEntity & {
  address_city: string | null
  address_state: string | null
  /** Logradouro, bairro e cidade, sem CEP. Ausente no preview de compartilhamento. */
  address_line?: string | null
}

export type PublicScheduleShareService = PublicScheduleShareEntity & {
  priceCents: number | null
  isCampaignOnly: boolean
}

export type PublicScheduleShareContext = {
  businessName: string
  businessAvatarUrl: string | null
  businessAvatarLayout: LandingLogoLayout
  professional: PublicScheduleShareProfessional | null
  location: PublicScheduleShareLocation | null
  service: PublicScheduleShareService | null
  preferredDate: string | null
  lockPreferredDate: boolean
  /** `false` quando o link traz `preco=0`. */
  showServicePrice: boolean
  isCampaignLink: boolean
}

function absoluteMediaUrl(url: string | null | undefined): string | undefined {
  if (!url?.trim()) return undefined
  const trimmed = url.trim()
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) return trimmed
  const base = getMetadataBase().origin
  return `${base}${trimmed.startsWith('/') ? trimmed : `/${trimmed}`}`
}

export function isPublicScheduleCampaignLink(
  prefill: Pick<
    ValidatedSchedulePrefill,
    'professionalId' | 'locationId' | 'serviceId' | 'preferredDate'
  >,
): boolean {
  return !!(
    prefill.professionalId ||
    prefill.locationId ||
    prefill.serviceId ||
    prefill.preferredDate
  )
}

export function buildPublicScheduleShareContext(input: {
  business: { name: string; avatar_url: string | null; avatar_layout?: string | null }
  schedulePrefill: ValidatedSchedulePrefill
  professionals: PublicScheduleShareProfessional[]
  locations: PublicScheduleShareLocation[]
  services: Array<
    PublicScheduleShareEntity & {
      price_cents?: number | null
      is_campaign_only?: boolean
    }
  >
}): PublicScheduleShareContext {
  const { schedulePrefill: prefill } = input
  const matchedService = prefill.serviceId
    ? input.services.find((s) => s.id === prefill.serviceId) ?? null
    : null

  return {
    businessName: input.business.name,
    businessAvatarUrl: input.business.avatar_url,
    businessAvatarLayout: normalizeLogoLayout(input.business.avatar_layout),
    professional: prefill.professionalId
      ? input.professionals.find((p) => p.id === prefill.professionalId) ?? null
      : null,
    location: prefill.locationId
      ? (() => {
          const matched = input.locations.find((l) => l.id === prefill.locationId)
          if (!matched) return null
          return {
            id: matched.id,
            name: matched.name,
            address_city: matched.address_city,
            address_state: matched.address_state,
            address_line: matched.address_line ?? null,
          }
        })()
      : null,
    service: matchedService
      ? {
          id: matchedService.id,
          name: matchedService.name,
          priceCents: matchedService.price_cents ?? null,
          isCampaignOnly: matchedService.is_campaign_only === true,
        }
      : null,
    preferredDate: prefill.preferredDate ?? null,
    lockPreferredDate: prefill.lockPreferredDate ?? false,
    showServicePrice: prefill.showServicePrice !== false,
    isCampaignLink: isPublicScheduleCampaignLink(prefill),
  }
}

export function formatPublicScheduleShareDescription(ctx: PublicScheduleShareContext): string {
  const parts: string[] = []

  if (ctx.professional?.specialty) {
    parts.push(ctx.professional.specialty)
  }
  if (ctx.service?.name) {
    parts.push(ctx.service.name)
  }
  if (ctx.service && ctx.showServicePrice) {
    const phrase = formatServicePricePhrase(
      resolveServicePriceDisplay({
        priceCents: ctx.service.priceCents,
        isCampaignOnly: ctx.service.isCampaignOnly,
        showPrice: true,
      }),
    )
    if (phrase) parts.push(phrase)
  }
  if (ctx.location?.name) {
    const city =
      ctx.location.address_city && ctx.location.address_state
        ? `${ctx.location.address_city}/${ctx.location.address_state}`
        : ctx.location.address_city ?? ctx.location.address_state ?? null
    parts.push(city ? `${ctx.location.name} · ${city}` : ctx.location.name)
  }
  if (ctx.preferredDate) {
    const dateLabel = formatCampaignDateOptionLabel(ctx.preferredDate)
    parts.push(ctx.lockPreferredDate ? `Data fixa: ${dateLabel}` : dateLabel)
  }

  if (parts.length === 0) {
    return `Agende online com ${ctx.businessName}. Rápido, simples e sem ligação.`
  }

  return `Agende com ${ctx.businessName}. ${parts.join(' · ')}`
}

export function formatPublicScheduleShareTitle(ctx: PublicScheduleShareContext): string {
  if (ctx.professional?.name) {
    return `Agendar com ${ctx.professional.name} — ${ctx.businessName}`
  }
  if (ctx.service?.name) {
    return `${ctx.service.name} — ${ctx.businessName}`
  }
  return `Agendar horário — ${ctx.businessName}`
}

export function resolvePublicScheduleShareImage(ctx: PublicScheduleShareContext): string | undefined {
  return (
    absoluteMediaUrl(ctx.professional?.avatar_url) ??
    absoluteMediaUrl(ctx.businessAvatarUrl) ??
    undefined
  )
}

export function buildPublicSchedulePageMetadata(
  slug: string,
  ctx: PublicScheduleShareContext,
  rawSearchParams?: Record<string, string | string[] | undefined>,
): Metadata {
  const title = formatPublicScheduleShareTitle(ctx)
  const description = formatPublicScheduleShareDescription(ctx)
  const image = resolvePublicScheduleShareImage(ctx)

  const qs = new URLSearchParams()
  if (rawSearchParams) {
    for (const [key, value] of Object.entries(rawSearchParams)) {
      if (typeof value === 'string' && value.trim()) qs.set(key, value.trim())
      else if (Array.isArray(value) && value[0]?.trim()) qs.set(key, value[0].trim())
    }
  }
  const path = `/${slug}/schedule${qs.toString() ? `?${qs.toString()}` : ''}`

  return {
    title,
    description,
    openGraph: {
      type: 'website',
      locale: 'pt_BR',
      url: path,
      siteName: 'KLIEEN',
      title,
      description,
      ...(image ? { images: [{ url: image, alt: title }] } : {}),
    },
    twitter: {
      card: image ? 'summary_large_image' : 'summary',
      title,
      description,
      ...(image ? { images: [image] } : {}),
    },
  }
}

