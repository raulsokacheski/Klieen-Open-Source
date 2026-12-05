import Link from 'next/link'
import { ExternalLink, CircleHelp } from 'lucide-react'
import { KlieenLogo, KLIEEN_HOME_BUSINESS } from '@/components/brand/KlieenLogo'
import packageJson from '../../../package.json'
import type { LocationNavSummary } from '@/lib/actions/locations'
import type { ProfessionalNavSummary } from '@/lib/actions/professionals'
import type { ProntuarioSchemaNavSummary } from '@/lib/actions/prontuario'
import { BDashboardSidebarNav } from './BDashboardSidebarNav'
import { SidebarCompactToggle } from '@/app/(dashboard)/SidebarCompactToggle'
import type { PublicPageTemplate } from '@/lib/actions/business'
import { BProfessionalPanelGateLink } from '@/components/dashboard/b-setup-wizard/BProfessionalPanelGateLink'
import { SidebarPlanBadge } from '@/components/plans/SidebarPlanBadge'
import type { PlanSlug, PlanFeatures } from '@/lib/plans/types'
import type { SecretariadoPermissions } from '@/lib/secretariado/permissions'

type Props = {
  businessSlug: string
  publicPageTemplate: PublicPageTemplate
  /** Trava global (admin): quando false, oculta a edição da Agenda no menu. */
  simplifiedPublicPageEnabled?: boolean
  showCompactToggle: boolean
  locationsNav: LocationNavSummary[]
  professionalsNav: ProfessionalNavSummary[]
  recordsNav: ProntuarioSchemaNavSummary[]
  setupPendingCount?: number
  planName?: string | null
  planSlug?: PlanSlug | null
  planFeatures?: PlanFeatures
  secretariadoPermissions?: SecretariadoPermissions | null
  isSecretariadoMode?: boolean
  unreadChangelog?: boolean
  /** Drawer mobile — oculta cabeçalho duplicado da sidebar desktop. */
  embeddedInDrawer?: boolean
}

export function BusinessDashboardSidebarPanel({
  businessSlug,
  publicPageTemplate,
  simplifiedPublicPageEnabled = true,
  showCompactToggle,
  locationsNav,
  professionalsNav,
  recordsNav,
  setupPendingCount = 0,
  planName = null,
  planSlug = null,
  planFeatures,
  secretariadoPermissions = null,
  isSecretariadoMode = false,
  unreadChangelog = false,
  embeddedInDrawer = false,
}: Props) {
  return (
    <>
      {!embeddedInDrawer ? (
        <>
      <div className="sidebar-brand flex h-14 shrink-0 items-center border-b border-outline-variant/20 px-4 group-data-[compact=true]/sidebar-shell:justify-center group-data-[compact=true]/sidebar-shell:px-3">
        <div className="flex w-full items-center justify-between gap-2 group-data-[compact=true]/sidebar-shell:w-auto group-data-[compact=true]/sidebar-shell:flex-col group-data-[compact=true]/sidebar-shell:gap-0.5">
          <div className="flex min-w-0 flex-1 items-center gap-2 group-data-[compact=true]/sidebar-shell:flex-none group-data-[compact=true]/sidebar-shell:flex-col group-data-[compact=true]/sidebar-shell:gap-0.5">
            <Link href={KLIEEN_HOME_BUSINESS} className="shrink-0">
              <KlieenLogo variant="icon" className="h-8 w-8" />
            </Link>
            {planName && planSlug ? (
              <div className="hidden group-data-[compact=true]/sidebar-shell:flex">
                <SidebarPlanBadge planName={planName} planSlug={planSlug} />
              </div>
            ) : null}
            <div className="flex min-w-0 flex-1 items-center gap-1.5 group-data-[compact=true]/sidebar-shell:hidden">
              <Link
                href={KLIEEN_HOME_BUSINESS}
                className="sidebar-label shrink-0 text-lg font-bold leading-none tracking-tight text-primary dark:text-primary"
              >
                KLIEEN
              </Link>
              {planName && planSlug ? (
                <SidebarPlanBadge planName={planName} planSlug={planSlug} />
              ) : null}
            </div>
          </div>
          <div className="sidebar-public-link group relative shrink-0 group-data-[compact=true]/sidebar-shell:hidden">
            <Link
              href={`/${businessSlug}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl text-on-surface-variant transition-colors hover:bg-surface-container-highest/50 dark:hover:bg-surface-container-highest/50"
              aria-label="Ver página pública"
            >
              <ExternalLink className="h-4 w-4" />
            </Link>
            <div className="pointer-events-none absolute right-0 top-full mt-1 whitespace-nowrap rounded-lg bg-inverse-surface px-2 py-1 text-[11px] font-medium text-inverse-on-surface opacity-0 transition-opacity duration-150 group-hover:opacity-100">
              Ver página pública
            </div>
          </div>
        </div>
      </div>
      <div className="sidebar-brand-meta px-4 pb-1 pt-2 group-data-[compact=true]/sidebar-shell:hidden">
        <p className="truncate whitespace-nowrap pl-10 text-[10px] font-bold uppercase tracking-[0.08em] text-tertiary dark:text-tertiary">
          Painel de Configurações
        </p>
      </div>
        </>
      ) : null}

      <BDashboardSidebarNav
        publicPageTemplate={publicPageTemplate}
        simplifiedPublicPageEnabled={simplifiedPublicPageEnabled}
        locationsNav={locationsNav}
        professionalsNav={professionalsNav}
        recordsNav={recordsNav}
        setupPendingCount={setupPendingCount}
        planFeatures={planFeatures}
        secretariadoPermissions={secretariadoPermissions}
        isSecretariadoMode={isSecretariadoMode}
      />

      <div className="px-3 py-3">
        {!isSecretariadoMode ? <BProfessionalPanelGateLink /> : (
          <Link
            href="/p/dashboard/agenda"
            className="sidebar-nav-item flex items-center gap-2 w-full rounded-xl px-3 py-2 text-sm font-medium text-on-surface-variant hover:bg-surface-container-highest/50 dark:hover:bg-surface-container-highest/50 hover:text-primary transition-colors group-data-[compact=true]/sidebar-shell:justify-center cursor-pointer"
          >
            <span className="sidebar-label flex-1 text-left group-data-[compact=true]/sidebar-shell:hidden">
              Painel operacional
            </span>
          </Link>
        )}
        <Link
          href="/p/dashboard/help"
          className="sidebar-nav-item flex items-center gap-2 w-full rounded-xl px-3 py-2 text-sm font-medium text-on-surface-variant hover:bg-surface-container-highest/50 dark:hover:bg-surface-container-highest/50 hover:text-primary transition-colors group-data-[compact=true]/sidebar-shell:justify-center"
        >
          <CircleHelp className="w-4 h-4 shrink-0" />
          <span className="sidebar-label flex-1 text-left group-data-[compact=true]/sidebar-shell:hidden">
            Ajuda
          </span>
          {unreadChangelog ? (
            <span className="sidebar-label shrink-0 rounded-full bg-secondary px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-on-secondary group-data-[compact=true]/sidebar-shell:hidden">
              Novo
            </span>
          ) : null}
        </Link>

        {showCompactToggle ? (
          <div className="sidebar-footer-row mt-3 flex items-center justify-between gap-2 px-1 group-data-[compact=true]/sidebar-shell:justify-center">
            <p className="sidebar-label px-2 text-[11px] text-outline dark:text-outline group-data-[compact=true]/sidebar-shell:hidden">
              v{packageJson.version}-{packageJson.sub_version} -{' '}
              {new Date(packageJson.version_build_date).toLocaleDateString('pt-BR')} (
              {packageJson.version_type})
            </p>
            <SidebarCompactToggle />
          </div>
        ) : (
          <p className="sidebar-label mt-3 px-3 text-[11px] text-outline dark:text-outline">
            v{packageJson.version}-{packageJson.sub_version} -{' '}
            {new Date(packageJson.version_build_date).toLocaleDateString('pt-BR')} (
            {packageJson.version_type})
          </p>
        )}
      </div>
    </>
  )
}
