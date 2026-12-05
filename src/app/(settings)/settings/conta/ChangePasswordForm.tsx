'use client'

import { useActionState, useEffect, useState, useTransition, type FormEvent } from 'react'
import Link from 'next/link'
import { Eye, EyeOff, KeyRound, Loader2, Lock } from 'lucide-react'
import {
  changeAccountPassword,
  type ChangeAccountPasswordState,
} from '@/lib/actions/auth'
import { sendChangePasswordMfaOtp } from '@/lib/actions/mfa'
import {
  AccountSettingsModal,
  AccountProviderBadge,
  AccountProviderRow,
  accountFormActionsClass,
  accountFormErrorClass,
  accountFormSuccessClass,
  accountInputClass,
  accountMfaOtpInputClass,
  accountPrimaryBtnClass,
  accountProviderListClass,
  accountSecondaryBtnClass,
} from './AccountSettingsModal'

const mfaInputClass = accountMfaOtpInputClass

type Props = {
  canChangePassword: boolean
  mfaMethod: 'totp' | 'email' | null
}

export function ChangePasswordForm({ canChangePassword, mfaMethod }: Props) {
  const [open, setOpen] = useState(false)
  const [currentPassword, setCurrentPassword] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [mfaCode, setMfaCode] = useState('')
  const [emailMfaCode, setEmailMfaCode] = useState('')
  const [emailMfaSent, setEmailMfaSent] = useState(false)
  const [emailMfaSendError, setEmailMfaSendError] = useState<string | null>(null)
  const [isSendingEmailMfa, startSendEmailMfa] = useTransition()
  const [showCurrent, setShowCurrent] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const [clientError, setClientError] = useState<string | null>(null)
  const [state, formAction, isPending] = useActionState<
    ChangeAccountPasswordState,
    FormData
  >(changeAccountPassword, undefined)

  const pwdChecks = {
    lower: /[a-z]/.test(password),
    upper: /[A-Z]/.test(password),
    digit: /[0-9]/.test(password),
    symbol: /[^a-zA-Z0-9]/.test(password),
    length: password.length >= 8,
  }

  function resetForm() {
    setClientError(null)
    setCurrentPassword('')
    setPassword('')
    setConfirmPassword('')
    setMfaCode('')
    setEmailMfaCode('')
    setEmailMfaSent(false)
    setEmailMfaSendError(null)
    setShowCurrent(false)
    setShowPassword(false)
    setShowConfirm(false)
  }

  function handleSendEmailMfa() {
    setEmailMfaSendError(null)
    startSendEmailMfa(async () => {
      const result = await sendChangePasswordMfaOtp()
      if (result && 'error' in result) {
        setEmailMfaSendError(result.error)
        setEmailMfaSent(false)
        return
      }
      setEmailMfaSent(true)
    })
  }

  function handleClose() {
    if (isPending) return
    setOpen(false)
    resetForm()
  }

  useEffect(() => {
    if (state && 'success' in state) {
      resetForm()
      setOpen(false)
    }
  }, [state])

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    setClientError(null)
    if (password !== confirmPassword) {
      e.preventDefault()
      setClientError('As senhas não coincidem.')
    }
  }

  if (!canChangePassword) {
    return (
      <div className="w-full space-y-3">
        <div className={accountProviderListClass}>
          <AccountProviderRow
            icon={<KeyRound className="h-4 w-4" strokeWidth={1.75} aria-hidden />}
            title="Senha"
            badge={<AccountProviderBadge variant="inactive">Google</AccountProviderBadge>}
            static
            showChevron={false}
          />
        </div>
        <p className="text-xs leading-relaxed text-on-surface-variant">
          Login com Google. Para definir senha por e-mail, use{' '}
          <Link href="/forgot-password" className="font-semibold text-primary hover:underline">
            recuperar senha
          </Link>{' '}
          com o mesmo e-mail da conta.
        </p>
      </div>
    )
  }

  return (
    <>
      <div className="w-full space-y-3">
        <div className={accountProviderListClass}>
          <AccountProviderRow
            icon={<KeyRound className="h-4 w-4" strokeWidth={1.75} aria-hidden />}
            title="Senha"
            badge={<AccountProviderBadge variant="neutral">••••••••</AccountProviderBadge>}
            onClick={() => setOpen(true)}
          />
        </div>

        {state && 'success' in state && (
          <p className={accountFormSuccessClass}>Senha alterada com sucesso.</p>
        )}
      </div>

      <AccountSettingsModal
        open={open}
        onClose={handleClose}
        lockDismiss={isPending}
        title="Alterar senha"
        description="Use uma senha forte que você não utiliza em outros serviços."
        icon={<KeyRound className="h-5 w-5" />}
      >
        <form action={formAction} onSubmit={handleSubmit} className="space-y-3">
          {(clientError || (state && 'error' in state)) && (
            <p className={accountFormErrorClass}>
              {clientError ?? (state && 'error' in state ? state.error : '')}
            </p>
          )}

          <PasswordField
            id="current_password"
            name="current_password"
            label="Senha atual"
            value={currentPassword}
            onChange={setCurrentPassword}
            show={showCurrent}
            onToggleShow={() => setShowCurrent((v) => !v)}
            autoComplete="current-password"
          />

          <PasswordField
            id="password"
            name="password"
            label="Nova senha"
            value={password}
            onChange={setPassword}
            show={showPassword}
            onToggleShow={() => setShowPassword((v) => !v)}
            autoComplete="new-password"
          />

          {password.length > 0 && (
            <ul className="text-[11px] text-on-surface-variant space-y-0.5">
              <li className={pwdChecks.length ? 'text-primary' : ''}>Mínimo 8 caracteres</li>
              <li className={pwdChecks.lower ? 'text-primary' : ''}>Uma letra minúscula</li>
              <li className={pwdChecks.upper ? 'text-primary' : ''}>Uma letra maiúscula</li>
              <li className={pwdChecks.digit ? 'text-primary' : ''}>Um número</li>
              <li className={pwdChecks.symbol ? 'text-primary' : ''}>Um símbolo</li>
            </ul>
          )}

          <PasswordField
            id="confirm_password"
            name="confirm_password"
            label="Confirmar nova senha"
            value={confirmPassword}
            onChange={setConfirmPassword}
            show={showConfirm}
            onToggleShow={() => setShowConfirm((v) => !v)}
            autoComplete="new-password"
          />

          {mfaMethod === 'totp' && (
            <div className="space-y-1">
              <label htmlFor="pwd_mfa_code" className="text-xs font-semibold text-on-surface-variant">
                Código do autenticador
              </label>
              <input
                id="pwd_mfa_code"
                name="mfa_code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="\d{6}"
                maxLength={6}
                required
                value={mfaCode}
                onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                className={mfaInputClass}
                placeholder="000000"
              />
              <p className="text-[10px] text-on-surface-variant">
                Obrigatório porque a autenticação em dois fatores está ativa.
              </p>
            </div>
          )}

          {mfaMethod === 'email' && (
            <div className="space-y-2">
              {emailMfaSendError && (
                <p className="text-xs text-error">{emailMfaSendError}</p>
              )}
              {!emailMfaSent ? (
                <button
                  type="button"
                  onClick={handleSendEmailMfa}
                  disabled={isSendingEmailMfa}
                  className="w-full min-h-10 cursor-pointer rounded-xl border border-primary/25 bg-primary/5 px-3 py-2 text-xs font-semibold text-primary hover:bg-primary/10 disabled:opacity-60 flex items-center justify-center gap-2"
                >
                  {isSendingEmailMfa && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Enviar código de confirmação
                </button>
              ) : (
                <>
                  <label htmlFor="pwd_email_mfa_code" className="text-xs font-semibold text-on-surface-variant">
                    Código do e-mail
                  </label>
                  <input
                    id="pwd_email_mfa_code"
                    name="email_mfa_code"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={8}
                    required
                    value={emailMfaCode}
                    onChange={(e) =>
                      setEmailMfaCode(e.target.value.replace(/\D/g, '').slice(0, 8))
                    }
                    className={mfaInputClass}
                    placeholder="000000"
                  />
                  <button
                    type="button"
                    onClick={handleSendEmailMfa}
                    disabled={isSendingEmailMfa}
                    className="text-xs font-semibold text-primary hover:underline cursor-pointer disabled:opacity-60"
                  >
                    Reenviar código
                  </button>
                </>
              )}
            </div>
          )}

          <div className={accountFormActionsClass}>
            <button type="button" onClick={handleClose} disabled={isPending} className={accountSecondaryBtnClass}>
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isPending || (mfaMethod === 'email' && !emailMfaSent)}
              className={accountPrimaryBtnClass}
            >
              {isPending && <Loader2 className="w-4 h-4 animate-spin" />}
              Salvar senha
            </button>
          </div>
        </form>
      </AccountSettingsModal>
    </>
  )
}

function PasswordField({
  id,
  name,
  label,
  value,
  onChange,
  show,
  onToggleShow,
  autoComplete,
}: {
  id: string
  name: string
  label: string
  value: string
  onChange: (v: string) => void
  show: boolean
  onToggleShow: () => void
  autoComplete: string
}) {
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="text-xs font-semibold text-on-surface-variant">
        {label}
      </label>
      <div className="relative">
        <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-outline">
          <Lock className="w-4 h-4" />
        </div>
        <input
          id={id}
          name={name}
          type={show ? 'text' : 'password'}
          required
          autoComplete={autoComplete}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={accountInputClass + ' pl-10 pr-11'}
        />
        <button
          type="button"
          onClick={onToggleShow}
          className="absolute inset-y-0 right-0 min-w-10 flex items-center justify-center text-outline hover:text-primary cursor-pointer"
          aria-label={show ? 'Ocultar senha' : 'Mostrar senha'}
        >
          {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
        </button>
      </div>
    </div>
  )
}
