'use client'

import { useEffect } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { useLinkedDelegationNav } from '@/app/(dashboard)/LinkedDelegationNavContext'
import {
  defaultSecretariadoLandingPath,
  isSecretariadoPathAllowed,
  SECRETARIADO_HELP_FALLBACK,
} from '@/lib/secretariado/permissions'

/**
 * Client-side route guard for temp professionals.
 * Reads the delegation context (already fetched by the parent server layout)
 * and immediately redirects any forbidden path.
 */
export function TempProfGuard() {
  const { isTempProfessional, secretariadoPermissions } = useLinkedDelegationNav()
  const pathname = usePathname()
  const router = useRouter()

  useEffect(() => {
    if (!isTempProfessional || !secretariadoPermissions) return
    const allowed = isSecretariadoPathAllowed(pathname, secretariadoPermissions)
    if (!allowed) {
      const fallback = defaultSecretariadoLandingPath(secretariadoPermissions)
      const target =
        fallback === pathname || pathname.startsWith(`${fallback}/`)
          ? SECRETARIADO_HELP_FALLBACK
          : fallback
      router.replace(target)
    }
  }, [isTempProfessional, secretariadoPermissions, pathname, router])

  return null
}
