/** Rotas compartilhadas da gestão operacional (painel B). */
export const GESTAO_HREF = '/b/dashboard/professionals/agenda-e-prontuario'

export function gestaoSecretariadoProfilePath(professionalId: string): string {
  return `${GESTAO_HREF}/secretariado/${professionalId}`
}

export function isGestaoRoute(pathname: string): boolean {
  if (pathname === GESTAO_HREF || pathname.startsWith(`${GESTAO_HREF}/`)) return true
  return /\/b\/dashboard\/professionals\/[^/]+\/manage(?:\/|$)/.test(pathname)
}
