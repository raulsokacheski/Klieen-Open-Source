'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useProfessionalFilter } from './ProfessionalFilterContext'
import { useLinkedDelegationNav } from './LinkedDelegationNavContext'
import { UserPlus, AlertTriangle, RefreshCw } from 'lucide-react'

export function DashboardMainWrapper({ children }: { children: React.ReactNode }) {
  const { selectedProfId, professionals, mounted, lockedProfId } = useProfessionalFilter()
  const { isTempProfessional, isLinkedProfessional } = useLinkedDelegationNav()
  const pathname = usePathname()

  const showCreateOverlay =
    mounted &&
    professionals.length === 0 &&
    pathname !== '/p/dashboard/config/professionals' &&
    !isTempProfessional
  const showSecretariadoEmptyOverlay =
    mounted && isTempProfessional && professionals.length === 0
  // Safety-net: profissionais existem mas seleção null — ignora convidado com lockedProfId
  const showSelectionError =
    mounted &&
    selectedProfId === null &&
    !lockedProfId &&
    professionals.length > 0

  const isFullHeight = pathname === '/p/dashboard/agenda'

  return (
    <div
      className={[
        'flex-1 min-h-0 relative bg-surface dark:bg-surface rounded-2xl mx-2 shadow-ambient touch-pan-y overscroll-y-contain [-webkit-overflow-scrolling:touch]',
        // Mobile: cola no bottom nav (sem faixa cinza) e reserva altura do nav no fluxo
        'mb-2 max-md:mb-0 max-md:rounded-b-none max-md:pb-[calc(4rem+env(safe-area-inset-bottom,0px))]',
        isFullHeight ? 'overflow-hidden flex flex-col' : 'overflow-y-auto',
      ].join(' ')}
    >
      <main
        className={
          isFullHeight
            ? 'flex-1 min-h-0 flex flex-col'
            : [
                'px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom,0px))]',
                'sm:px-6 sm:pt-6 sm:pb-[max(1.5rem,env(safe-area-inset-bottom,0px))]',
                'md:px-8 md:pt-8 md:pb-[max(2rem,env(safe-area-inset-bottom,0px))]',
              ].join(' ')
        }
      >
        {children}
      </main>

      {showSecretariadoEmptyOverlay && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-surface/80 dark:bg-surface/80 backdrop-blur-sm">
          <div className="text-center px-6">
            <div className="w-16 h-16 rounded-2xl bg-primary-fixed/20 dark:bg-primary-fixed/10 flex items-center justify-center mx-auto mb-4">
              <AlertTriangle className="w-8 h-8 text-primary" />
            </div>
            <h2 className="text-base font-bold text-on-surface mb-2">
              Nenhum profissional disponível
            </h2>
            <p className="text-sm text-on-surface-variant max-w-xs">
              Não há profissionais com agenda nas unidades liberadas para o seu secretariado. Peça ao responsável do negócio para revisar unidades e horários.
            </p>
          </div>
        </div>
      )}

      {showCreateOverlay && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-surface/80 dark:bg-surface/80 backdrop-blur-sm">
          <div className="text-center px-6">
            <div className="w-16 h-16 rounded-2xl bg-primary-fixed/20 dark:bg-primary-fixed/10 flex items-center justify-center mx-auto mb-4">
              <UserPlus className="w-8 h-8 text-primary" />
            </div>
            {isLinkedProfessional ? (
              <>
                <h2 className="text-base font-bold text-on-surface mb-2">
                  Nenhum profissional atribuído
                </h2>
                <p className="text-sm text-on-surface-variant max-w-xs">
                  Seu usuário está vinculado ao negócio, mas ainda não foi atribuído a um profissional.
                  Peça ao dono da clínica para finalizar a atribuição.
                </p>
              </>
            ) : (
              <>
                <h2 className="text-base font-bold text-on-surface mb-2">
                  Nenhum profissional cadastrado
                </h2>
                <p className="text-sm text-on-surface-variant max-w-xs mb-5">
                  Cadastre um profissional para começar a usar o painel.
                </p>
                <Link
                  href="/b/dashboard/professionals"
                  className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-on-primary hover:opacity-90 transition-opacity cursor-pointer"
                >
                  <UserPlus className="w-4 h-4" />
                  Cadastrar profissional
                </Link>
              </>
            )}
          </div>
        </div>
      )}

      {showSelectionError && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-surface/80 dark:bg-surface/80 backdrop-blur-sm">
          <div className="text-center px-6">
            <div className="w-16 h-16 rounded-2xl bg-error/10 dark:bg-error/15 flex items-center justify-center mx-auto mb-4">
              <AlertTriangle className="w-8 h-8 text-error" />
            </div>
            <h2 className="text-base font-bold text-on-surface mb-2">
              Nenhum profissional selecionado
            </h2>
            <p className="text-sm text-on-surface-variant max-w-xs mb-5">
              Não foi possível selecionar automaticamente um profissional. Recarregue a página para tentar novamente.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-on-primary hover:opacity-90 transition-opacity cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              Recarregar página
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
