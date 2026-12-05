import { redirect } from 'next/navigation'
import type { PDashboardScope } from '@/lib/dashboard/p-dashboard-scope'
import {
  defaultSecretariadoLandingPath,
  hasSecretariadoModule,
  type SecretariadoModuleKey,
} from '@/lib/secretariado/permissions'
import { getRequestPathname } from '@/lib/navigation/request-pathname'
import { redirectIfSecretariadoPathDenied } from '@/lib/dashboard/secretariado-path-guard'

/** Redireciona secretariado fora das rotas operacionais permitidas. */
export async function redirectSecretariadoIfRestricted(
  scope: PDashboardScope,
  redirectTo?: string,
): Promise<void> {
  if (!scope.isSecretariado || !scope.linkedProf) return
  if (redirectTo) {
    redirect(redirectTo)
  }
  const pathname = await getRequestPathname()
  redirectIfSecretariadoPathDenied(pathname, scope.linkedProf.permissions)
}

/** Redireciona secretariado sem módulo exigido. */
export function redirectIfSecretariadoModuleDenied(
  scope: PDashboardScope,
  requiredModule: SecretariadoModuleKey,
  fallback?: string,
): void {
  if (!scope.isSecretariado || !scope.linkedProf) return
  if (hasSecretariadoModule(requiredModule, scope.linkedProf.permissions)) return
  redirect(fallback ?? defaultSecretariadoLandingPath(scope.linkedProf.permissions))
}

/** Garante acesso ao painel P (negócio ou vínculo). */
export function redirectIfNoPDashboardScope(scope: PDashboardScope | null): asserts scope is PDashboardScope {
  if (!scope) redirect('/home/register-business')
}
