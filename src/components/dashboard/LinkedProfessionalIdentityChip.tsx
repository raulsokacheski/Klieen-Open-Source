import Image from 'next/image'

export type LinkedProfessionalIdentity = {
  name: string
  specialty?: string | null
  avatarUrl: string | null
}

function getInitials(name: string) {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase()
}

function ProfessionalPhoto({
  professional,
  sizeClass,
}: {
  professional: LinkedProfessionalIdentity
  sizeClass: string
}) {
  return (
    <div
      className={`${sizeClass} shrink-0 overflow-hidden rounded-full bg-primary/10 ring-2 ring-primary/20 dark:bg-primary/15 dark:ring-primary/30`}
    >
      {professional.avatarUrl ? (
        <Image
          src={professional.avatarUrl}
          alt={professional.name}
          width={64}
          height={64}
          className="h-full w-full object-cover"
          unoptimized
        />
      ) : (
        <span className="flex h-full w-full items-center justify-center text-[10px] font-bold text-primary sm:text-xs">
          {getInitials(professional.name)}
        </span>
      )}
    </div>
  )
}

/** Identidade do profissional vinculado (convidado) — foto + nome no header/sidebar. */
export function LinkedProfessionalIdentityChip({
  professional,
  compact = false,
  /** No mobile do topbar: só avatar (nome já está no hero / drawer). */
  avatarOnly = false,
}: {
  professional: LinkedProfessionalIdentity
  compact?: boolean
  avatarOnly?: boolean
}) {
  if (avatarOnly) {
    return (
      <div className="shrink-0" title={professional.name}>
        <ProfessionalPhoto professional={professional} sizeClass="h-8 w-8" />
        <span className="sr-only">{professional.name}</span>
      </div>
    )
  }

  if (compact) {
    return (
      <div className="flex min-w-0 max-w-[120px] items-center gap-2 sm:max-w-[160px]" title={professional.name}>
        <ProfessionalPhoto professional={professional} sizeClass="h-8 w-8" />
        <p className="min-w-0 truncate text-xs font-semibold leading-tight text-on-surface">
          {professional.name}
        </p>
      </div>
    )
  }

  return (
    <div
      className="flex h-9 max-w-[220px] shrink-0 items-center gap-2 rounded-full border border-primary/20 bg-primary-fixed/10 px-2 py-1 lg:max-w-[260px]"
      title={professional.name}
    >
      <ProfessionalPhoto professional={professional} sizeClass="h-7 w-7" />
      <div className="min-w-0">
        <p className="truncate text-xs font-semibold text-on-surface">{professional.name}</p>
        {professional.specialty ? (
          <p className="truncate text-[10px] leading-tight text-on-surface-variant">{professional.specialty}</p>
        ) : null}
      </div>
    </div>
  )
}
