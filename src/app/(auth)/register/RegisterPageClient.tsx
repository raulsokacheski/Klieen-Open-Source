'use client'

import Link from 'next/link'
import { useActionState, useState, type FormEvent, Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import { Building2, Eye, EyeOff, Loader2, User, UserPlus } from 'lucide-react'
import { signUp } from '@/lib/actions/auth'
import { KlieenLogo } from '@/components/brand/KlieenLogo'
import { KlieenCompanyFooter } from '@/components/legal/KlieenCompanyFooter'
import { AuthGoogleSection } from '@/components/auth/AuthGoogleSection'
import { BetaCodeField } from '@/components/auth/BetaCodeField'
import { formatBrazilPhoneInput } from '@/lib/phone/format-brazil-phone-input'
import { normalizeBrazilLocalPhoneDigits } from '@/lib/phone/normalize-brazil-local-phone'

type ActionState = { error: string } | undefined

const inputClassName =
  'w-full min-h-12 bg-[#e6e8ed] border-none rounded-xl px-4 py-3 focus:ring-2 focus:ring-[#005061] transition-all placeholder:text-[#707880]/60'

export function RegisterPageClient({ betaGateEnabled }: { betaGateEnabled: boolean }) {
  return (
    <Suspense fallback={null}>
      <RegisterPageContent betaGateEnabled={betaGateEnabled} />
    </Suspense>
  )
}

function RegisterPageContent({ betaGateEnabled }: { betaGateEnabled: boolean }) {
  const searchParams = useSearchParams()
  const urlMessage = searchParams.get('message')?.trim() ?? ''

  const [isBusiness, setIsBusiness] = useState(false)
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [confirmEmail, setConfirmEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [clientError, setClientError] = useState<string | null>(null)
  const [state, formAction, isPending] = useActionState<ActionState, FormData>(
    signUp,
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
    const phoneNorm = normalizeBrazilLocalPhoneDigits(phone)
    if (!phoneNorm || phoneNorm.length !== 11 || phoneNorm[2] !== '9') {
      e.preventDefault()
      setClientError('Informe um celular válido com DDD (ex.: (41) 99999-9999).')
      return
    }
    const emailNorm = email.trim().toLowerCase()
    const confirmEmailNorm = confirmEmail.trim().toLowerCase()
    if (!emailNorm || emailNorm !== confirmEmailNorm) {
      e.preventDefault()
      setClientError('Os e-mails não coincidem.')
      return
    }
    if (password !== confirmPassword) {
      e.preventDefault()
      setClientError('As senhas não coincidem.')
    }
  }

  return (
    <div className="min-h-dvh h-full overflow-y-auto overflow-x-hidden bg-[#f7f9fe] text-[#191c1f] flex flex-col">
      <main className="flex-grow flex items-center justify-center w-full min-w-0 py-6 sm:py-10 lg:py-12 px-4 sm:px-6 bg-[radial-gradient(circle_at_2px_2px,_#e0e2e7_1px,_transparent_0)] bg-[size:40px_40px]">
        <div className="w-full max-w-6xl min-w-0 mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 md:gap-8 lg:gap-12 items-start lg:items-center">
          <section className="hidden md:flex order-2 lg:order-1 lg:col-span-5 flex-col min-w-0 pr-0 lg:pr-12 text-center lg:text-left" aria-label="Sobre o KLIEEN">
            <h1 className="text-[1.65rem] leading-snug font-extrabold tracking-tight sm:text-3xl md:text-4xl lg:text-5xl lg:tracking-tighter lg:leading-tight text-pretty">
              Do agendamento ao atendimento,{' '}
              <span className="text-[#005061]">sua clínica num lugar só.</span>
            </h1>
            <p className="mt-3 sm:mt-4 text-base sm:text-lg text-[#40484f] leading-relaxed max-w-md mx-auto lg:mx-0">
              Prontuário, WhatsApp automático, financeiro e gestão da equipe — tudo no mesmo painel.
            </p>
          </section>

          <div className="order-1 lg:order-2 lg:col-span-7 min-w-0 w-full">
            <div className="bg-white rounded-2xl sm:rounded-[2rem] p-5 sm:p-8 lg:p-12 shadow-[0px_4px_20px_rgba(0,80,97,0.06)] relative overflow-hidden w-full">
              <div className="absolute -top-24 -right-24 w-48 h-48 sm:w-64 sm:h-64 bg-[#005061]/5 rounded-full blur-3xl pointer-events-none" />
              <div className="relative z-10 min-w-0">
                <p className="flex justify-end text-sm text-[#40484f] m-0 mb-4 sm:mb-3">
                  Já tem conta?{' '}
                  <Link className="font-bold text-[#005061] hover:underline cursor-pointer ml-1" href="/login">
                    Entrar
                  </Link>
                </p>
                <header className="mb-6 sm:mb-10 text-center">
                  <div className="flex justify-center mb-5 sm:mb-6">
                    <KlieenLogo
                      variant="wordmark"
                      className="h-11 w-auto max-h-12 sm:h-12 sm:max-h-14 md:max-h-16 max-w-[min(100%,280px)] mx-auto"
                      priority
                    />
                  </div>
                  <span className="flex flex-col items-center justify-center gap-2 sm:gap-3 mb-3 w-full">
                    {isBusiness ? (
                      <Building2 className="w-7 h-7 sm:w-8 sm:h-8 text-[#005061] shrink-0" aria-hidden />
                    ) : (
                      <UserPlus className="w-7 h-7 sm:w-8 sm:h-8 text-[#005061] shrink-0" aria-hidden />
                    )}
                    <h2 className="text-2xl sm:text-3xl md:text-4xl font-extrabold tracking-tight text-pretty max-w-[20rem] sm:max-w-none">
                      {isBusiness ? 'Crie sua conta empresarial' : 'Crie sua conta'}
                    </h2>
                  </span>
                  <p className="text-sm sm:text-base text-[#40484f] text-pretty px-1 max-w-md mx-auto">
                    {isBusiness
                      ? 'Agenda, equipe e atendimentos da sua clínica em um painel pensado para o seu dia a dia.'
                      : 'Escolha o tipo de conta para começar no KLIEEN.'}
                  </p>
                </header>

                {(urlMessage || state?.error || clientError) && (
                  <div className="mb-5 sm:mb-6 p-3 rounded-xl bg-[#ffdad6] border border-[#ba1a1a]/20 text-[#93000a] text-sm text-pretty">
                    {clientError ?? state?.error ?? urlMessage}
                  </div>
                )}

                {betaGateEnabled && (
                  <div className="mb-5 sm:mb-6 rounded-xl border border-[#005061]/15 bg-[#b2ebff]/30 px-4 py-3 text-sm text-[#004e5f] text-pretty">
                    O KLIEEN está em fase beta. Você precisa de um código de convite para criar sua conta.
                  </div>
                )}

                <form
                  id="register-form"
                  action={formAction}
                  onSubmit={handleSubmit}
                  className="space-y-6 sm:space-y-8"
                >
                  {isBusiness && <input type="hidden" name="register_as_business" value="true" />}

                  {betaGateEnabled ? <BetaCodeField /> : null}

                  <div className="grid grid-cols-2 gap-2 sm:gap-4 p-1 bg-[#f2f3f8] rounded-2xl">
                    <label className="relative cursor-pointer min-h-11">
                      <input
                        checked={!isBusiness}
                        className="peer sr-only"
                        name="account_type"
                        type="radio"
                        value="individual"
                        onChange={() => setIsBusiness(false)}
                      />
                      <div
                        className={`flex flex-col items-center justify-center min-h-20 sm:min-h-[5.5rem] py-3 sm:py-4 rounded-xl transition-all ${!isBusiness ? 'bg-white shadow-sm' : ''}`}
                      >
                        <div
                          className={`mb-1.5 sm:mb-2 rounded-xl p-2 sm:p-2.5 ${!isBusiness ? 'bg-[#bee8dc] text-[#274e45]' : 'bg-[#e6e8ed]/80 text-[#707880]'}`}
                        >
                          <User className="w-5 h-5 sm:w-6 sm:h-6" strokeWidth={2} />
                        </div>
                        <span className="text-xs sm:text-sm font-semibold">Pessoal</span>
                      </div>
                    </label>
                    <label className="relative cursor-pointer min-h-11">
                      <input
                        checked={isBusiness}
                        className="peer sr-only"
                        name="account_type"
                        type="radio"
                        value="business"
                        onChange={() => setIsBusiness(true)}
                      />
                      <div
                        className={`flex flex-col items-center justify-center min-h-20 sm:min-h-[5.5rem] py-3 sm:py-4 rounded-xl transition-all ${isBusiness ? 'bg-white shadow-sm' : ''}`}
                      >
                        <div
                          className={`mb-1.5 sm:mb-2 rounded-xl p-2 sm:p-2.5 ${isBusiness ? 'bg-[#b2ebff] text-[#004e5f]' : 'bg-[#e6e8ed]/80 text-[#707880]'}`}
                        >
                          <Building2 className="w-5 h-5 sm:w-6 sm:h-6" strokeWidth={2} />
                        </div>
                        <span className="text-xs sm:text-sm font-semibold">Empresa</span>
                      </div>
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6">
                    <div className="space-y-2 min-w-0">
                      <label className="text-sm font-medium text-[#40484f] px-1" htmlFor="name">
                        Nome completo
                      </label>
                      <input
                        id="name"
                        name="name"
                        className={inputClassName}
                        placeholder="Maria Silva"
                        type="text"
                        required
                        autoComplete="name"
                        autoCapitalize="none"
                        autoCorrect="off"
                        spellCheck={false}
                      />
                    </div>
                    <div className="space-y-2 min-w-0">
                      <label className="text-sm font-medium text-[#40484f] px-1" htmlFor="phone">
                        Telefone
                      </label>
                      <input
                        id="phone"
                        name="phone"
                        className={inputClassName}
                        placeholder="(41) 99999-9999"
                        type="tel"
                        required
                        autoComplete="tel"
                        inputMode="numeric"
                        value={phone}
                        onChange={(e) => setPhone(formatBrazilPhoneInput(e.target.value))}
                      />
                    </div>
                    <div className="space-y-2 min-w-0">
                      <label className="text-sm font-medium text-[#40484f] px-1" htmlFor="email">
                        E-mail
                      </label>
                      <input
                        id="email"
                        name="email"
                        className={inputClassName}
                        placeholder="voce@clinica.com.br"
                        type="text"
                        inputMode="email"
                        required
                        autoComplete="email"
                        autoCapitalize="none"
                        autoCorrect="off"
                        spellCheck={false}
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                      />
                    </div>
                    <div className="space-y-2 min-w-0">
                      <label className="text-sm font-medium text-[#40484f] px-1" htmlFor="confirm_email">
                        Confirmar e-mail
                      </label>
                      <input
                        id="confirm_email"
                        name="confirm_email"
                        className={inputClassName}
                        placeholder="voce@clinica.com.br"
                        type="text"
                        inputMode="email"
                        required
                        autoComplete="email"
                        autoCapitalize="none"
                        autoCorrect="off"
                        spellCheck={false}
                        value={confirmEmail}
                        onChange={(e) => setConfirmEmail(e.target.value)}
                      />
                      {confirmEmail && (
                        <p
                          className={`text-xs px-1 ${
                            confirmEmail.trim().toLowerCase() === email.trim().toLowerCase()
                              ? 'text-green-600'
                              : 'text-[#93000a]'
                          }`}
                        >
                          {confirmEmail.trim().toLowerCase() === email.trim().toLowerCase()
                            ? '✓ E-mails coincidem'
                            : '✗ Os e-mails não coincidem'}
                        </p>
                      )}
                    </div>
                    <div className="space-y-2 min-w-0 sm:col-span-2">
                      <label className="text-sm font-medium text-[#40484f] px-1" htmlFor="password">
                        Senha
                      </label>
                      <div className="relative">
                        <input
                          id="password"
                          name="password"
                          className={`${inputClassName} pr-12`}
                          placeholder="••••••••"
                          type={showPassword ? 'text' : 'password'}
                          required
                          minLength={8}
                          autoComplete="new-password"
                          autoCapitalize="none"
                          autoCorrect="off"
                          spellCheck={false}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                        />
                        <button
                          type="button"
                          className="absolute inset-y-0 right-0 flex items-center min-w-11 justify-center pr-3 text-[#707880] hover:text-[#005061] cursor-pointer"
                          onClick={() => setShowPassword((v) => !v)}
                          aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                        >
                          {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                        </button>
                      </div>
                      {password ? (
                        <div className="space-y-2 pt-1">
                          <div className="flex gap-1">
                            {[1, 2, 3, 4, 5].map((i) => (
                              <div
                                key={i}
                                className={`h-1.5 flex-1 rounded-full transition-colors ${
                                  i <= pwdScore ? pwdStrengthColor : 'bg-[#e6e8ed]'
                                }`}
                              />
                            ))}
                          </div>
                          <div className="grid grid-cols-1 min-[380px]:grid-cols-2 gap-x-4 gap-y-0.5 text-xs">
                            <span className={pwdChecks.lower ? 'text-green-600' : 'text-[#707880]'}>
                              {pwdChecks.lower ? '✓' : '○'} Letra minúscula
                            </span>
                            <span className={pwdChecks.upper ? 'text-green-600' : 'text-[#707880]'}>
                              {pwdChecks.upper ? '✓' : '○'} Letra maiúscula
                            </span>
                            <span className={pwdChecks.digit ? 'text-green-600' : 'text-[#707880]'}>
                              {pwdChecks.digit ? '✓' : '○'} Número
                            </span>
                            <span className={pwdChecks.symbol ? 'text-green-600' : 'text-[#707880]'}>
                              {pwdChecks.symbol ? '✓' : '○'} Símbolo (!@#…)
                            </span>
                            <span
                              className={`min-[380px]:col-span-2 ${pwdChecks.length ? 'text-green-600' : 'text-[#707880]'}`}
                            >
                              {pwdChecks.length ? '✓' : '○'} Mínimo 8 caracteres
                            </span>
                          </div>
                        </div>
                      ) : (
                        <p className="text-xs text-[#707880] px-1 text-pretty">
                          Minúsculas, maiúsculas, números e símbolos (obrigatório)
                        </p>
                      )}
                    </div>
                    <div className="space-y-2 min-w-0 sm:col-span-2">
                      <label className="text-sm font-medium text-[#40484f] px-1" htmlFor="confirm_password">
                        Confirmar senha
                      </label>
                      <div className="relative">
                        <input
                          id="confirm_password"
                          className={`${inputClassName} pr-12`}
                          placeholder="••••••••"
                          type={showConfirmPassword ? 'text' : 'password'}
                          autoComplete="new-password"
                          autoCapitalize="none"
                          autoCorrect="off"
                          spellCheck={false}
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                        />
                        <button
                          type="button"
                          className="absolute inset-y-0 right-0 flex items-center min-w-11 justify-center pr-3 text-[#707880] hover:text-[#005061] cursor-pointer"
                          onClick={() => setShowConfirmPassword((v) => !v)}
                          aria-label={
                            showConfirmPassword ? 'Ocultar confirmação de senha' : 'Mostrar confirmação de senha'
                          }
                        >
                          {showConfirmPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                        </button>
                      </div>
                      {confirmPassword && (
                        <p
                          className={`text-xs px-1 ${
                            confirmPassword === password ? 'text-green-600' : 'text-[#93000a]'
                          }`}
                        >
                          {confirmPassword === password ? '✓ Senhas coincidem' : '✗ As senhas não coincidem'}
                        </p>
                      )}
                    </div>
                  </div>

                  {isBusiness && (
                    <div className="rounded-xl bg-[#b2ebff]/40 border border-[#005061]/15 px-4 py-3 text-sm text-[#40484f] leading-relaxed text-pretty">
                      Depois de criar sua conta, você completa o cadastro do negócio (clínica, documento e endereço).
                    </div>
                  )}

                  <div className="flex items-start gap-3 px-1 pt-1">
                    <div className="flex shrink-0 items-center pt-0.5">
                      <input
                        id="accepted_terms"
                        name="accepted_terms"
                        className="w-5 h-5 min-w-5 rounded-md border-[#c0c7d0] text-[#005061] focus:ring-[#005061] bg-[#e6e8ed] cursor-pointer"
                        type="checkbox"
                        required
                      />
                    </div>
                    <div className="min-w-0 flex-1 text-sm text-[#40484f] leading-relaxed text-pretty">
                      Eu concordo com os{' '}
                      <Link
                        className="text-[#005061] font-semibold hover:underline cursor-pointer"
                        href="/termos-de-uso"
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Termos de Uso
                      </Link>{' '}
                      e com a{' '}
                      <Link
                        className="text-[#005061] font-semibold hover:underline cursor-pointer"
                        href="/politica-de-privacidade"
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Política de Privacidade
                      </Link>{' '}
                      do KLIEEN.
                    </div>
                  </div>

                </form>

                <div className="w-full max-w-sm mx-auto mt-4 sm:mt-5 flex flex-col gap-3 sm:gap-4">
                  <button
                    form="register-form"
                    className="w-full min-h-12 bg-gradient-to-br from-[#005061] to-[#18697d] text-white font-bold py-3.5 sm:py-4 rounded-xl text-base sm:text-lg hover:brightness-110 active:scale-[0.98] transition-all flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer shadow-lg shadow-[#005061]/10"
                    type="submit"
                    disabled={isPending}
                  >
                    {isPending ? <Loader2 className="w-5 h-5 animate-spin" /> : <span>Criar conta</span>}
                    {!isPending && <span aria-hidden="true">→</span>}
                  </button>

                  <AuthGoogleSection
                    next="/home"
                    compact
                    labelClassName="bg-white"
                    betaGateEnabled={betaGateEnabled}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      <footer className="w-full shrink-0 border-t border-[#c0c7d0]/15 bg-[#f7f9fe] flex flex-col md:flex-row justify-between items-center gap-4 px-4 sm:px-8 lg:px-12 py-6 sm:py-8 pb-[max(1.5rem,env(safe-area-inset-bottom,0px))] text-sm leading-relaxed text-[#40484f] text-center md:text-left">
        <KlieenCompanyFooter
          className="md:mb-0"
          copyrightClassName="text-inherit"
          developerClassName="mt-1 text-[11px] text-[#707880]"
        />
        <div className="flex gap-4 sm:gap-6 md:gap-8 flex-wrap justify-center md:justify-end">
          <Link
            className="hover:text-[#005061] underline transition-all opacity-80 hover:opacity-100"
            href="/politica-de-privacidade"
          >
            Política de Privacidade
          </Link>
          <Link
            className="hover:text-[#005061] underline transition-all opacity-80 hover:opacity-100"
            href="/termos-de-uso"
          >
            Termos de Uso
          </Link>
          <Link
            className="hover:text-[#005061] underline transition-all opacity-80 hover:opacity-100 cursor-pointer"
            href="/politica-de-cookies"
          >
            Política de Cookies
          </Link>
          <a className="hover:text-[#005061] underline transition-all opacity-80 hover:opacity-100" href="#">
            Acessibilidade
          </a>
        </div>
      </footer>
    </div>
  )
}
