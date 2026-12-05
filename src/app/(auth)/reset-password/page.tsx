'use client'

import { useActionState, useState, type FormEvent, Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import { Eye, EyeOff, Loader2, Lock } from 'lucide-react'
import { abandonPasswordRecovery, updatePassword, type UpdatePasswordState } from '@/lib/actions/auth'
import { KlieenLogo } from '@/components/brand/KlieenLogo'

function ResetPasswordForm() {
  const searchParams = useSearchParams()
  const fromInvite = searchParams.get('from') === 'invite'
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [clientError, setClientError] = useState<string | null>(null)
  const [state, formAction, isPending] = useActionState<UpdatePasswordState, FormData>(
    updatePassword,
    undefined
  )

  const pwdChecks = {
    lower: /[a-z]/.test(password),
    upper: /[A-Z]/.test(password),
    digit: /[0-9]/.test(password),
    symbol: /[^a-zA-Z0-9]/.test(password),
    length: password.length >= 8,
  }
  const pwdScore = Object.values(pwdChecks).filter(Boolean).length
  const pwdStrengthColor =
    pwdScore <= 2 ? 'bg-red-500' :
    pwdScore <= 3 ? 'bg-orange-400' :
    pwdScore === 4 ? 'bg-yellow-400' : 'bg-green-500'

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    setClientError(null)
    if (password !== confirmPassword) {
      e.preventDefault()
      setClientError('As senhas não coincidem.')
    }
  }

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
                  {fromInvite ? 'Crie sua senha' : 'Nova senha'}
                </h1>
                <p className="text-sm sm:text-base text-[#40484f] text-pretty">
                  {fromInvite
                    ? 'Defina uma senha para acessar o KLIEEN com este convite.'
                    : 'Defina uma nova senha para acessar sua conta.'}
                </p>
              </header>

              {(clientError || state?.error) && (
                <div className="mb-4 p-3 rounded-xl bg-[#ffdad6] border border-[#ba1a1a]/20 text-[#93000a] text-sm text-pretty">
                  {clientError ?? state?.error}
                </div>
              )}

              <form action={formAction} className="space-y-6" onSubmit={handleSubmit}>
                {fromInvite && <input type="hidden" name="from" value="invite" />}
                <div className="space-y-2">
                  <label className="block text-sm font-semibold text-[#40484f] ml-1" htmlFor="password">
                    {fromInvite ? 'Senha' : 'Nova senha'}
                  </label>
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
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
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
                  {password.length > 0 && (
                    <div className="mt-2 space-y-2">
                      <div className="flex gap-1 h-1">
                        {[1, 2, 3, 4, 5].map((i) => (
                          <div
                            key={i}
                            className={`flex-1 rounded-full transition-colors ${i <= pwdScore ? pwdStrengthColor : 'bg-[#e6e8ed]'}`}
                          />
                        ))}
                      </div>
                      <ul className="text-xs text-[#707880] space-y-0.5 ml-1">
                        <li className={pwdChecks.length ? 'text-green-700' : ''}>Mínimo 8 caracteres</li>
                        <li className={pwdChecks.lower ? 'text-green-700' : ''}>Uma letra minúscula</li>
                        <li className={pwdChecks.upper ? 'text-green-700' : ''}>Uma letra maiúscula</li>
                        <li className={pwdChecks.digit ? 'text-green-700' : ''}>Um número</li>
                        <li className={pwdChecks.symbol ? 'text-green-700' : ''}>Um símbolo</li>
                      </ul>
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <label className="block text-sm font-semibold text-[#40484f] ml-1" htmlFor="confirm_password">
                    Confirmar senha
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-[#707880]">
                      <Lock className="w-5 h-5" />
                    </div>
                    <input
                      className="block w-full min-h-12 pl-11 pr-12 py-3 bg-[#e6e8ed] border-none rounded-lg focus:ring-2 focus:ring-[#005061] text-[#191c1f] placeholder:text-[#707880] transition-all duration-200"
                      id="confirm_password"
                      name="confirm_password"
                      placeholder="••••••••"
                      type={showConfirmPassword ? 'text' : 'password'}
                      required
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                    />
                    <button
                      className="absolute inset-y-0 right-0 min-w-11 flex items-center justify-center pr-3 text-[#707880] hover:text-[#005061] cursor-pointer"
                      type="button"
                      onClick={() => setShowConfirmPassword((v) => !v)}
                      aria-label={showConfirmPassword ? 'Ocultar confirmação' : 'Mostrar confirmação'}
                    >
                      {showConfirmPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                    </button>
                  </div>
                </div>

                <button
                  className="w-full min-h-12 bg-gradient-to-br from-[#005061] to-[#18697d] text-white font-bold py-3.5 sm:py-4 px-6 rounded-xl hover:brightness-110 active:scale-[0.98] transition-all shadow-lg shadow-[#005061]/10 flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                  type="submit"
                  disabled={isPending}
                >
                  {isPending && <Loader2 className="w-5 h-5 animate-spin" />}
                  <span>{isPending ? 'Salvando...' : fromInvite ? 'Criar senha e continuar' : 'Salvar nova senha'}</span>
                </button>
              </form>

              {!fromInvite && (
                <div className="mt-8 text-center text-sm text-[#40484f]">
                  Link expirado?
                  <form action={abandonPasswordRecovery} className="inline">
                    <button
                      type="submit"
                      className="font-bold text-[#005061] hover:underline ml-1 cursor-pointer"
                    >
                      Solicitar novo link
                    </button>
                  </form>
                </div>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={null}>
      <ResetPasswordForm />
    </Suspense>
  )
}
