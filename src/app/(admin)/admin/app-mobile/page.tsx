import { redirect } from 'next/navigation'
import { Smartphone } from 'lucide-react'
import { createClient } from '@/lib/db-client/server'
import { getAdminUser } from '@/lib/admin-auth'
import { getCurrentMobileAppRelease } from '@/lib/actions/mobile-app-release'
import { AppMobileReleaseForm } from './AppMobileReleaseForm'

export const metadata = { title: 'App mobile — Admin' }

export default async function AdminAppMobilePage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const admin = await getAdminUser(user.id)
  if (!admin) redirect('/p/dashboard')
  if (admin.role !== 'full_access') redirect('/admin/dashboard')

  const current = await getCurrentMobileAppRelease()

  return (
    <div className="mx-auto min-w-0 max-w-3xl space-y-4 px-4 py-4 sm:space-y-6 sm:p-6">
      <div className="flex min-w-0 items-center gap-3">
        <Smartphone className="h-6 w-6 shrink-0 text-primary" />
        <div className="min-w-0">
          <h1 className="truncate text-lg font-bold text-on-surface sm:text-xl">App mobile</h1>
          <p className="text-xs text-outline">
            Publique o APK Android servido em{' '}
            <a href="/app" className="cursor-pointer font-semibold text-primary hover:underline">
              /app
            </a>
          </p>
        </div>
      </div>

      <AppMobileReleaseForm current={current} />
    </div>
  )
}
