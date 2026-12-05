'use client'

import Link from 'next/link'
import { useActionState } from 'react'
import { Loader2 } from 'lucide-react'
import {
  confirmAuthLink,
  type AuthConfirmLinkType,
  type ConfirmAuthLinkState,
} from '@/lib/actions/auth-confirm-link'
import { KlieenLogo } from '@/components/brand/KlieenLogo'

const COPY: Record<
  AuthConfirmLinkType,
  { title: string; body: string; cta: string; pending: string }
> = {
  recovery: {
    title: 'Redefinir senha',
    body: 'Confirme abaixo para continuar e criar uma nova senha. Este passo evita que o link expire ao abrir o e-mail.',
    cta: 'Continuar para nova senha',
    pending: 'Validando…',
  },
  signup: {
    title: 'Confirmar e-mail',
    body: 'Confirme abaixo para ativar sua conta. Este passo evita que o link expire ao abrir o e-mail.',
    cta: 'Confirmar meu e-mail',
    pending: 'Confirmando…',
  },
  email_change: {
    title: 'Confirmar novo e-mail',
    body: 'Confirme abaixo para concluir a alteração do e-mail da conta.',
    cta: 'Confirmar alteração',
    pending: 'Confirmando…',
  },
}

type ConfirmLinkClientProps = {
  tokenHash: string
  type: AuthConfirmLinkType
}

export function ConfirmLinkClient({ tokenHash, type }: ConfirmLinkClientProps) {
  const [state, formAction, isPending] = useActionState<ConfirmAuthLinkState, FormData>(
    confirmAuthLink,
    undefined,
  )
  const copy = COPY[type]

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
                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight mb-2">{copy.title}</h1>
                <p className="text-sm sm:text-base text-[#40484f] text-pretty">{copy.body}</p>
              </header>

              {state?.error && (
                <div className="mb-4 p-3 rounded-xl bg-[#ffdad6] border border-[#ba1a1a]/20 text-[#93000a] text-sm text-pretty">
                  {state.error}
                </div>
              )}

              <form action={formAction} className="space-y-4">
                <input type="hidden" name="token_hash" value={tokenHash} />
                <input type="hidden" name="type" value={type} />
                <button
                  className="w-full min-h-12 bg-gradient-to-br from-[#005061] to-[#18697d] text-white font-bold py-3.5 sm:py-4 px-6 rounded-xl hover:brightness-110 active:scale-[0.98] transition-all shadow-lg shadow-[#005061]/10 flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                  type="submit"
                  disabled={isPending}
                >
                  {isPending && <Loader2 className="w-5 h-5 animate-spin" />}
                  <span>{isPending ? copy.pending : copy.cta}</span>
                </button>
              </form>

              <div className="mt-8 text-center text-sm text-[#40484f]">
                <Link href="/login" className="font-bold text-[#005061] hover:underline cursor-pointer">
                  Voltar ao login
                </Link>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}
