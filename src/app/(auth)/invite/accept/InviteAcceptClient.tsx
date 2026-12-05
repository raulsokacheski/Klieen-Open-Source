'use client'

import Link from 'next/link'
import { useActionState } from 'react'
import { Loader2 } from 'lucide-react'
import { acceptAuthInvite, type AcceptAuthInviteState } from '@/lib/actions/auth-invite'
import { KlieenLogo } from '@/components/brand/KlieenLogo'

type InviteAcceptClientProps = {
  tokenHash: string
  currentEmail: string | null
}

export function InviteAcceptClient({ tokenHash, currentEmail }: InviteAcceptClientProps) {
  const [state, formAction, isPending] = useActionState<AcceptAuthInviteState, FormData>(
    acceptAuthInvite,
    undefined,
  )
  const sessionConflict = Boolean(currentEmail)

  return (
    <div className="min-h-dvh h-full overflow-y-auto overflow-x-hidden bg-[#f7f9fe] text-[#191c1f] flex flex-col">
      <main className="flex-grow flex items-center justify-center w-full min-w-0 px-4 sm:px-6 py-6 sm:py-12 bg-[radial-gradient(circle_at_2px_2px,_#e0e2e7_1px,_transparent_0)] bg-[size:40px_40px]">
        <div className="w-full max-w-[480px] min-w-0">
          <div className="bg-white/80 backdrop-blur-[24px] rounded-xl p-6 sm:p-10 shadow-[0px_4px_20px_rgba(0,80,97,0.06)] relative overflow-hidden w-full">
            <div className="absolute top-0 right-0 w-32 h-32 bg-[#005061]/5 rounded-full -mr-16 -mt-16 blur-3xl pointer-events-none" />
            <div className="relative z-10 min-w-0">
              <header className="mb-8 sm:mb-10 text-center">
                <div className="flex justify-center mb-5 sm:mb-6">
                  <KlieenLogo
                    variant="wordmark"
                    className="h-11 w-auto max-h-12 sm:h-12 sm:max-h-14 max-w-[min(100%,280px)] mx-auto"
                    priority
                  />
                </div>
                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight mb-2">
                  Aceitar convite
                </h1>
                <p className="text-sm sm:text-base text-[#40484f] text-pretty">
                  {sessionConflict
                    ? 'Há uma sessão aberta neste navegador. Confirme se deseja sair dela para aceitar o convite.'
                    : 'Você foi convidado(a) a criar uma conta no KLIEEN. Confirme abaixo para definir sua senha.'}
                </p>
              </header>

              {sessionConflict && (
                <div className="mb-4 p-3 rounded-xl bg-[#fff8f0] border border-[#e6a817]/40 text-[#5c4a1f] text-sm text-pretty">
                  Você está conectado(a) como{' '}
                  <span className="font-semibold">{currentEmail}</span>. Este convite é para outra
                  pessoa. Se continuar, essa sessão será encerrada neste dispositivo.
                </div>
              )}

              {state?.error && (
                <div className="mb-4 p-3 rounded-xl bg-[#ffdad6] border border-[#ba1a1a]/20 text-[#93000a] text-sm text-pretty">
                  {state.error}
                </div>
              )}

              <form action={formAction} className="space-y-4">
                <input type="hidden" name="token_hash" value={tokenHash} />
                {sessionConflict && <input type="hidden" name="sign_out_first" value="1" />}
                <button
                  className="w-full min-h-12 bg-gradient-to-br from-[#005061] to-[#18697d] text-white font-bold py-3.5 sm:py-4 px-6 rounded-xl hover:brightness-110 active:scale-[0.98] transition-all shadow-lg shadow-[#005061]/10 flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                  type="submit"
                  disabled={isPending}
                >
                  {isPending && <Loader2 className="w-5 h-5 animate-spin" />}
                  <span>
                    {isPending
                      ? 'Confirmando…'
                      : sessionConflict
                        ? 'Sair e aceitar o convite'
                        : 'Aceitar convite'}
                  </span>
                </button>
              </form>

              <div className="mt-8 text-center text-sm text-[#40484f]">
                {sessionConflict ? (
                  <Link href="/" className="font-bold text-[#005061] hover:underline cursor-pointer">
                    Cancelar e permanecer nesta conta
                  </Link>
                ) : (
                  <Link href="/login" className="font-bold text-[#005061] hover:underline cursor-pointer">
                    Já tenho conta — entrar
                  </Link>
                )}
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}
