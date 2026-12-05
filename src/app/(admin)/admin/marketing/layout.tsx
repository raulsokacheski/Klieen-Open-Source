import { redirect } from 'next/navigation'
import { createClient } from '@/lib/db-client/server'
import { getAdminUser } from '@/lib/admin-auth'
import { Megaphone } from 'lucide-react'
import { MarketingSubNav } from './MarketingSubNav'

export const metadata = { title: 'Marketing — Admin' }

export default async function AdminMarketingLayout({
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
  if (!admin || admin.role !== 'full_access') redirect('/admin/dashboard')

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:py-8">
      <header className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-start sm:gap-4">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary/10 ring-1 ring-primary/20">
          <Megaphone className="h-6 w-6 text-primary" />
        </span>
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-on-surface sm:text-3xl">Marketing</h1>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-on-surface-variant">
            Campanhas e cupons promocionais para assinaturas.
          </p>
        </div>
      </header>
      <MarketingSubNav />
      {children}
    </div>
  )
}
