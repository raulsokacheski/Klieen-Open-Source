import Link from 'next/link'
import { Menu, X } from 'lucide-react'

type NavItem = { href: string; label: string; isRoute?: boolean }

const LANDING_NAV_LINKS: NavItem[] = [
  { href: '#features', label: 'Produto' },
  { href: '#para-quem', label: 'Para quem é' },
  { href: '/planos', label: 'Planos', isRoute: true },
  { href: '#como-comecar', label: 'Como começar' },
]

const PLANS_PAGE_NAV_LINKS: NavItem[] = [
  { href: '/#features', label: 'Produto', isRoute: true },
  { href: '/planos', label: 'Planos', isRoute: true },
  { href: '/#como-comecar', label: 'Como começar', isRoute: true },
]

type LayerProps = {
  /** Exibe CTAs de visitante (login + criar conta) no drawer mobile. */
  showLoginLink?: boolean
  plansHref?: '/planos' | null
}

/** Botão sanduíche — fica dentro do header. */
export function MarketingMobileNavTrigger() {
  return (
    <a
      href="#marketing-mobile-nav"
      className="marketing-mobile-nav-trigger flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl text-on-surface-variant transition-colors hover:bg-surface-container-high hover:text-on-surface md:hidden"
      aria-label="Abrir menu"
    >
      <Menu className="h-6 w-6" aria-hidden />
    </a>
  )
}

/**
 * Anchors + overlay do menu — renderizar como filho direto da landing root,
 * FORA do header (backdrop-filter do .glass-nav cria containing block e limita fixed ao header).
 */
export function MarketingMobileNavLayer({ showLoginLink = false, plansHref = null }: LayerProps) {
  const navLinks = plansHref === '/planos' ? PLANS_PAGE_NAV_LINKS : LANDING_NAV_LINKS

  return (
    <div className="marketing-mobile-nav-layer md:hidden" aria-hidden="true">
      <span id="marketing-nav-anchor" className="sr-only" aria-hidden="true" />
      <span
        id="marketing-mobile-nav"
        className="pointer-events-none absolute top-0 left-0 h-px w-px overflow-hidden"
        aria-hidden="true"
      />

      <div className="marketing-mobile-nav-root">
        <a href="#marketing-nav-anchor" className="marketing-mobile-nav-backdrop" aria-label="Fechar menu" tabIndex={-1} />

        <div
          className="marketing-mobile-nav-drawer"
          role="dialog"
          aria-modal="true"
          aria-label="Navegação"
        >
          <div className="flex h-14 shrink-0 items-center justify-between border-b border-outline-variant/40 px-3">
            <span className="text-sm font-bold text-on-surface">Navegação</span>
            <a
              href="#marketing-nav-anchor"
              className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl text-on-surface-variant hover:bg-surface-container-high"
              aria-label="Fechar menu"
            >
              <X className="h-5 w-5" aria-hidden />
            </a>
          </div>

          <nav className="min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain p-3">
            {navLinks.map((item) =>
              item.isRoute ? (
                <Link
                  key={item.label}
                  href={item.href}
                  className="block rounded-xl px-3 py-3 text-sm font-semibold text-on-surface-variant transition-colors hover:bg-surface-container hover:text-on-surface cursor-pointer"
                >
                  {item.label}
                </Link>
              ) : (
                <a
                  key={item.label}
                  href={item.href}
                  className="block rounded-xl px-3 py-3 text-sm font-semibold text-on-surface-variant transition-colors hover:bg-surface-container hover:text-on-surface cursor-pointer"
                >
                  {item.label}
                </a>
              ),
            )}

            {showLoginLink ? (
              <>
                <Link
                  href="/login"
                  className="mt-4 flex w-full cursor-pointer items-center justify-center rounded-xl border border-outline-variant/40 bg-surface-container px-4 py-3 text-sm font-bold text-on-surface hover:bg-surface-container-high"
                >
                  Fazer login
                </Link>
                <Link
                  href="/register"
                  className="mt-2 flex w-full cursor-pointer items-center justify-center rounded-xl gradient-primary px-4 py-3 text-sm font-bold text-on-primary hover:brightness-105"
                >
                  Criar conta grátis
                </Link>
              </>
            ) : null}
          </nav>
        </div>
      </div>
    </div>
  )
}

/** @deprecated Use MarketingMobileNavTrigger + MarketingMobileNavLayer separados na árvore. */
export function MarketingHeaderMobileMenu(props: LayerProps) {
  return (
    <>
      <MarketingMobileNavLayer {...props} />
      <MarketingMobileNavTrigger />
    </>
  )
}
