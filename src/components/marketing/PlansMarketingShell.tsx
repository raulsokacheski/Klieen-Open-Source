import Link from 'next/link'
import { KlieenLogo } from '@/components/brand/KlieenLogo'
import { KlieenCompanyFooter } from '@/components/legal/KlieenCompanyFooter'
import { LandingTopbarActions } from '@/components/LandingTopbarActions'
import { MarketingMobileNavLayer, MarketingMobileNavTrigger } from '@/components/MarketingHeaderMobileMenu'
import type { BusinessOption } from '@/components/AccountSelector'

type NavUser = {
  email: string
  name: string
} | null

type Props = {
  children: React.ReactNode
  navUser?: NavUser
  businesses?: BusinessOption[]
  currentBusinessId?: string
  showAdminPanel?: boolean
}

export function PlansMarketingShell({
  children,
  navUser = null,
  businesses = [],
  currentBusinessId,
  showAdminPanel = false,
}: Props) {
  const isLoggedIn = Boolean(navUser)

  return (
    <div className="h-[100dvh] min-h-[100dvh] w-full min-w-0 overflow-x-hidden overflow-y-auto overscroll-y-contain bg-background text-foreground [-webkit-overflow-scrolling:touch]">
      <MarketingMobileNavLayer showLoginLink={!isLoggedIn} plansHref="/planos" />
      <header className="sticky top-0 z-50 border-b border-outline-variant/40 glass-nav pt-[env(safe-area-inset-top,0px)]">
        <div className="mx-auto flex h-14 min-h-14 w-full max-w-7xl items-center justify-between gap-2 px-4 sm:h-16 sm:gap-3 sm:px-6">
          <Link href="/" className="flex min-w-0 cursor-pointer items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-outline-variant/30 bg-surface-container-low">
              <KlieenLogo variant="icon" className="h-7 w-7" priority />
            </div>
            <span className="text-base font-extrabold tracking-tight text-on-surface">KLIEEN</span>
          </Link>

          <nav className="hidden flex-1 justify-center gap-6 text-sm font-medium text-on-surface-variant md:flex">
            <Link href="/#features" className="cursor-pointer transition-colors hover:text-on-surface">
              Produto
            </Link>
            <Link href="/planos" className="cursor-pointer font-semibold text-on-surface">
              Planos
            </Link>
            <Link href="/#como-comecar" className="cursor-pointer transition-colors hover:text-on-surface">
              Como começar
            </Link>
          </nav>

          <div className="flex shrink-0 items-center gap-2">
            <MarketingMobileNavTrigger />
            <LandingTopbarActions
              user={navUser}
              businesses={businesses}
              currentBusinessId={currentBusinessId}
              showAdminPanel={showAdminPanel}
            />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-14">{children}</main>

      <footer className="border-t border-outline-variant/40 bg-surface-container-low px-4 py-8 pb-[calc(2rem+env(safe-area-inset-bottom,0px))] sm:px-6">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 text-center sm:flex-row sm:text-left">
          <KlieenCompanyFooter
            copyrightSuffix="Valores mensais, sujeitos a alteração."
            copyrightClassName="text-xs text-outline"
            developerClassName="mt-1 text-[11px] text-outline/80"
          />
          <div className="flex flex-wrap items-center justify-center gap-4 text-xs text-on-surface-variant">
            <Link href="/" className="cursor-pointer transition-colors hover:text-on-surface">
              Início
            </Link>
            <Link href="/ajuda" className="cursor-pointer transition-colors hover:text-on-surface">
              Central de ajuda
            </Link>
            <Link href="/politica-de-privacidade" className="cursor-pointer transition-colors hover:text-on-surface">
              Privacidade
            </Link>
          </div>
        </div>
      </footer>
    </div>
  )
}
