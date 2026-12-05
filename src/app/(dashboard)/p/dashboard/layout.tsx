import { redirectIfSecretariadoPathDenied } from '@/lib/dashboard/secretariado-path-guard'
import { getRequestPathname } from '@/lib/navigation/request-pathname'
import { getPDashboardScope } from '@/lib/dashboard/p-dashboard-scope'
import { TempProfGuard } from './TempProfGuard'

/**
 * Nested layout for all /p/dashboard/* routes.
 * Guard server-side evita renderizar páginas proibidas; TempProfGuard cobre navegação client-side.
 */
export default async function PDashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const scope = await getPDashboardScope()
  if (scope?.isSecretariado && scope.linkedProf) {
    const pathname = await getRequestPathname()
    redirectIfSecretariadoPathDenied(pathname, scope.linkedProf.permissions)
  }

  return (
    <>
      <TempProfGuard />
      {children}
    </>
  )
}
