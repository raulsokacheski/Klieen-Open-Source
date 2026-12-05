import { redirect } from 'next/navigation'
import { createClient } from '@/lib/db-client/server'
import { getAdminUser } from '@/lib/admin-auth'
import { createPromoCoupon } from '@/lib/actions/admin-promo-coupons'
import { CouponEditorForm } from '../CouponEditorForm'

export const metadata = { title: 'Novo cupom — Marketing' }

export default async function NewPromoCouponPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const admin = await getAdminUser(user.id)
  if (!admin || admin.role !== 'full_access') redirect('/admin/dashboard')

  return (
    <div className="mx-auto max-w-5xl">
      <h2 className="mb-6 text-lg font-bold text-on-surface">Novo cupom</h2>
      <CouponEditorForm action={createPromoCoupon} redirectPath="/admin/marketing/coupons" />
    </div>
  )
}
