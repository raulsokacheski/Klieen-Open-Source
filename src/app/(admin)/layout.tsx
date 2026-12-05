import { redirect } from 'next/navigation'
import { createClient } from '@/lib/db-client/server'
import { getAdminUser } from '@/lib/admin-auth'
import { getAdminGrowthCounts } from '@/lib/actions/admin'
import { AdminAppChrome } from './AdminAppChrome'

/** Auth + Postgres só em request — sem isso o Coolify tenta prerender e falha sem DATABASE_URL. */
export const dynamic = 'force-dynamic'

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) redirect('/login')

  const admin = await getAdminUser(user.id)
  if (!admin) redirect('/p/dashboard')

  const email = user.email ?? ''
  const growthCounts = await getAdminGrowthCounts()
  const growthBadgeCount = growthCounts.newUsers7d + growthCounts.newBusinesses7d

  return (
    <AdminAppChrome adminRole={admin.role} adminEmail={email} growthBadgeCount={growthBadgeCount}>
      {children}
    </AdminAppChrome>
  )
}
