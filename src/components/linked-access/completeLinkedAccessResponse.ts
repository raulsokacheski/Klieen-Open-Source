'use client'

import type { AppRouterInstance } from 'next/dist/shared/lib/app-router-context.shared-runtime'

type PanelGate = {
  tryNavigate: (href: string, push: AppRouterInstance['push']) => void
}

/** Após aceitar/recusar convite ou conexão — atualiza UI e navega se necessário. */
export function completeLinkedAccessResponse(
  router: AppRouterInstance,
  accepted: boolean,
  panelGate?: PanelGate | null,
) {
  if (accepted) {
    const href = '/p/dashboard/agenda'
    // Recarregamento completo: garante cookie do negócio, layout e sumiço dos convites.
    if (panelGate) {
      panelGate.tryNavigate(href, (path) => {
        window.location.assign(path)
      })
    } else {
      window.location.assign(href)
    }
    return
  }

  router.refresh()
}
