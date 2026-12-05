'use client'

import { useEffect } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'

const FLASH_QUERY_KEYS = [
  'reactivated',
  'cancelled',
  'until',
  'plan',
  'downgrade_scheduled',
  'downgrade_reverted',
  'from',
  'to',
] as const

type Props = {
  /** Quando false, remove parâmetros de flash obsoletos da URL. */
  keepFlashParams: boolean
}

/** Remove ?reactivated=1 etc. da barra de endereço quando o flash não é mais válido. */
export function PlanSettingsFlashQueryCleanup({ keepFlashParams }: Props) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()

  useEffect(() => {
    if (keepFlashParams) return

    const params = new URLSearchParams(searchParams.toString())
    let changed = false
    for (const key of FLASH_QUERY_KEYS) {
      if (params.has(key)) {
        params.delete(key)
        changed = true
      }
    }
    if (!changed) return

    const query = params.toString()
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false })
  }, [keepFlashParams, pathname, router, searchParams])

  return null
}
