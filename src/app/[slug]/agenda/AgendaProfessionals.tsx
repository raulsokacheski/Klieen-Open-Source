import Image from 'next/image'
import Link from 'next/link'
import { UserRound, ArrowRight } from 'lucide-react'
import { buildPublicSchedulePath } from '@/lib/booking/public-schedule-url'
import { buildScheduleSlugRegistry } from '@/lib/booking/public-schedule-slug'
import { normalizePracticeAreas, professionalOneLineLabel } from '@/lib/professional-display'
import { publicDescriptionToParagraphs } from '@/lib/public-description-paragraphs'

export type AgendaProfessional = {
  id: string
  name: string
  profession: string | null
  practice_areas: unknown
  specialty: string | null
  avatar_url: string | null
  public_description: string | null
}

interface Props {
  slug: string
  professionals: AgendaProfessional[]
}

export function AgendaProfessionals({ slug, professionals }: Props) {
  if (professionals.length === 0) return null

  const slugRegistry = buildScheduleSlugRegistry({
    professionals: professionals.map((p) => ({ id: p.id, name: p.name })),
  })

  return (
    <section className="space-y-4">
      <h2 className="px-1 text-xl font-extrabold tracking-tight text-on-surface">
        Nossos profissionais
      </h2>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {professionals.map((professional) => {
          const roleLine = professionalOneLineLabel(
            professional.profession,
            normalizePracticeAreas(professional.practice_areas),
            professional.specialty,
          )
          const paragraphs = publicDescriptionToParagraphs(professional.public_description ?? '')
          const summary = paragraphs[0] ?? professional.specialty?.trim() ?? null
          const initials = professional.name
            .split(/\s+/)
            .filter(Boolean)
            .slice(0, 2)
            .map((part) => part[0] ?? '')
            .join('')
            .toUpperCase()

          return (
            <Link
              key={professional.id}
              href={buildPublicSchedulePath(slug, { professionalId: professional.id }, slugRegistry)}
              className="group flex items-center gap-4 rounded-[20px] border border-transparent bg-surface-container-lowest p-4 shadow-ambient transition-all hover:border-primary/40 active:scale-[0.99] sm:p-5"
            >
              <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-surface-container-high text-lg font-bold text-primary">
                {professional.avatar_url ? (
                  <Image
                    src={professional.avatar_url}
                    alt={professional.name}
                    width={80}
                    height={80}
                    className="h-full w-full object-cover"
                    unoptimized
                  />
                ) : (
                  initials || <UserRound className="h-8 w-8" />
                )}
              </div>

              <div className="min-w-0 flex-1">
                <h3 className="truncate text-base font-bold text-on-surface group-hover:text-primary">
                  {professional.name}
                </h3>
                {roleLine && (
                  <p className="truncate text-sm font-semibold text-secondary">{roleLine}</p>
                )}
                {summary && (
                  <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-on-surface-variant">
                    {summary}
                  </p>
                )}
              </div>

              <ArrowRight className="h-5 w-5 shrink-0 text-outline transition-transform group-hover:translate-x-1 group-hover:text-primary" />
            </Link>
          )
        })}
      </div>
    </section>
  )
}
