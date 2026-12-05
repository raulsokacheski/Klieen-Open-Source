'use client'

import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { Suspense } from 'react'
import { ArrowLeft, Loader2, Mail } from 'lucide-react'
import { KlieenLogo } from '@/components/brand/KlieenLogo'

/** Só aceita path relativo de reset local (o servidor já filtra por modo log). */
function safeLocalResetLink(raw: string): string | null {
  if (!raw.startsWith('/auth/local-reset?token=')) return null
  if (raw.includes('//') || raw.includes('\\')) return null
  return raw
}

function ForgotPasswordForm() {
  const searchParams = useSearchParams()
  const sent = searchParams.get('sent') === '1'
  const error = searchParams.get('error')
  const localLink = safeLocalResetLink(searchParams.get('link') ?? '')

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
                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight mb-2">Recuperar senha</h1>
                <p className="text-sm sm:text-base text-[#40484f] text-pretty">
                  Informe o e-mail da sua conta. Enviaremos um link para definir uma nova senha.
                </p>
              </header>

              {error && (
                <div className="mb-4 p-3 rounded-xl bg-[#ffdad6] border border-[#ba1a1a]/20 text-[#93000a] text-sm text-pretty">
                  {error}
                </div>
              )}

              {sent ? (
                <div className="space-y-6">
                  <div className="p-4 rounded-xl bg-[#b2ebff]/40 border border-[#8bd1e8] text-[#004e5f] text-sm text-pretty">
                    Se existir uma conta com esse e-mail, você receberá um link de recuperação em alguns minutos.
                    Verifique também a pasta de spam.
                  </div>
                  {localLink ? (
                    <Link
                      className="block text-center text-sm font-bold text-[#005061] hover:underline cursor-pointer"
                      href={localLink}
                    >
                      Definir nova senha neste ambiente
                    </Link>
                  ) : null}
                  <Link
                    className="w-full min-h-12 flex items-center justify-center gap-2 bg-gradient-to-br from-[#005061] to-[#18697d] text-white font-bold py-3.5 px-6 rounded-xl hover:brightness-110 transition-all cursor-pointer"
                    href="/login"
                  >
                    Voltar ao login
                  </Link>
                </div>
              ) : (
                <form action="/api/auth/forgot-password" method="POST" className="space-y-6">
                  <div className="space-y-2">
                    <label className="block text-sm font-semibold text-[#40484f] ml-1" htmlFor="email">
                      E-mail
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-[#707880]">
                        <Mail className="w-5 h-5" />
                      </div>
                      <input
                        className="block w-full min-h-12 pl-11 pr-4 py-3 bg-[#e6e8ed] border-none rounded-lg focus:ring-2 focus:ring-[#005061] text-[#191c1f] placeholder:text-[#707880] transition-all duration-200"
                        id="email"
                        name="email"
                        placeholder="voce@clinica.com.br"
                        type="email"
                        required
                        autoComplete="email"
                      />
                    </div>
                  </div>

                  <button
                    className="w-full min-h-12 bg-gradient-to-br from-[#005061] to-[#18697d] text-white font-bold py-3.5 sm:py-4 px-6 rounded-xl hover:brightness-110 active:scale-[0.98] transition-all shadow-lg shadow-[#005061]/10 flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                    type="submit"
                  >
                    <span>Enviar link de recuperação</span>
                  </button>
                </form>
              )}

              {!sent && (
                <p className="mt-8 text-center">
                  <Link
                    className="inline-flex items-center gap-2 text-sm font-bold text-[#005061] hover:underline cursor-pointer"
                    href="/login"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    Voltar ao login
                  </Link>
                </p>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}

export default function ForgotPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-dvh flex items-center justify-center bg-[#f7f9fe]">
          <Loader2 className="w-8 h-8 animate-spin text-[#005061]" />
        </div>
      }
    >
      <ForgotPasswordForm />
    </Suspense>
  )
}
