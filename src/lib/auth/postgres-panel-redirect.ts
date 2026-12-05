/** Com Postgres, o painel real abre. O ensaio antigo em /painel volta para a home. */
export function postgresPanelRedirect(pathname: string): '/p/dashboard/home' | null {
  if (pathname === '/painel' || pathname.startsWith('/painel/')) return '/p/dashboard/home'
  return null
}
