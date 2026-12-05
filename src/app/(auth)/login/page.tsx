'use client'

import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useActionState, useState, Suspense } from 'react'
import { Eye, EyeOff, Loader2, Lock, Mail } from 'lucide-react'
import { signIn } from '@/lib/actions/auth'
import { KlieenLogo } from '@/components/brand/KlieenLogo'
import { KlieenCompanyFooter } from '@/components/legal/KlieenCompanyFooter'
import { AuthFooterDivider, AuthGoogleSection } from '@/components/auth/AuthGoogleSection'

type ActionState = { error: string } | undefined

function LoginForm() {
  const searchParams = useSearchParams()
  const message = searchParams.get('message')
  const next = searchParams.get('next')
  const [showPassword, setShowPassword] = useState(false)
  const [state, formAction, isPending] = useActionState<ActionState, FormData>(
    signIn,
    undefined
  )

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
                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight mb-2">Bem-vindo de volta</h1>
                <p className="text-sm sm:text-base text-[#40484f] text-pretty">
                  Entre para gerenciar seus agendamentos e atendimentos.
                </p>
              </header>

              {message && (
                <div className="mb-4 p-3 rounded-xl bg-[#b2ebff]/40 border border-[#8bd1e8] text-[#004e5f] text-sm text-pretty">
                  {message}
                </div>
              )}

              {state?.error && (
                <div className="mb-4 p-3 rounded-xl bg-[#ffdad6] border border-[#ba1a1a]/20 text-[#93000a] text-sm text-pretty">
                  {state.error}
                </div>
              )}

              <form action={formAction} className="space-y-6">
                {next && <input type="hidden" name="next" value={next} />}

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

                <div className="space-y-2">
                  <div className="flex justify-between items-center ml-1 gap-2">
                    <label className="block text-sm font-semibold text-[#40484f]" htmlFor="password">
                      Senha
                    </label>
                    <Link
                      className="text-xs font-bold text-[#005061] hover:underline transition-all shrink-0"
                      href="/forgot-password"
                    >
                      Esqueci minha senha
                    </Link>
                  </div>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-[#707880]">
                      <Lock className="w-5 h-5" />
                    </div>
                    <input
                      className="block w-full min-h-12 pl-11 pr-12 py-3 bg-[#e6e8ed] border-none rounded-lg focus:ring-2 focus:ring-[#005061] text-[#191c1f] placeholder:text-[#707880] transition-all duration-200"
                      id="password"
                      name="password"
                      placeholder="••••••••"
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                    />
                    <button
                      className="absolute inset-y-0 right-0 min-w-11 flex items-center justify-center pr-3 text-[#707880] hover:text-[#005061] cursor-pointer"
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                    >
                      {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                    </button>
                  </div>
                </div>

                <div className="flex items-center space-x-3 ml-1">
                  <input
                    className="h-5 w-5 min-w-5 rounded border-[#c0c7d0] text-[#005061] focus:ring-[#005061]/20 bg-[#e6e8ed] cursor-pointer"
                    id="remember"
                    name="remember"
                    type="checkbox"
                  />
                  <label className="text-sm font-medium text-[#40484f] cursor-pointer select-none" htmlFor="remember">
                    Manter sessão neste dispositivo
                  </label>
                </div>

                <button
                  className="w-full min-h-12 bg-gradient-to-br from-[#005061] to-[#18697d] text-white font-bold py-3.5 sm:py-4 px-6 rounded-xl hover:brightness-110 active:scale-[0.98] transition-all shadow-lg shadow-[#005061]/10 flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                  type="submit"
                  disabled={isPending}
                >
                  {isPending && <Loader2 className="w-5 h-5 animate-spin" />}
                  <span>{isPending ? 'Entrando...' : 'Entrar'}</span>
                </button>
              </form>

              <AuthGoogleSection next={next} />

              <AuthFooterDivider />
              <p className="text-center text-sm text-[#40484f] m-0">
                Ainda não tem conta?
                <Link className="font-bold text-[#005061] hover:underline ml-1" href="/register">
                  Criar conta
                </Link>
              </p>
            </div>
          </div>
        </div>
      </main>

      <footer className="w-full shrink-0 border-t border-[#c0c7d0]/15 bg-[#f7f9fe] flex flex-col md:flex-row justify-between items-center gap-4 px-4 sm:px-8 lg:px-12 py-6 sm:py-8 pb-[max(1.5rem,env(safe-area-inset-bottom,0px))] text-sm leading-relaxed text-center md:text-left">
        <KlieenCompanyFooter
          className="text-[#40484f] md:mb-0"
          copyrightClassName="text-[#40484f]"
          developerClassName="mt-1 text-[11px] text-[#707880]"
        />
        <div className="flex flex-wrap justify-center md:justify-end gap-4 sm:gap-6">
          <Link
            className="text-[#40484f] hover:text-[#005061] underline transition-all opacity-80 hover:opacity-100"
            href="/politica-de-privacidade"
          >
            Política de Privacidade
          </Link>
          <Link
            className="text-[#40484f] hover:text-[#005061] underline transition-all opacity-80 hover:opacity-100"
            href="/termos-de-uso"
          >
            Termos de Uso
          </Link>
          <Link
            className="text-[#40484f] hover:text-[#005061] underline transition-all opacity-80 hover:opacity-100 cursor-pointer"
            href="/politica-de-cookies"
          >
            Política de Cookies
          </Link>
          <a className="text-[#40484f] hover:text-[#005061] underline transition-all opacity-80 hover:opacity-100" href="#">
            Acessibilidade
          </a>
        </div>
      </footer>
    </div>
  )
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  )
}
