import Link from 'next/link'
import { ExternalLink, CircleHelp, LayoutDashboardIcon } from 'lucide-react'
import { KlieenLogo, KLIEEN_HOME_PROFESSIONAL } from '@/components/brand/KlieenLogo'
import packageJson from '../../../package.json'
import { DashboardSidebarNav } from './DashboardSidebarNav'
import { ProfessionalSwitcher } from './ProfessionalSwitcher'
import { SidebarCompactToggle } from './SidebarCompactToggle'
import { SidebarPlanBadge } from '@/components/plans/SidebarPlanBadge'
import type { PlanSlug } from '@/lib/plans/types'
import { hasAnyBModule } from '@/lib/secretariado/permissions'
import {
  LinkedProfessionalIdentityChip,
  type LinkedProfessionalIdentity,
} from '@/components/dashboard/LinkedProfessionalIdentityChip'

type DisplayBusiness = {
  slug: string
}

type Props = {
  displayBusiness: DisplayBusiness
  isLinkedProfessional: boolean
  isSecretariado?: boolean
  linkedProfessional?: LinkedProfessionalIdentity | null
  showCompactToggle: boolean
  planName?: string | null
  planSlug?: PlanSlug | null
  /** Permissões do secretariado para exibir link ao painel B. */
  secretariadoPermissions?: import('@/lib/secretariado/permissions').SecretariadoPermissions | null
  /** Badge "Novo" no link Ajuda quando há changelog não lido. */
  unreadChangelog?: boolean
  /** Drawer mobile — oculta cabeçalho duplicado da sidebar desktop. */
  embeddedInDrawer?: boolean
}

export function ProfessionalDashboardSidebarPanel({
  displayBusiness,
  isLinkedProfessional,
  isSecretariado = false,
  linkedProfessional = null,
  showCompactToggle,
  planName = null,
  planSlug = null,
  secretariadoPermissions = null,
  unreadChangelog = false,
  embeddedInDrawer = false,
}: Props) {
  const showBDashboardLink =
    isSecretariado && secretariadoPermissions != null && hasAnyBModule(secretariadoPermissions)
  return (
    <>
      {!embeddedInDrawer ? (
        <>
      <div className="sidebar-brand flex h-14 shrink-0 items-center border-b border-outline-variant/20 px-4 group-data-[compact=true]/sidebar-shell:justify-center group-data-[compact=true]/sidebar-shell:px-3">
        <div className="flex w-full items-center justify-between gap-2 group-data-[compact=true]/sidebar-shell:w-auto group-data-[compact=true]/sidebar-shell:flex-col group-data-[compact=true]/sidebar-shell:gap-0.5">
          <div className="flex min-w-0 flex-1 items-center gap-2 group-data-[compact=true]/sidebar-shell:flex-none group-data-[compact=true]/sidebar-shell:flex-col group-data-[compact=true]/sidebar-shell:gap-0.5">
            <Link href={KLIEEN_HOME_PROFESSIONAL} className="shrink-0">
              <KlieenLogo variant="icon" className="h-8 w-8" />
            </Link>
            {planName && planSlug ? (
              <div className="hidden group-data-[compact=true]/sidebar-shell:flex">
                <SidebarPlanBadge planName={planName} planSlug={planSlug} />
              </div>
            ) : null}
            <div className="flex min-w-0 flex-1 items-center gap-1.5 group-data-[compact=true]/sidebar-shell:hidden">
              <Link
                href={KLIEEN_HOME_PROFESSIONAL}
                className="sidebar-label shrink-0 text-lg font-bold leading-none tracking-tight text-primary dark:text-primary"
              >
                KLIEEN
              </Link>
              {planName && planSlug ? (
                <SidebarPlanBadge planName={planName} planSlug={planSlug} />
              ) : null}
            </div>
          </div>
          <div className="group relative shrink-0 group-data-[compact=true]/sidebar-shell:hidden">
            <Link
              href={`/${displayBusiness.slug}`}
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
        <p className="truncate whitespace-nowrap pl-10 text-[10px] font-bold uppercase tracking-[0.08em] text-secondary dark:text-secondary">
          {isSecretariado ? 'Painel Secretariado' : 'Painel Profissional'}
        </p>
      </div>
        </>
      ) : null}

      <div className={`px-3 py-2 ${embeddedInDrawer ? '' : 'group-data-[compact=true]/sidebar-shell:hidden'}`}>
        {linkedProfessional ? (
          <div className="mb-2 rounded-xl bg-outline-variant/10 px-3 py-2.5">
            <LinkedProfessionalIdentityChip professional={linkedProfessional} compact />
          </div>
        ) : null}
        {(!isLinkedProfessional || isSecretariado) && <ProfessionalSwitcher isSecretariado={isSecretariado} />}
      </div>
      <DashboardSidebarNav />
      <div className="px-3 py-3">
        {!isLinkedProfessional && (
          <Link
            href="/b/dashboard/home"
            className="flex items-center gap-2 w-full rounded-xl px-3 py-2 text-sm font-medium text-on-surface-variant hover:bg-surface-container-highest/50 dark:hover:bg-surface-container-highest/50 hover:text-primary transition-colors group-data-[compact=true]/sidebar-shell:justify-center"
          >
            <LayoutDashboardIcon className="w-4 h-4 shrink-0" />
            <span className="sidebar-label flex-1 text-left group-data-[compact=true]/sidebar-shell:hidden">
              Painel de Configurações
            </span>
          </Link>
        )}
        {showBDashboardLink && (
          <Link
            href="/b/dashboard/home"
            className="flex items-center gap-2 w-full rounded-xl px-3 py-2 text-sm font-medium text-on-surface-variant hover:bg-surface-container-highest/50 dark:hover:bg-surface-container-highest/50 hover:text-primary transition-colors group-data-[compact=true]/sidebar-shell:justify-center"
          >
            <LayoutDashboardIcon className="w-4 h-4 shrink-0" />
            <span className="sidebar-label flex-1 text-left group-data-[compact=true]/sidebar-shell:hidden">
              Painel de Configurações
            </span>
          </Link>
        )}
        <Link
          href="/p/dashboard/help"
          className="flex items-center gap-2 w-full rounded-xl px-3 py-2 text-sm font-medium text-on-surface-variant hover:bg-surface-container-highest/50 dark:hover:bg-surface-container-highest/50 hover:text-primary transition-colors group-data-[compact=true]/sidebar-shell:justify-center"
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
          <div className="mt-3 flex items-center justify-between gap-2 px-1 group-data-[compact=true]/sidebar-shell:justify-center">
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
