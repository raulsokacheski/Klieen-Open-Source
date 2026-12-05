'use client'

import { useState, useRef, useEffect, useTransition } from 'react'
import { createPortal } from 'react-dom'
import { useRouter, usePathname } from 'next/navigation'
import { ChevronsUpDown, Plus, Check, Loader2, UserCircle2 } from 'lucide-react'
import Link from 'next/link'
import { switchBusiness } from '@/lib/actions/business'

export type BusinessOption = {
  id: string
  name: string
  city: string
  state: string
  avatar_url?: string | null
}

export function BusinessSwitcher({
  businesses = [],
  currentBusinessId,
  userName,
  userEmail,
}: {
  businesses?: BusinessOption[]
  currentBusinessId?: string
  userName?: string
  userEmail?: string
}) {
  const [open, setOpen] = useState(false)
  const [switching, setSwitching] = useState<string | null>(null)
  const [isNavigating, setIsNavigating] = useState(false)
  const [isPending, startTransition] = useTransition()
  const router = useRouter()
  const pathname = usePathname()
  const ref = useRef<HTMLDivElement>(null)
  const currentBusiness = businesses.find((b) => b.id === currentBusinessId)

  // Reset overlay when navigation or business context actually updates
  useEffect(() => {
    setIsNavigating(false)
    setSwitching(null)
  }, [pathname, currentBusinessId])

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [])

  function handleSwitch(businessId: string) {
    if (!currentBusinessId) {
      setOpen(false)
      return
    }
    if (businessId === currentBusinessId) { setOpen(false); return }
    setSwitching(businessId)
    setIsNavigating(true)
    setOpen(false)
    const isDashboardPage = pathname.startsWith('/p/dashboard')
    startTransition(async () => {
      await switchBusiness(businessId)
      if (isDashboardPage) {
        router.push('/p/dashboard/home')
      } else {
        router.refresh()
      }
    })
  }

  return (
    <>
      {(isPending || isNavigating) && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[9999] bg-surface/70 dark:bg-surface/70 backdrop-blur-sm flex flex-col items-center justify-center gap-3">
          <Loader2 className="w-8 h-8 text-primary animate-spin" />
          <p className="text-sm font-medium text-on-surface-variant">Trocando negócio…</p>
        </div>,
        document.body
      )}

      <div ref={ref} className="relative">
        <button
          type="button"
          onClick={() => setOpen(!open)}
          disabled={isPending}
          className="flex items-center gap-2 w-full px-3 py-2 rounded-xl hover:bg-surface-container-highest/50 transition-colors text-left cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
        >
          <div className="w-8 h-8 rounded-full bg-primary-container flex items-center justify-center shrink-0 overflow-hidden">
            {isPending ? (
              <Loader2 className="w-3.5 h-3.5 text-on-primary-container animate-spin" />
            ) : currentBusiness?.avatar_url ? (
              <img src={currentBusiness.avatar_url} alt={currentBusiness.name} className="w-full h-full object-cover" />
            ) : (
              <UserCircle2 className="w-4.5 h-4.5 text-on-primary-container" />
            )}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs font-semibold text-on-surface truncate">{currentBusiness?.name ?? 'Selecionar negócio'}</p>
            {businesses.length > 1 && (
              <p className="text-[10px] text-on-surface-variant">{businesses.length} negócios</p>
            )}
          </div>
          <ChevronsUpDown className="w-3.5 h-3.5 text-outline shrink-0" />
        </button>

        {open && (
          <div className="absolute top-full left-0 right-0 mt-1 bg-surface-container-lowest dark:bg-surface-container-lowest rounded-xl shadow-ambient z-[200] overflow-hidden">
            <p className="px-4 py-2 text-[10px] font-extrabold text-outline uppercase tracking-wider">
              Seus negócios
            </p>

            <div>
              {businesses.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => handleSwitch(b.id)}
                  className="flex items-center gap-2.5 w-full px-3 py-2.5 hover:bg-surface-container-high text-left transition-colors cursor-pointer"
                >
                  <div className="w-8 h-8 rounded-full bg-primary-fixed/20 flex items-center justify-center shrink-0 overflow-hidden">
                    {switching === b.id ? (
                      <Loader2 className="w-3.5 h-3.5 text-primary animate-spin" />
                    ) : b.avatar_url ? (
                      <img src={b.avatar_url} alt={b.name} className="w-full h-full object-cover" />
                    ) : (
                      <span className="text-xs font-bold text-primary">{b.name.charAt(0).toUpperCase()}</span>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-on-surface truncate">{b.name}</p>
                    <p className="text-xs text-on-surface-variant">{b.city}, {b.state}</p>
                  </div>
                  {b.id === currentBusinessId && (
                    <span className="w-5 h-5 rounded-full gradient-primary flex items-center justify-center shrink-0">
                      <Check className="w-3 h-3 text-on-primary" />
                    </span>
                  )}
                </button>
              ))}
            </div>

            <Link
              href="/home/register-business"
              className="flex items-center gap-2 px-3 py-2.5 hover:bg-surface-container-high text-sm text-primary font-medium transition-colors cursor-pointer"
              onClick={() => setOpen(false)}
            >
              <Plus className="w-4 h-4" />
              Adicionar negócio
            </Link>
          </div>
        )}
      </div>
    </>
  )
}

