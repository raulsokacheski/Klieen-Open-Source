'use client'

let refreshTimer: ReturnType<typeof setTimeout> | null = null

/**
 * Agrupa vários `router.refresh()` próximos em um único refresh.
 * Evita pile-up de RSC/actions na agenda quando várias mutações disparam refresh.
 */
export function coalescedRouterRefresh(
  router: { refresh: () => void },
  delayMs = 400,
): void {
  if (refreshTimer !== null) clearTimeout(refreshTimer)
  refreshTimer = setTimeout(() => {
    refreshTimer = null
    router.refresh()
  }, delayMs)
}
