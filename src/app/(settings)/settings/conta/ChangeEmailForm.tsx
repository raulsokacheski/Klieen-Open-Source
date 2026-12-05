'use client'

import { useActionState, useEffect, useState, useTransition, type FormEvent } from 'react'
import { Eye, EyeOff, Loader2, Lock, Mail } from 'lucide-react'
import {
  changeAccountEmail,
  type ChangeAccountEmailState,
} from '@/lib/actions/auth'
import { sendChangeEmailMfaOtp } from '@/lib/actions/mfa'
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
  canChangeEmail: boolean
  currentEmail: string
  pendingEmail: string | null
  mfaMethod: 'totp' | 'email' | null
  callbackMessage?: string | null
}

export function ChangeEmailForm({
  canChangeEmail,
  currentEmail,
  pendingEmail,
  mfaMethod,
  callbackMessage,
}: Props) {
  const [open, setOpen] = useState(false)
  const [newEmail, setNewEmail] = useState('')
  const [confirmEmail, setConfirmEmail] = useState('')
  const [currentPassword, setCurrentPassword] = useState('')
  const [mfaCode, setMfaCode] = useState('')
  const [emailMfaCode, setEmailMfaCode] = useState('')
  const [emailMfaSent, setEmailMfaSent] = useState(false)
  const [emailMfaSendError, setEmailMfaSendError] = useState<string | null>(null)
  const [isSendingEmailMfa, startSendEmailMfa] = useTransition()
  const [showPassword, setShowPassword] = useState(false)
  const [clientError, setClientError] = useState<string | null>(null)
  const [state, formAction, isPending] = useActionState<
    ChangeAccountEmailState,
    FormData
  >(changeAccountEmail, undefined)

  function resetForm() {
    setClientError(null)
    setNewEmail('')
    setConfirmEmail('')
    setCurrentPassword('')
    setMfaCode('')
    setEmailMfaCode('')
    setEmailMfaSent(false)
    setEmailMfaSendError(null)
    setShowPassword(false)
  }

  function handleSendEmailMfa() {
    setEmailMfaSendError(null)
    startSendEmailMfa(async () => {
      const result = await sendChangeEmailMfaOtp()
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
    if (newEmail.trim().toLowerCase() !== confirmEmail.trim().toLowerCase()) {
      e.preventDefault()
      setClientError('Os e-mails não coincidem.')
    }
  }

  if (!canChangeEmail) {
    return (
      <div className="w-full space-y-3">
        <div className={accountProviderListClass}>
          <AccountProviderRow
            icon={<Mail className="h-4 w-4" strokeWidth={1.75} aria-hidden />}
            title="E-mail"
            badge={
              <AccountProviderBadge variant="neutral">
                <span className="truncate font-mono font-normal">{currentEmail}</span>
              </AccountProviderBadge>
            }
            static
            showChevron={false}
          />
        </div>
        <p className="text-xs leading-relaxed text-on-surface-variant">
          Conta com login Google. O e-mail de acesso é o vinculado à sua conta Google e não pode
          ser alterado aqui.
        </p>
      </div>
    )
  }

  const emailBadgeLabel = pendingEmail
    ? 'Pendente'
    : currentEmail.length > 28
      ? `${currentEmail.slice(0, 26)}…`
      : currentEmail

  return (
    <>
      <div className="w-full space-y-3">
        <div className={accountProviderListClass}>
          <AccountProviderRow
            icon={<Mail className="h-4 w-4" strokeWidth={1.75} aria-hidden />}
            title="E-mail"
            badge={
              <AccountProviderBadge variant={pendingEmail ? 'warning' : 'neutral'}>
                <span className="truncate font-mono font-normal">{emailBadgeLabel}</span>
              </AccountProviderBadge>
            }
            onClick={() => setOpen(true)}
          />
        </div>

        {callbackMessage && <p className={accountFormSuccessClass}>{callbackMessage}</p>}

        {pendingEmail && (
          <p className="text-xs leading-relaxed text-on-surface-variant">
            Alteração pendente para{' '}
            <span className="font-mono font-medium text-on-surface">{pendingEmail}</span>. Confirme
            nos dois e-mails (atual e novo) para concluir.
          </p>
        )}

        {state && 'success' in state && (
          <p className={accountFormSuccessClass}>
            Enviamos links de confirmação para o e-mail atual e para{' '}
            <span className="font-mono">{state.pendingEmail}</span>. A alteração só conclui após
            confirmar nos dois.
          </p>
        )}
      </div>

      <AccountSettingsModal
        open={open}
        onClose={handleClose}
        lockDismiss={isPending}
        title="Alterar e-mail"
        description="Enviaremos links de confirmação para o e-mail atual e para o novo endereço."
        icon={<Mail className="h-5 w-5" />}
      >
        <form action={formAction} onSubmit={handleSubmit} className="space-y-3">
          {(clientError || (state && 'error' in state)) && (
            <p className={accountFormErrorClass}>
              {clientError ?? (state && 'error' in state ? state.error : '')}
            </p>
          )}

          <EmailField
            id="new_email"
            name="new_email"
            label="Novo e-mail"
            value={newEmail}
            onChange={setNewEmail}
            autoComplete="email"
          />

          <EmailField
            id="confirm_email"
            name="confirm_email"
            label="Confirmar novo e-mail"
            value={confirmEmail}
            onChange={setConfirmEmail}
            autoComplete="email"
          />

          <div className="space-y-1">
            <label htmlFor="email_current_password" className="text-xs font-semibold text-on-surface-variant">
              Senha atual
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-outline">
                <Lock className="w-4 h-4" />
              </div>
              <input
                id="email_current_password"
                name="current_password"
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className={accountInputClass + ' pl-10 pr-11'}
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute inset-y-0 right-0 min-w-10 flex items-center justify-center text-outline hover:text-primary cursor-pointer"
                aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {mfaMethod === 'totp' && (
            <div className="space-y-1">
              <label htmlFor="email_mfa_code" className="text-xs font-semibold text-on-surface-variant">
                Código do autenticador
              </label>
              <input
                id="email_mfa_code"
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
                  <label htmlFor="email_mfa_code" className="text-xs font-semibold text-on-surface-variant">
                    Código do e-mail
                  </label>
                  <input
                    id="email_mfa_code"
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
              disabled={
                isPending || (mfaMethod === 'email' && !emailMfaSent)
              }
              className={accountPrimaryBtnClass}
            >
              {isPending && <Loader2 className="w-4 h-4 animate-spin" />}
              Solicitar alteração
            </button>
          </div>
        </form>
      </AccountSettingsModal>
    </>
  )
}

function EmailField({
  id,
  name,
  label,
  value,
  onChange,
  autoComplete,
}: {
  id: string
  name: string
  label: string
  value: string
  onChange: (v: string) => void
  autoComplete: string
}) {
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="text-xs font-semibold text-on-surface-variant">
        {label}
      </label>
      <div className="relative">
        <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-outline">
          <Mail className="w-4 h-4" />
        </div>
        <input
          id={id}
          name={name}
          type="email"
          required
          autoComplete={autoComplete}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={accountInputClass + ' pl-10'}
        />
      </div>
    </div>
  )
}
