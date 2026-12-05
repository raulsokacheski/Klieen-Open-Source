import { redirect } from 'next/navigation'
import { getPDashboardScope } from '@/lib/dashboard/p-dashboard-scope'
import { defaultSecretariadoLandingPath } from '@/lib/secretariado/permissions'

export default async function DashboardPage() {
  const scope = await getPDashboardScope()
  if (!scope) redirect('/home/register-business')

  if (scope.isSecretariado && scope.linkedProf) {
    redirect(defaultSecretariadoLandingPath(scope.linkedProf.permissions))
  }

  redirect('/p/dashboard/home')
}
