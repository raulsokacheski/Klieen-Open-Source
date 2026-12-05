import Image from 'next/image'
import Link from 'next/link'
import { buildPublicSchedulePath } from '@/lib/booking/public-schedule-url'
import { buildScheduleSlugRegistry } from '@/lib/booking/public-schedule-slug'
import {
  ArrowRight,
  CalendarDays,
  Facebook,
  Instagram,
  Linkedin,
  UserCircle2,
  type LucideIcon,
} from 'lucide-react'
import { publicDescriptionToParagraphs } from '@/lib/public-description-paragraphs'
import {
  buildFacebookUrl,
  buildInstagramUrl,
  buildLinkedinUrl,
} from '@/lib/social-links'
import { landingCardsGridClass } from '@/lib/landing-cards-grid'
import { landingDisplayImageUrl } from '@/lib/safeMediaUrl'

type LandingProfessional = {
  id: string
  name: string
  specialty: string | null
  avatar_url: string | null
  public_description: string | null
  instagram: string | null
  facebook: string | null
  linkedin: string | null
}

interface Props {
  slug: string
  professionals: LandingProfessional[]
  texts?: {
    kicker: string | null
    title: string | null
    subtitle: string | null
  }
  uiTexts: {
    btn_instagram: string
    btn_facebook: string
    btn_linkedin: string
    professionals_cta_label: string
  }
}

type SocialLink = {
  key: string
  label: string
  href: string
  icon: LucideIcon
}

export function LandingProfessionals({ slug, professionals, texts, uiTexts }: Props) {
  if (professionals.length === 0) return null

  const kicker = texts?.kicker?.trim() ?? ''
  const title = texts?.title?.trim() ?? ''
  const subtitle = texts?.subtitle?.trim() ?? ''
  const scheduleLabel = uiTexts.professionals_cta_label.trim()
  const professionalSlugRegistry = buildScheduleSlugRegistry({
    professionals: professionals.map((p) => ({ id: p.id, name: p.name })),
  })

  return (
    <section
      className="lp-section"
      id="profissionais"
      data-section-key="profissionais"
      style={{ background: 'color-mix(in srgb, var(--lp-primary) 4%, var(--lp-surface))' }}
    >
      <div className="lp-container">
        <div className="mx-auto mb-10 max-w-2xl text-center">
          {kicker ? <span className="lp-kicker">{kicker}</span> : null}
          {title ? <h2 className="lp-title">{title}</h2> : null}
          {subtitle ? <p className="lp-subtitle mx-auto">{subtitle}</p> : null}
        </div>

        <div
          className={landingCardsGridClass(
            professionals.length,
            'grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3',
            {
              oneMax: 'max-w-lg',
              twoMax: 'max-w-4xl',
              threeMax: 'max-w-6xl',
              flexCenter: 'lp-cards-grid--professionals',
            },
          )}
        >
          {professionals.map((professional) => {
            const avatarUrl = landingDisplayImageUrl(professional.avatar_url)
            const paragraphs = publicDescriptionToParagraphs(professional.public_description ?? '')
            const summary = paragraphs[0]?.trim() || null
            const socialLinks = [
              {
                key: 'instagram',
                label: uiTexts.btn_instagram.trim(),
                href: buildInstagramUrl(professional.instagram),
                icon: Instagram,
              },
              {
                key: 'facebook',
                label: uiTexts.btn_facebook.trim(),
                href: buildFacebookUrl(professional.facebook),
                icon: Facebook,
              },
              {
                key: 'linkedin',
                label: uiTexts.btn_linkedin.trim(),
                href: buildLinkedinUrl(professional.linkedin),
                icon: Linkedin,
              },
            ].filter((item): item is SocialLink => Boolean(item.href && item.label))

            const initials = professional.name
              .split(/\s+/)
              .filter(Boolean)
              .slice(0, 2)
              .map((part) => part[0] ?? '')
              .join('')
              .toUpperCase()

            return (
              <article key={professional.id} className="lp-card lp-prof-card flex h-full flex-col overflow-hidden">
                <div className="lp-prof-card-header relative px-6 pb-4 pt-8 text-center">
                  <div
                    className="relative mx-auto mb-4 h-28 w-28 overflow-hidden rounded-[1.35rem] bg-[color-mix(in_srgb,var(--lp-primary)_12%,transparent)] ring-[3px] ring-[var(--lp-surface-alt)]"
                    style={{
                      boxShadow:
                        '0 12px 40px -12px color-mix(in srgb, var(--lp-primary) 40%, transparent)',
                    }}
                  >
                    {avatarUrl ? (
                      <Image
                        src={avatarUrl}
                        alt={professional.name}
                        fill
                        className="object-cover"
                        unoptimized
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-[color-mix(in_srgb,var(--lp-primary)_16%,transparent)] text-2xl font-bold text-[var(--lp-primary)]">
                        {initials || <UserCircle2 className="h-10 w-10" aria-hidden />}
                      </div>
                    )}
                  </div>

                  <h3 className="lp-display text-2xl font-semibold leading-tight">
                    {professional.name}
                  </h3>
                  {professional.specialty ? (
                    <p className="mx-auto mt-2 max-w-[18rem] text-sm font-medium leading-relaxed text-[var(--lp-muted)]">
                      {professional.specialty}
                    </p>
                  ) : null}
                </div>

                <div className="flex flex-1 flex-col px-6 pb-6">
                  {summary ? (
                    <p className="line-clamp-4 text-center text-sm leading-7 text-[var(--lp-muted)]">
                      {summary}
                    </p>
                  ) : null}

                  {socialLinks.length > 0 ? (
                    <div className="mt-5 flex flex-wrap justify-center gap-2">
                      {socialLinks.map((item) => {
                        const Icon = item.icon
                        return (
                          <a
                            key={item.key}
                            href={item.href}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-2 rounded-full border border-[color-mix(in_srgb,var(--lp-on-surface)_12%,transparent)] px-3 py-2 text-xs font-semibold text-[var(--lp-on-surface)] transition-colors hover:bg-[color-mix(in_srgb,var(--lp-on-surface)_6%,transparent)]"
                          >
                            <Icon className="h-3.5 w-3.5" aria-hidden />
                            {item.label}
                          </a>
                        )
                      })}
                    </div>
                  ) : null}

                  {scheduleLabel ? (
                    <div className="mt-auto pt-6">
                      <Link
                        href={buildPublicSchedulePath(
                          slug,
                          { professionalId: professional.id },
                          professionalSlugRegistry,
                        )}
                        className="lp-btn lp-btn-primary w-full justify-center"
                      >
                        <CalendarDays className="h-4 w-4" />
                        {scheduleLabel}
                        <ArrowRight className="h-4 w-4" />
                      </Link>
                    </div>
                  ) : null}
                </div>
              </article>
            )
          })}
        </div>
      </div>
    </section>
  )
}
