'use client'

import { useEffect } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'

const STORAGE_KEY = 'dashboard_sidebar_compact'

function isProfessionalManageRoute(pathname: string): boolean {
  return /\/b\/dashboard\/professionals\/[^/]+\/manage(?:\/|$)/.test(pathname)
}

function shouldAutoCompact(pathname: string, searchParams: URLSearchParams): boolean {
  const recordsEditing =
    pathname === '/b/dashboard/records' &&
    (searchParams.get('nova') === '1' || Boolean(searchParams.get('ficha')))

  const locationsEditing =
    pathname === '/b/dashboard/locations' &&
    (searchParams.get('nova') === '1' || Boolean(searchParams.get('unidade')))

  const professionalsEditing =
    pathname === '/b/dashboard/professionals' &&
    (searchParams.get('nova') === '1' || Boolean(searchParams.get('profissional')))

  return (
    recordsEditing ||
    locationsEditing ||
    professionalsEditing ||
    isProfessionalManageRoute(pathname)
  )
}

export function BusinessSidebarAutoCompactController() {
  const pathname = usePathname()
  const searchParams = useSearchParams()

  useEffect(() => {
    const shell = document.getElementById('dashboard-layout-shell')
    const sidebar = document.getElementById('dashboard-desktop-sidebar')
    if (!shell || !sidebar) return

    const autoCompact = shouldAutoCompact(pathname, searchParams)
    const storedCompact = window.localStorage.getItem(STORAGE_KEY) === '1'

    shell.dataset.autoCompact = autoCompact ? 'true' : 'false'
    sidebar.dataset.compact = autoCompact ? 'false' : storedCompact ? 'true' : 'false'
  }, [pathname, searchParams])

  return null
}
