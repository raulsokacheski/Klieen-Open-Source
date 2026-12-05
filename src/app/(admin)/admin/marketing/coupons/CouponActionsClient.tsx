'use client'

import { useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { deletePromoCoupon, togglePromoCouponActive } from '@/lib/actions/admin-promo-coupons'
import type { PromoCouponRow } from '@/lib/billing/promo-coupons'
import { Edit2, Trash2, Eye, EyeOff } from 'lucide-react'

interface Props {
  coupon: PromoCouponRow
}

const actionBtn =
  'inline-flex cursor-pointer items-center justify-center rounded-xl text-on-surface-variant transition-colors disabled:opacity-50'

export function CouponActionsClient({ coupon }: Props) {
  const [isPending, startTransition] = useTransition()
  const router = useRouter()

  function handleToggle() {
    startTransition(async () => {
      await togglePromoCouponActive(coupon.id, !coupon.is_active)
      router.refresh()
    })
  }

  function handleDelete() {
    if (!confirm(`Excluir cupom "${coupon.code}"?`)) return
    startTransition(async () => {
      const result = await deletePromoCoupon(coupon.id)
      if ('error' in result) alert(result.error)
      router.refresh()
    })
  }

  return (
    <div className="flex items-center justify-end gap-1">
      <button
        type="button"
        onClick={handleToggle}
        disabled={isPending}
        title={coupon.is_active ? 'Desativar' : 'Ativar'}
        className={`${actionBtn} h-8 w-8 border border-outline-variant/30 bg-surface-container-high/50 hover:border-primary/30`}
      >
        {coupon.is_active ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
      <Link
        href={`/admin/marketing/coupons/${coupon.id}/edit`}
        title="Editar"
        className={`${actionBtn} h-8 w-8 border border-outline-variant/30 bg-surface-container-high/50 hover:border-primary/30`}
      >
        <Edit2 className="h-4 w-4" />
      </Link>
      <button
        type="button"
        onClick={handleDelete}
        disabled={isPending}
        title="Excluir"
        className={`${actionBtn} h-8 w-8 border border-error/25 text-error hover:bg-error-container/25`}
      >
        <Trash2 className="h-4 w-4" />
      </button>
    </div>
  )
}
