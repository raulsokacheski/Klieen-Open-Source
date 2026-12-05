import { redirect } from 'next/navigation'
import { getCachedBusinessDashboardOverview } from '@/lib/dashboard/cached-business-overview'
import { HomeDashboardBusiness } from './HomeDashboardBusiness'

export const metadata = { title: 'Início — Painel de Configurações' }

export default async function BusinessHomePage() {
  const overview = await getCachedBusinessDashboardOverview()
  if (!overview) redirect('/home/register-business')

  return <HomeDashboardBusiness overview={overview} />
}
