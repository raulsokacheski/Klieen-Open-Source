'use client'

export function isSidebarCompactForNavigation(): boolean {
  const shell = document.getElementById('dashboard-layout-shell')
  const sidebar = document.getElementById('dashboard-desktop-sidebar')
  if (!shell || !sidebar) return false

  const manuallyCompact = sidebar.dataset.compact === 'true'
  const autoCompact = shell.dataset.autoCompact === 'true'
  if (manuallyCompact) return true
  if (!autoCompact) return false

  const hoverExpanded = sidebar.matches(':hover')

  return !hoverExpanded
}
