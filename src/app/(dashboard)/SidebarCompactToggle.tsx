'use client'

import { useEffect, useState } from 'react'
import { PanelLeftClose, PanelLeftOpen } from 'lucide-react'

const STORAGE_KEY = 'dashboard_sidebar_compact'

const DESKTOP_SIDEBAR_ID = 'dashboard-desktop-sidebar'

export function SidebarCompactToggle() {
  const [isCompact, setIsCompact] = useState(() => {
    if (typeof window === 'undefined') return false
    return window.localStorage.getItem(STORAGE_KEY) === '1'
  })

  useEffect(() => {
    const sidebar = document.getElementById(DESKTOP_SIDEBAR_ID)
    const shell = document.getElementById('dashboard-layout-shell')
    if (sidebar && shell?.dataset.autoCompact !== 'true') {
      sidebar.dataset.compact = isCompact ? 'true' : 'false'
    }
  }, [isCompact])

  function toggleCompact() {
    const next = !isCompact
    setIsCompact(next)
    window.localStorage.setItem(STORAGE_KEY, next ? '1' : '0')

    const sidebar = document.getElementById(DESKTOP_SIDEBAR_ID)
    if (sidebar) {
      sidebar.dataset.compact = next ? 'true' : 'false'
    }
  }

  return (
    <button
      type="button"
      onClick={toggleCompact}
      aria-label={isCompact ? 'Expandir barra lateral' : 'Compactar barra lateral'}
      title={isCompact ? 'Expandir barra lateral' : 'Compactar barra lateral'}
      className="sidebar-compact-toggle cursor-pointer inline-flex h-9 w-9 items-center justify-center rounded-xl border border-outline-variant/40 text-on-surface-variant transition-colors hover:bg-surface-container-highest/50 hover:text-primary"
    >
      {isCompact ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
    </button>
  )
}