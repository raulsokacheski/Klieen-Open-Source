'use client'

import { useActionState, useEffect, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowLeft, ArrowLeftRight, Lightbulb, Loader2, MonitorSmartphone } from 'lucide-react'
import {
  sendMfaLoginEmailOtp,
  verifyMfaLogin,
  verifyMfaLoginBackupCode,
  verifyMfaLoginEmailOtp,
  type MfaActionState,
  type MfaEmailOtpSendState,
} from '@/lib/actions/mfa'
import { signOutSession } from '@/lib/actions/auth'
import { KlieenLogo } from '@/components/brand/KlieenLogo'
import { maskLoginEmail } from '@/lib/auth/mask-email'

type Props = {
  totpEnabled: boolean
  emailEnabled: boolean
  loginEmail: string
  next: string | null
}

type TotpView = 'app' | 'backup' | 'email'

export function MfaLoginForm({ totpEnabled, emailEnabled, loginEmail, next }: Props) {
  const router = useRouter()
  const [totpView, setTotpView] = useState<TotpView>('app')
  const [emailSent, setEmailSent] = useState(false)
  const [sendError, setSendError] = useState<string | null>(null)
  const [isSending, startSendTransition] = useTransition()

  const [totpState, totpAction, totpPending] = useActionState<MfaActionState, FormData>(
    verifyMfaLogin,
    undefined,
  )
  const [backupState, backupAction, backupPending] = useActionState<MfaActionState, FormData>(
    verifyMfaLoginBackupCode,
    undefined,
  )
  const [emailState, emailAction, emailPending] = useActionState<MfaActionState, FormData>(
    verifyMfaLoginEmailOtp,
    undefined,
  )

  const showEmailFlow = emailEnabled && (!totpEnabled || totpView === 'email')
  const maskedEmail = maskLoginEmail(loginEmail)

  const headerTitle = showEmailFlow
    ? emailSent || !totpEnabled
      ? 'Confirme seu e-mail'
      : 'Código por e-mail'
    : 'Verificação em duas etapas'

  const headerDescription = showEmailFlow
    ? emailSent
      ? `Digite o código enviado para ${maskedEmail}.`
      : `Para sua segurança, enviaremos um código de acesso para ${maskedEmail}.`
    : totpView === 'backup'
      ? 'Use um código de backup de uso único.'
      : 'Informe o código de 6 dígitos do app autenticador.'

  const activeState = showEmailFlow
    ? emailState
    : totpView === 'backup'
      ? backupState
      : totpState
  const isPending = showEmailFlow
    ? emailPending
    : totpView === 'backup'
      ? backupPending
      : totpPending

  useEffect(() => {
    for (const state of [totpState, backupState, emailState]) {
      if (state && 'success' in state && state.success && state.redirectTo) {
        router.replace(state.redirectTo)
        return
      }
    }
  }, [totpState, backupState, emailState, router])

  function handleSendEmail() {
    setSendError(null)
    startSendTransition(async () => {
      const result: MfaEmailOtpSendState = await sendMfaLoginEmailOtp()
      if (result && 'error' in result) {
        setSendError(result.error)
        setEmailSent(false)
        return
      }
      setEmailSent(true)
    })
  }

  return (
    <div className="min-h-dvh h-full overflow-y-auto overflow-x-hidden bg-[#f7f9fe] text-[#191c1f] flex flex-col">
      <main className="flex-grow flex items-center justify-center w-full min-w-0 px-4 sm:px-6 py-6 sm:py-12 bg-[radial-gradient(circle_at_2px_2px,_#e0e2e7_1px,_transparent_0)] bg-[size:40px_40px]">
        <div className="w-full max-w-[480px] min-w-0">
          <div className="bg-white/80 backdrop-blur-[24px] rounded-xl p-6 sm:p-10 shadow-[0px_4px_20px_rgba(0,80,97,0.06)] relative overflow-hidden w-full">
            <div className="absolute top-0 right-0 w-32 h-32 bg-[#005061]/5 rounded-full -mr-16 -mt-16 blur-3xl pointer-events-none" />
            <div className="relative z-10 min-w-0">
              <header className="mb-6 sm:mb-8 text-center">
                <div className="flex justify-center mb-5 sm:mb-6">
                  <KlieenLogo
                    variant="wordmark"
                    className="h-11 w-auto max-h-12 sm:h-12 sm:max-h-14 max-w-[min(100%,280px)] mx-auto"
                    priority
                  />
                </div>
                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight mb-2">
                  {headerTitle}
                </h1>
                <p className="text-sm sm:text-base text-[#40484f] text-pretty">{headerDescription}</p>
              </header>

              {totpEnabled && totpView !== 'app' && (
                <button
                  type="button"
                  onClick={() => {
                    setTotpView('app')
                    setEmailSent(false)
                    setSendError(null)
                  }}
                  className="mb-4 flex cursor-pointer items-center gap-1.5 text-sm font-semibold text-[#005061] hover:underline"
                >
                  <ArrowLeft className="h-4 w-4" aria-hidden />
                  Voltar ao app autenticador
                </button>
              )}

              {activeState && 'error' in activeState && !showEmailFlow && (
                <div className="mb-4 p-3 rounded-xl bg-[#ffdad6] border border-[#ba1a1a]/20 text-[#93000a] text-sm text-pretty">
                  {activeState.error}
                </div>
              )}

              {totpEnabled && totpView === 'app' && (
                <>
                  <form action={totpAction} className="space-y-6">
                    {next && <input type="hidden" name="next" value={next} />}
                    <div className="space-y-2">
                      <label className="block text-sm font-semibold text-[#40484f] ml-1" htmlFor="mfa_code">
                        Código do autenticador
                      </label>
                      <input
                        className="block w-full min-h-12 px-4 py-3 bg-[#e6e8ed] border-none rounded-lg focus:ring-2 focus:ring-[#005061] text-[#191c1f] placeholder:text-[#707880] transition-all duration-200 text-center tracking-[0.3em] font-mono"
                        id="mfa_code"
                        name="code"
                        placeholder="000000"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        pattern="\d{6}"
                        maxLength={6}
                        required
                        autoFocus
                      />
                    </div>
                    <div className="rounded-xl border border-[#e0e2e7] bg-gradient-to-b from-white to-[#f7f9fe] px-3.5 py-3 text-center shadow-[0px_2px_12px_rgba(0,80,97,0.04)] transition-all duration-200 hover:border-[#005061]/30 hover:shadow-[0px_4px_16px_rgba(0,80,97,0.08)] has-[:checked]:border-[#005061]/45 has-[:checked]:bg-[#005061]/[0.06] has-[:checked]:shadow-[0px_4px_18px_rgba(0,80,97,0.12)]">
                      <div className="flex items-center justify-center gap-2.5">
                        <input
                          className="h-4 w-4 min-w-4 shrink-0 rounded border-[#c0c7d0] text-[#005061] focus:ring-[#005061]/20 bg-[#e6e8ed] cursor-pointer"
                          id="trust_device"
                          name="trust_device"
                          type="checkbox"
                        />
                        <label
                          className="inline-flex cursor-pointer select-none items-center gap-1.5 text-xs font-semibold text-[#40484f] transition-colors duration-200"
                          htmlFor="trust_device"
                        >
                          <MonitorSmartphone className="h-3.5 w-3.5 text-[#707880] transition-colors duration-200" aria-hidden />
                          Confiar neste dispositivo por 30 dias
                        </label>
                      </div>
                      <p className="mt-1.5 text-[11px] leading-relaxed text-[#707880]">
                        Ao ativar, a verificação em duas etapas não será solicitada neste navegador por 30 dias.
                      </p>
                    </div>
                    <SubmitButton pending={isPending} label="Continuar" />
                  </form>

                  <MfaSectionDivider />
                  <div className="space-y-2 text-center">
                    <button
                      type="button"
                      onClick={() => setTotpView('backup')}
                      className="block w-full cursor-pointer text-xs font-medium text-[#707880] transition-colors hover:text-[#005061] hover:underline"
                    >
                      Perdeu o acesso ao autenticador? Use código de backup
                    </button>
                    {emailEnabled && (
                      <button
                        type="button"
                        onClick={() => {
                          setTotpView('email')
                          setEmailSent(false)
                          setSendError(null)
                        }}
                        className="block w-full cursor-pointer text-xs font-medium text-[#707880] transition-colors hover:text-[#005061] hover:underline"
                      >
                        Receber código por e-mail
                      </button>
                    )}
                  </div>
                  <div className="mt-4">
                    <SwitchAccountButton />
                  </div>
                </>
              )}

              {totpEnabled && totpView === 'backup' && (
                <>
                <form action={backupAction} className="space-y-6">
                  {next && <input type="hidden" name="next" value={next} />}
                  <div className="space-y-2">
                    <label className="block text-sm font-semibold text-[#40484f] ml-1" htmlFor="backup_code">
                      Código de backup
                    </label>
                    <input
                      className="block w-full min-h-12 px-4 py-3 bg-[#e6e8ed] border-none rounded-lg focus:ring-2 focus:ring-[#005061] text-[#191c1f] placeholder:text-[#707880] transition-all duration-200 text-center tracking-[0.2em] font-mono uppercase"
                      id="backup_code"
                      name="backup_code"
                      placeholder="XXXX-XXXX"
                      autoComplete="off"
                      required
                      autoFocus
                    />
                    <p className="text-xs text-[#707880] ml-1">
                      Cada código só pode ser usado uma vez. Gere novos em Configurações → Conta.
                    </p>
                  </div>
                  <SubmitButton pending={isPending} label="Usar código de backup" />
                </form>
                <MfaSectionDivider />
                <SwitchAccountButton />
                </>
              )}

              {showEmailFlow && (
                <div className="space-y-6">
                  {(sendError || (emailState && 'error' in emailState)) && (
                    <div className="p-3 rounded-xl bg-[#ffdad6] border border-[#ba1a1a]/20 text-[#93000a] text-sm">
                      {sendError ?? (emailState && 'error' in emailState ? emailState.error : '')}
                    </div>
                  )}

                  {!emailSent ? (
                    <div className="space-y-4">
                      <p role="note" className="text-center text-sm leading-relaxed text-[#707880]">
                        <Lightbulb className="mb-0.5 mr-1.5 inline h-3.5 w-3.5 align-text-bottom text-[#c4941a]" aria-hidden />
                        Lembre-se de verificar a pasta de spam.
                      </p>
                      <button
                        type="button"
                        onClick={handleSendEmail}
                        disabled={isSending}
                        className="w-full min-h-12 bg-gradient-to-br from-[#005061] to-[#18697d] text-white font-bold py-3.5 sm:py-4 px-6 rounded-xl hover:brightness-110 active:scale-[0.98] transition-all shadow-lg shadow-[#005061]/10 flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                      >
                        {isSending && <Loader2 className="w-5 h-5 animate-spin" />}
                        <span>{isSending ? 'Enviando...' : 'Enviar código'}</span>
                      </button>
                      <MfaSectionDivider />
                      <SwitchAccountButton />
                    </div>
                  ) : (
                    <form action={emailAction} className="space-y-6">
                      {next && <input type="hidden" name="next" value={next} />}
                      <p className="text-sm text-[#40484f]">
                        Código enviado. Verifique sua caixa de entrada (e spam).
                      </p>
                      <div className="space-y-2">
                        <label className="block text-sm font-semibold text-[#40484f] ml-1" htmlFor="email_otp_code">
                          Código do e-mail
                        </label>
                        <input
                          className="block w-full min-h-12 px-4 py-3 bg-[#e6e8ed] border-none rounded-lg focus:ring-2 focus:ring-[#005061] text-[#191c1f] placeholder:text-[#707880] text-center tracking-[0.3em] font-mono"
                          id="email_otp_code"
                          name="code"
                          placeholder="000000"
                          inputMode="numeric"
                          autoComplete="one-time-code"
                          maxLength={8}
                          required
                          autoFocus
                        />
                      </div>
                      <SubmitButton pending={isPending} label="Confirmar código" />
                      <button
                        type="button"
                        onClick={handleSendEmail}
                        disabled={isSending}
                        className="w-full cursor-pointer text-xs font-medium text-[#005061] hover:underline disabled:opacity-60"
                      >
                        Reenviar e-mail
                      </button>
                    </form>
                  )}
                  {emailSent && (
                    <>
                      <MfaSectionDivider />
                      <SwitchAccountButton />
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}

function MfaSectionDivider() {
  return <div className="my-5 border-t border-[#e0e2e7]" role="separator" aria-hidden />
}

function SwitchAccountButton() {
  const router = useRouter()
  const [isSigningOut, startSignOutTransition] = useTransition()

  function handleSignOut() {
    startSignOutTransition(async () => {
      await signOutSession()
      router.replace('/login')
      router.refresh()
    })
  }

  return (
    <button
      type="button"
      onClick={handleSignOut}
      disabled={isSigningOut}
      className="flex w-full min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#c0c7d0] bg-white px-4 py-2.5 text-sm font-semibold text-[#40484f] shadow-sm transition-all hover:border-[#005061]/40 hover:bg-[#f7f9fe] hover:text-[#005061] active:scale-[0.99] disabled:opacity-60"
    >
      <ArrowLeftRight className="h-4 w-4 shrink-0 text-[#005061]" aria-hidden />
      {isSigningOut ? 'Saindo...' : 'Usar outra conta'}
    </button>
  )
}

function SubmitButton({ pending, label }: { pending: boolean; label: string }) {
  return (
    <button
      className="w-full min-h-12 bg-gradient-to-br from-[#005061] to-[#18697d] text-white font-bold py-3.5 sm:py-4 px-6 rounded-xl hover:brightness-110 active:scale-[0.98] transition-all shadow-lg shadow-[#005061]/10 flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
      type="submit"
      disabled={pending}
    >
      {pending && <Loader2 className="w-5 h-5 animate-spin" />}
      <span>{pending ? 'Verificando...' : label}</span>
    </button>
  )
}
