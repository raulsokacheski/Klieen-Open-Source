import Link from 'next/link'

export const KLIEEN_LOGO_WORDMARK_SRC = '/brand/logo-klieen.svg'
export const KLIEEN_LOGO_ICON_SRC = '/brand/icon-klieen.svg'

export const KLIEEN_HOME_PROFESSIONAL = '/p/dashboard/home'
export const KLIEEN_HOME_BUSINESS = '/b/dashboard/home'

/** Destino do logo conforme a área autenticada (P, B, settings, cliente). */
export function resolveKlieenLogoHomeHref(pathname: string): string {
  if (pathname.startsWith('/p/dashboard')) return KLIEEN_HOME_PROFESSIONAL
  if (pathname.startsWith('/b/dashboard') || pathname.startsWith('/settings')) {
    return KLIEEN_HOME_BUSINESS
  }
  if (pathname === '/home' || pathname.startsWith('/home/')) return '/home'
  return '/'
}

type BaseProps = {
  className?: string
  /** Prioriza carregamento (ex.: acima da dobra). */
  priority?: boolean
}

type WordmarkProps = BaseProps & {
  variant?: 'wordmark'
}

type IconProps = BaseProps & {
  variant: 'icon'
}

export type KlieenLogoProps = WordmarkProps | IconProps

/** Marca KLIEEN: logo horizontal com tagline ou ícone quadrado. */
export function KlieenLogo(props: KlieenLogoProps) {
  const { className, priority } = props
  const variant = props.variant ?? 'wordmark'

  if (variant === 'icon') {
    return (
      <img
        src={KLIEEN_LOGO_ICON_SRC}
        alt=""
        width={32}
        height={32}
        className={className}
        decoding={priority ? 'sync' : 'async'}
        fetchPriority={priority ? 'high' : 'auto'}
        aria-hidden
      />
    )
  }

  return (
    <img
      src={KLIEEN_LOGO_WORDMARK_SRC}
      alt="KLIEEN — SIMPLIFIQUE. AGENDE."
      width={220}
      height={144}
      className={className}
      decoding={priority ? 'sync' : 'async'}
      fetchPriority={priority ? 'high' : 'auto'}
    />
  )
}

type KlieenLogoLinkProps = KlieenLogoProps & {
  href?: string
  linkClassName?: string
}

/** Logo com link para a home (padrão). */
export function KlieenLogoLink({ href = '/', linkClassName, ...logoProps }: KlieenLogoLinkProps) {
  return (
    <Link href={href} className={`inline-flex cursor-pointer items-center ${linkClassName ?? ''}`}>
      <KlieenLogo {...logoProps} />
    </Link>
  )
}
