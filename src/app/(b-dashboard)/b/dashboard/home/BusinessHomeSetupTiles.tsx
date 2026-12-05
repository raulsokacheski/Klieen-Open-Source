import Link from 'next/link'
import {
  AlertCircle,
  ArrowRight,
  BriefcaseBusiness,
  Building2,
  UserCircle2,
} from 'lucide-react'
import { DashboardSectionHeader } from '@/components/dashboard/shared/DashboardSectionHeader'

type SetupCounts = {
  locationsCount: number
  servicesCount: number
  professionalsCount: number
}

const TILES = [
  {
    key: 'locations' as const,
    href: '/b/dashboard/locations',
    label: 'Unidades',
    icon: Building2,
    countKey: 'locationsCount' as const,
  },
  {
    key: 'services' as const,
    href: '/b/dashboard/services',
    label: 'Serviços',
    icon: BriefcaseBusiness,
    countKey: 'servicesCount' as const,
  },
  {
    key: 'professionals' as const,
    href: '/b/dashboard/professionals',
    label: 'Equipe',
    icon: UserCircle2,
    countKey: 'professionalsCount' as const,
  },
]

export function BusinessHomeSetupTiles({ setup }: { setup: SetupCounts }) {
  const isComplete =
    setup.locationsCount > 0 &&
    setup.servicesCount > 0 &&
    setup.professionalsCount > 0

  if (isComplete) return null

  return (
    <section className="rounded-2xl border border-outline-variant/40 p-4 sm:p-5">
      <DashboardSectionHeader
        kicker="Configuração pendente"
        title="Estrutura da clínica"
        sub="Conclua o cadastro para liberar todo o painel."
        className="mb-3"
      />
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {TILES.map(({ key, href, label, icon: Icon, countKey }) => {
          const count = setup[countKey]
          const needsSetup = count === 0
          return (
            <Link
              key={key}
              href={href}
              className={`group flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 transition-colors ${
                needsSetup
                  ? 'bg-error-container/30 hover:bg-error-container/50'
                  : 'bg-surface-container-low/60 hover:bg-surface-container-low'
              }`}
            >
              <div
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                  needsSetup
                    ? 'bg-error/15 text-error'
                    : 'bg-primary/10 text-primary'
                }`}
              >
                {needsSetup ? (
                  <AlertCircle className="h-4 w-4" />
                ) : (
                  <Icon className="h-4 w-4" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-on-surface">{label}</p>
                <p className="text-xs text-on-surface-variant">
                  {needsSetup
                    ? 'Cadastrar agora'
                    : `${count} ativ${count === 1 ? 'o' : 'os'}`}
                </p>
              </div>
              <ArrowRight className="h-3.5 w-3.5 shrink-0 text-on-surface-variant transition-transform group-hover:translate-x-0.5" />
            </Link>
          )
        })}
      </div>
    </section>
  )
}
