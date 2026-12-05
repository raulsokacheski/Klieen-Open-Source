import 'server-only'

import { redirect } from 'next/navigation'
import { getLinkedProfessionalContext } from '@/lib/actions/professionals'
import {
  defaultSecretariadoLandingPath,
  isSecretariadoPathAllowed,
  SECRETARIADO_HELP_FALLBACK,
  type SecretariadoPermissions,
} from '@/lib/secretariado/permissions'

function normalizePathname(pathname: string): string {
  return pathname.split('?')[0]
}

/** Redireciona secretariado que acessou rota sem permissão para a primeira área permitida. */
export function redirectIfSecretariadoPathDenied(
  pathname: string,
  permissions: SecretariadoPermissions,
  options?: { skipBPanel?: boolean },
): void {
  const path = normalizePathname(pathname)

  if (path.startsWith(SECRETARIADO_HELP_FALLBACK)) return
  if (isSecretariadoPathAllowed(path, permissions)) return

  const fallback = defaultSecretariadoLandingPath(permissions, options)

  if (path === fallback || path.startsWith(`${fallback}/`)) {
    redirect(SECRETARIADO_HELP_FALLBACK)
  }

  redirect(fallback)
}

/** Atalho server-side quando a página não tem o contexto de permissões em mãos. */
export async function redirectLinkedSecretariadoFallback(
  options?: { skipBPanel?: boolean },
): Promise<never> {
  const linked = await getLinkedProfessionalContext()
  if (linked?.is_temp && linked.permissions) {
    redirect(defaultSecretariadoLandingPath(linked.permissions, options))
  }
  redirect('/p/dashboard')
}

export function redirectToSecretariadoFallback(
  permissions: SecretariadoPermissions,
  options?: { skipBPanel?: boolean },
): never {
  redirect(defaultSecretariadoLandingPath(permissions, options))
}
