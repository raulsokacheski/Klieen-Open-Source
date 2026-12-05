import { notFound, redirect } from 'next/navigation'
import { createClient } from '@/lib/db-client/server'
import { getAdminUser } from '@/lib/admin-auth'
import { getAdminPromoCouponById, updatePromoCoupon } from '@/lib/actions/admin-promo-coupons'
import { CouponEditorForm } from '../../CouponEditorForm'

interface Props {
  params: Promise<{ id: string }>
}

export async function generateMetadata({ params }: Props) {
  const { id } = await params
  const coupon = await getAdminPromoCouponById(id)
  return { title: coupon ? `Editar ${coupon.code} — Marketing` : 'Cupom não encontrado' }
}

export default async function EditPromoCouponPage({ params }: Props) {
  const { id } = await params

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const admin = await getAdminUser(user.id)
  if (!admin || admin.role !== 'full_access') redirect('/admin/dashboard')

  const coupon = await getAdminPromoCouponById(id)
  if (!coupon) notFound()

  return (
    <div className="mx-auto max-w-5xl">
      <h2 className="mb-6 text-lg font-bold text-on-surface">Editar cupom {coupon.code}</h2>
      <CouponEditorForm
        coupon={coupon}
        action={updatePromoCoupon}
        redirectPath="/admin/marketing/coupons"
      />
    </div>
  )
}
