'use client'

import { useState, useRef, useEffect, useTransition } from 'react'
import { ChevronDown, Plus, LogOut, Home, LayoutDashboard, Settings, HelpCircle, Shield, CreditCard } from 'lucide-react'
import { planBadgeClasses } from '@/components/AccountBusinessMetaBadges'
import Link from 'next/link'
import { signOut } from '@/lib/actions/auth'
import { BusinessSwitcherPanel } from '@/components/business/BusinessSwitcherPanel'
import { useLinkedDelegationNav } from '@/app/(dashboard)/LinkedDelegationNavContext'
import {
  BUSINESS_DROPDOWN_FULL_LIST_LIMIT,
  BUSINESS_DROPDOWN_SECTION_PREVIEW,
  getBusinessPreviewList,
} from '@/components/business/business-switcher-utils'
import { ActionConfirmDialog } from '@/components/dashboard/ActionConfirmDialog'
import type { BusinessAccountStatus } from '@/lib/business/account-status'
import type { PlanSlug } from '@/lib/plans/types'

export type BusinessOption = {
  id: string
  name: string
  city: string
  state: string
  avatar_url?: string | null
  isOwned?: boolean
  planName?: string
  planSlug?: PlanSlug
  accountStatus?: BusinessAccountStatus
}

interface Props {
  businesses?: BusinessOption[]
  currentBusinessId?: string
  userName?: string
  userEmail?: string
  /** Usuário ativo em `admin_users` (ex.: `full_access` ou `support_access`). */
  showAdminPanel?: boolean
}

export function AccountSelector({ businesses = [], currentBusinessId, userName, userEmail, showAdminPanel = false }: Props) {
  const [open, setOpen] = useState(false)
  const [confirmLogout, setConfirmLogout] = useState(false)
  const [isSigningOut, startSignOutTransition] = useTransition()
  const ref = useRef<HTMLDivElement>(null)
  const { isTempProfessional } = useLinkedDelegationNav()
  const professionalPanelLabel = isTempProfessional ? 'Painel Secretariado' : 'Painel Profissional'
  const currentBusiness = businesses.find((b) => b.id === currentBusinessId)

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [])

  function handleConfirmLogout() {
    startSignOutTransition(async () => {
      await signOut()
    })
  }

  const initials = (userName?.[0] || userEmail?.[0] || 'U').toUpperCase()
  const ownedBusinesses = businesses.filter(b => b.isOwned !== false)
  const linkedBusinesses = businesses.filter(b => b.isOwned === false)
  const hasOwnedBusiness = ownedBusinesses.length > 0
  const hasLinkedBusinessAccess = linkedBusinesses.length > 0
  const showProfessionalPanelLinks = hasOwnedBusiness || hasLinkedBusinessAccess
  const totalBusinesses = businesses.length
  const useCompactBusinessList = totalBusinesses > BUSINESS_DROPDOWN_FULL_LIST_LIMIT
  const dropdownPreview = getBusinessPreviewList(
    businesses,
    currentBusinessId,
    BUSINESS_DROPDOWN_SECTION_PREVIEW,
  )
  const dropdownBusinesses = useCompactBusinessList ? dropdownPreview.preview : businesses

  return (
    <>
      <div ref={ref} className="relative">
        {/* Trigger button */}
        <button
          type="button"
          onClick={() => setOpen(v => !v)}
          aria-label="Menu da conta"
          aria-expanded={open}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-outline-variant bg-surface-container-low transition-all cursor-pointer hover:bg-surface-container sm:h-auto sm:w-auto sm:gap-2 sm:pl-2.5 sm:pr-3 sm:py-1.5"
        >
          <div className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary-container">
            {currentBusiness?.avatar_url ? (
              <img src={currentBusiness.avatar_url} alt={currentBusiness.name} className="w-full h-full object-cover" />
            ) : (
              <span className="text-xs font-bold text-on-primary-container">{initials}</span>
            )}
          </div>
          <p className="hidden sm:block text-sm font-semibold text-on-surface truncate max-w-[120px]">
            {userName?.split(' ')[0] ?? 'Conta'}
          </p>
          <ChevronDown className={`hidden sm:block w-4 h-4 text-on-surface-variant shrink-0 transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
        </button>

        {/* Dropdown */}
        {open && (
          <div className="fixed left-3 right-3 top-16 z-[200] flex max-h-[min(85dvh,calc(100dvh-5rem))] flex-col overflow-hidden rounded-3xl border border-outline-variant bg-surface-container-lowest shadow-2xl dark:bg-surface-container-lowest sm:absolute sm:inset-auto sm:left-auto sm:right-0 sm:top-full sm:mt-3 sm:flex-none sm:max-h-none sm:w-[300px]">

            {/* User profile header — compact horizontal layout */}
            <div className="px-4 py-3 flex items-center gap-3 border-b border-surface-container-highest bg-surface-container-low/50">
              <div className="w-10 h-10 rounded-full gradient-primary flex items-center justify-center shrink-0 overflow-hidden">
                <span className="text-sm font-extrabold text-on-primary">{initials}</span>
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold text-on-surface truncate">{userName ?? 'Usuário'}</p>
                <p className="text-xs text-on-surface-variant truncate">{userEmail ?? ''}</p>
              </div>
            </div>

            {/* Quick nav — 2×3 */}
            <div className="px-2 pt-2 pb-1 grid grid-cols-3 gap-1">
              <Link
                href="/home"
                onClick={() => setOpen(false)}
                className="flex flex-col items-center gap-1 py-2 px-1 rounded-xl text-xs font-semibold text-on-surface-variant hover:bg-surface-container hover:text-primary transition-colors"
              >
                <Home className="w-4 h-4 shrink-0" />
                Inicio
              </Link>
              <Link
                href="/settings"
                onClick={() => setOpen(false)}
                className="flex flex-col items-center gap-1 py-2 px-1 rounded-xl text-xs font-semibold text-on-surface-variant hover:bg-surface-container hover:text-primary transition-colors text-center"
              >
                <Settings className="w-4 h-4 shrink-0" />
                Gerenciar Conta
              </Link>
              <Link
                href={currentBusinessId ? `/settings/plano?businessId=${currentBusinessId}` : '/settings/plano'}
                onClick={() => setOpen(false)}
                className="flex flex-col items-center gap-1 py-2 px-1 rounded-xl text-xs font-semibold text-on-surface-variant hover:bg-surface-container hover:text-primary transition-colors text-center"
              >
                <CreditCard className="w-4 h-4 shrink-0" />
                <span>Planos</span>
                {currentBusiness?.planName && currentBusiness.planSlug ? (
                  <span
                    className={[
                      'inline-flex max-w-full items-center rounded-full border px-1.5 py-0.5 text-[10px] font-bold leading-none',
                      planBadgeClasses(currentBusiness.planSlug),
                    ].join(' ')}
                  >
                    <span className="truncate">{currentBusiness.planName}</span>
                  </span>
                ) : null}
              </Link>
              {showProfessionalPanelLinks ? (
                <Link
                  href="/p/dashboard/home"
                  onClick={() => setOpen(false)}
                  className="flex flex-col items-center gap-1 py-2 px-1 rounded-xl text-xs font-semibold text-on-surface-variant hover:bg-surface-container hover:text-primary transition-colors text-center"
                >
                  <LayoutDashboard className="w-4 h-4 shrink-0" />
                  {professionalPanelLabel}
                </Link>
              ) : (
                <span aria-hidden className="block" />
              )}
              {hasOwnedBusiness ? (
                <Link
                  href="/b/dashboard/home"
                  onClick={() => setOpen(false)}
                  className="flex flex-col items-center gap-1 py-2 px-1 rounded-xl text-xs font-semibold text-on-surface-variant hover:bg-surface-container hover:text-primary transition-colors text-center"
                >
                  <LayoutDashboard className="w-4 h-4 shrink-0" />
                  Painel de Configurações
                </Link>
              ) : (
                <span aria-hidden className="block" />
              )}
              <Link
                href="/ajuda"
                onClick={() => setOpen(false)}
                className="flex flex-col items-center gap-1 py-2 px-1 rounded-xl text-xs font-semibold text-on-surface-variant hover:bg-surface-container hover:text-primary transition-colors text-center"
              >
                <HelpCircle className="w-4 h-4 shrink-0" />
                Central de Ajuda
              </Link>
              {showAdminPanel ? (
                <Link
                  href="/admin/dashboard"
                  onClick={() => setOpen(false)}
                  className="col-start-3 flex flex-col items-center gap-1 py-2 px-1 rounded-xl text-xs font-semibold text-on-surface-variant hover:bg-surface-container hover:text-primary transition-colors text-center"
                >
                  <Shield className="w-4 h-4 shrink-0" />
                  Super Admin
                </Link>
              ) : null}
            </div>

            {/* Business accounts */}
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2 sm:flex-none sm:max-h-[min(50vh,320px)]">
              {ownedBusinesses.length > 0 || linkedBusinesses.length > 0 ? (
                <>
                  <BusinessSwitcherPanel
                    businesses={dropdownBusinesses}
                    currentBusinessId={currentBusinessId}
                    variant="compact"
                    onNavigate={() => setOpen(false)}
                    showAddBusiness={!useCompactBusinessList}
                  />
                </>
              ) : (
                <Link
                  href="/home/register-business"
                  className="group flex w-full cursor-pointer items-center gap-3 rounded-2xl border border-dashed border-primary/30 p-3 transition-colors hover:bg-primary/5"
                  onClick={() => setOpen(false)}
                >
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 transition-colors group-hover:bg-primary/15">
                    <Plus className="h-4 w-4 text-primary" />
                  </div>
                  <div className="text-left">
                    <p className="text-sm font-semibold text-on-surface">Criar meu negócio</p>
                    <p className="text-xs text-on-surface-variant">Registre seu próprio negócio</p>
                  </div>
                </Link>
              )}
            </div>

            {/* Footer */}
            <div className="p-3 border-t border-surface-container-highest flex justify-center">
              <button
                type="button"
                onClick={() => {
                  setOpen(false)
                  setConfirmLogout(true)
                }}
                className="flex items-center gap-2 px-5 py-2 rounded-xl text-sm font-bold text-on-surface hover:bg-error-container/20 hover:text-error transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                Sair
              </button>
            </div>
          </div>
        )}
      </div>

      <ActionConfirmDialog
        open={confirmLogout}
        title="Sair da conta?"
        description="Você precisará entrar novamente para acessar o painel."
        confirmLabel="Sim, sair"
        cancelLabel="Cancelar"
        isPending={isSigningOut}
        titleId="logout-confirm-title"
        centered
        onConfirm={handleConfirmLogout}
        onCancel={() => !isSigningOut && setConfirmLogout(false)}
      />
    </>
  )
}
