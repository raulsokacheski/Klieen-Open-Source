'use client'

import { useEffect } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { useBDashboardPermissions } from './BDashboardPermissionsContext'
import {
  defaultSecretariadoLandingPath,
  isSecretariadoPathAllowed,
  SECRETARIADO_HELP_FALLBACK,
} from '@/lib/secretariado/permissions'

/**
 * Redireciona secretário fora de rotas B permitidas pelo perfil de permissões.
 */
export function BSecretariadoGuard() {
  const { isSecretariado, permissions } = useBDashboardPermissions()
  const pathname = usePathname()
  const router = useRouter()

  useEffect(() => {
    if (!isSecretariado || !permissions) return
    if (pathname.startsWith('/b/dashboard/help')) return
    const allowed = isSecretariadoPathAllowed(pathname, permissions)
    if (!allowed) {
      const fallback = defaultSecretariadoLandingPath(permissions)
      const target =
        fallback === pathname || pathname.startsWith(`${fallback}/`)
          ? SECRETARIADO_HELP_FALLBACK
          : fallback
      router.replace(target)
    }
  }, [isSecretariado, permissions, pathname, router])

  return null
}
