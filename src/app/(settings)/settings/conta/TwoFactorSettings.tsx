'use client'

import { useActionState, useEffect, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Check, ChevronRight, Copy, KeyRound, Loader2, Mail, ShieldCheck, ShieldOff } from 'lucide-react'
import {
  cancelPendingTotpEnrollment,
  enrollTotpFactor,
  regenerateMfaBackupCodes,
  sendEmailMfaDisableOtp,
  sendEmailMfaEnrollmentOtp,
  unenrollEmailMfa,
  unenrollTotpFactor,
  verifyEmailMfaEnrollment,
  verifyTotpEnrollment,
  type MfaActionState,
} from '@/lib/actions/mfa'
import { MfaBackupCodesDisplay } from './MfaBackupCodesDisplay'
import {
  AccountSettingsModal,
  AccountProviderBadge,
  AccountProviderRow,
  accountFormActionsClass,
  accountMfaOtpInputClass,
  accountPrimaryBtnClass,
  accountProviderDividerClass,
  accountProviderListClass,
  accountSecondaryBtnClass,
} from './AccountSettingsModal'

const dangerSubmitClass =
  'inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-error-container/30 px-4 py-2.5 text-sm font-semibold text-error transition-colors hover:bg-error-container/50 disabled:opacity-60 sm:w-auto sm:min-h-11 sm:py-2'

const mfaOtpInputClass = accountMfaOtpInputClass

type ModalMode =
  | 'enroll'
  | 'enroll-email'
  | 'manage-totp'
  | 'manage-email'
  | 'disable'
  | 'disable-email'
  | 'backup-codes'
  | 'regenerate-backup'
  | null

type Props = {
  totpEnabled: boolean
  emailEnabled: boolean
  factorId: string | null
  hasPendingSetup?: boolean
  unusedBackupCodes: number
  loginEmail: string
}

export function TwoFactorSettings({
  totpEnabled,
  emailEnabled,
  factorId,
  hasPendingSetup = false,
  unusedBackupCodes,
  loginEmail,
}: Props) {
  const [modal, setModal] = useState<ModalMode>(null)
  const [backupCodesShown, setBackupCodesShown] = useState<string[] | null>(null)
  const [enrollData, setEnrollData] = useState<{
    factorId: string
    qrCode: string
    secret: string
  } | null>(null)
  const [enrollError, setEnrollError] = useState<string | null>(null)
  const [secretCopied, setSecretCopied] = useState(false)
  const [isStarting, startTransition] = useTransition()
  const router = useRouter()

  const [emailEnrollSent, setEmailEnrollSent] = useState(false)
  const [emailDisableSent, setEmailDisableSent] = useState(false)
  const [emailFlowError, setEmailFlowError] = useState<string | null>(null)
  const [isEmailSending, startEmailSendTransition] = useTransition()

  const [verifyState, verifyAction, verifyPending] = useActionState<MfaActionState, FormData>(
    verifyTotpEnrollment,
    undefined,
  )
  const [emailEnrollState, emailEnrollAction, emailEnrollPending] = useActionState<
    MfaActionState,
    FormData
  >(verifyEmailMfaEnrollment, undefined)
  const [unenrollState, unenrollAction, unenrollPending] = useActionState<MfaActionState, FormData>(
    unenrollTotpFactor,
    undefined,
  )
  const [emailUnenrollState, emailUnenrollAction, emailUnenrollPending] = useActionState<
    MfaActionState,
    FormData
  >(unenrollEmailMfa, undefined)
  const [regenState, regenAction, regenPending] = useActionState<MfaActionState, FormData>(
    regenerateMfaBackupCodes,
    undefined,
  )

  const modalBusy =
    isStarting ||
    verifyPending ||
    unenrollPending ||
    emailUnenrollPending ||
    regenPending ||
    emailEnrollPending ||
    isEmailSending

  useEffect(() => {
    if (verifyState && 'success' in verifyState) {
      setEnrollData(null)
      setEnrollError(null)
      if (verifyState.backupCodes?.length) {
        setBackupCodesShown(verifyState.backupCodes)
        setModal('backup-codes')
      } else {
        setModal(null)
      }
      router.refresh()
    }
  }, [verifyState, router])

  useEffect(() => {
    if (regenState && 'success' in regenState && regenState.backupCodes?.length) {
      setBackupCodesShown(regenState.backupCodes)
      setModal('backup-codes')
      router.refresh()
    }
  }, [regenState, router])

  useEffect(() => {
    if (unenrollState && 'success' in unenrollState) {
      setModal(null)
      router.refresh()
    }
  }, [unenrollState, router])

  useEffect(() => {
    if (emailEnrollState && 'success' in emailEnrollState) {
      setModal(null)
      setEmailEnrollSent(false)
      setEmailFlowError(null)
      router.refresh()
    }
  }, [emailEnrollState, router])

  useEffect(() => {
    if (emailUnenrollState && 'success' in emailUnenrollState) {
      setModal(null)
      setEmailDisableSent(false)
      setEmailFlowError(null)
      router.refresh()
    }
  }, [emailUnenrollState, router])

  useEffect(() => {
    setSecretCopied(false)
  }, [enrollData?.secret, modal])

  function handleCloseModal() {
    if (modalBusy) return
    const shouldCancelPendingEnroll = modal === 'enroll' && enrollData
    setModal(null)
    setEnrollData(null)
    setEnrollError(null)
    setSecretCopied(false)
    setBackupCodesShown(null)
    setEmailEnrollSent(false)
    setEmailDisableSent(false)
    setEmailFlowError(null)
    if (shouldCancelPendingEnroll) {
      void cancelPendingTotpEnrollment().then(() => router.refresh())
    }
  }

  async function handleCopySecret() {
    if (!enrollData?.secret) return
    try {
      await navigator.clipboard.writeText(enrollData.secret)
      setSecretCopied(true)
      setTimeout(() => setSecretCopied(false), 2000)
    } catch {
      /* clipboard indisponível */
    }
  }

  function handleSendEmailEnrollOtp() {
    setEmailFlowError(null)
    startEmailSendTransition(async () => {
      const result = await sendEmailMfaEnrollmentOtp()
      if (result && 'error' in result) {
        setEmailFlowError(result.error)
        setEmailEnrollSent(false)
        return
      }
      setEmailEnrollSent(true)
    })
  }

  function handleSendEmailDisableOtp() {
    setEmailFlowError(null)
    startEmailSendTransition(async () => {
      const result = await sendEmailMfaDisableOtp()
      if (result && 'error' in result) {
        setEmailFlowError(result.error)
        setEmailDisableSent(false)
        return
      }
      setEmailDisableSent(true)
    })
  }

  function handleStartEmailEnroll() {
    setEmailFlowError(null)
    setEmailEnrollSent(false)
    setModal('enroll-email')
  }

  function openEnrollModal() {
    setEnrollError(null)
    setEnrollData(null)
    setModal('enroll')
  }

  function startTotpEnrollment() {
    setEnrollError(null)
    startTransition(async () => {
      const result = await enrollTotpFactor()
      if ('error' in result) {
        setEnrollError(result.error)
        setEnrollData(null)
        return
      }
      setEnrollData({
        factorId: result.factorId,
        qrCode: result.qrCode,
        secret: result.secret,
      })
    })
  }

  return (
    <>
      <div className="w-full space-y-3">
        <div className={accountProviderListClass}>
          <AccountProviderRow
            icon={<ShieldCheck className="h-4 w-4" strokeWidth={1.75} aria-hidden />}
            title="App autenticador"
            badge={
              <AccountProviderBadge variant={totpEnabled ? 'active' : 'inactive'}>
                {totpEnabled && <Check className="h-3 w-3" strokeWidth={2.5} aria-hidden />}
                {totpEnabled ? 'Ativo' : 'Inativo'}
              </AccountProviderBadge>
            }
            disabled={isStarting && modal === 'enroll'}
            onClick={() => {
              if (totpEnabled) setModal('manage-totp')
              else openEnrollModal()
            }}
          />
          <div className={accountProviderDividerClass} role="separator" />
          <AccountProviderRow
            icon={<Mail className="h-4 w-4" strokeWidth={1.75} aria-hidden />}
            title="Código por e-mail"
            badge={
              <AccountProviderBadge variant={emailEnabled ? 'active' : 'inactive'}>
                {emailEnabled && <Check className="h-3 w-3" strokeWidth={2.5} aria-hidden />}
                {emailEnabled ? 'Ativo' : 'Inativo'}
              </AccountProviderBadge>
            }
            onClick={() => {
              if (emailEnabled) setModal('manage-email')
              else handleStartEmailEnroll()
            }}
          />
        </div>

        {totpEnabled && (
          <p className="text-xs text-on-surface-variant">
            {unusedBackupCodes}{' '}
            {unusedBackupCodes === 1 ? 'código de backup restante' : 'códigos de backup restantes'}
          </p>
        )}

        {hasPendingSetup && !totpEnabled && (
          <div className="rounded-xl border border-outline-variant/35 bg-surface-container-high/30 px-3.5 py-2.5">
            <p className="text-xs leading-relaxed text-on-surface-variant">
              Há uma configuração de app incompleta.{' '}
              <button
                type="button"
                disabled={isStarting}
                onClick={() => {
                  setEnrollError(null)
                  startTransition(async () => {
                    const result = await cancelPendingTotpEnrollment()
                    if (result && 'error' in result) {
                      setEnrollError(result.error)
                      return
                    }
                    router.refresh()
                  })
                }}
                className="cursor-pointer font-semibold text-primary hover:underline disabled:opacity-60"
              >
                Limpar pendente
              </button>
            </p>
          </div>
        )}

        {enrollError && modal === null && (
          <p className="rounded-lg bg-error-container/20 px-3 py-2 text-xs text-error">{enrollError}</p>
        )}
      </div>

      <AccountSettingsModal
        open={modal === 'manage-totp'}
        onClose={() => setModal(null)}
        title="App autenticador"
        description="Gerencie códigos de backup ou desative este método."
        icon={<ShieldCheck className="h-5 w-5" />}
      >
        <div className="space-y-2">
          <button
            type="button"
            onClick={() => setModal('regenerate-backup')}
            className="flex w-full cursor-pointer items-center gap-3 rounded-xl border border-outline-variant/40 px-3.5 py-3 text-left transition-colors hover:bg-surface-container-high/50"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-surface-container-high text-on-surface-variant">
              <KeyRound className="h-4 w-4" aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-on-surface">Regenerar códigos de backup</span>
              <span className="mt-0.5 block text-xs text-on-surface-variant">
                Invalida os códigos anteriores e gera novos
              </span>
            </span>
            <ChevronRight className="h-4 w-4 shrink-0 text-outline" aria-hidden />
          </button>
          <button
            type="button"
            onClick={() => setModal('disable')}
            className="flex w-full cursor-pointer items-center gap-3 rounded-xl border border-error/20 px-3.5 py-3 text-left transition-colors hover:bg-error-container/15"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-error-container/25 text-error">
              <ShieldOff className="h-4 w-4" aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-on-surface">Desativar autenticador</span>
              <span className="mt-0.5 block text-xs text-on-surface-variant">
                {emailEnabled
                  ? 'O código por e-mail continuará ativo'
                  : 'Sua conta ficará apenas com e-mail e senha'}
              </span>
            </span>
            <ChevronRight className="h-4 w-4 shrink-0 text-outline" aria-hidden />
          </button>
        </div>
      </AccountSettingsModal>

      <AccountSettingsModal
        open={modal === 'manage-email'}
        onClose={() => setModal(null)}
        title="Código por e-mail"
        description="Gerencie a verificação por e-mail no login."
        icon={<Mail className="h-5 w-5" />}
      >
        <div className="space-y-2">
          <p className="text-xs leading-relaxed text-on-surface-variant">
            Códigos enviados para <span className="font-mono text-on-surface">{loginEmail}</span>
          </p>
          <button
            type="button"
            onClick={() => {
              setEmailDisableSent(false)
              setEmailFlowError(null)
              setModal('disable-email')
            }}
            className="flex w-full cursor-pointer items-center gap-3 rounded-xl border border-error/20 px-3.5 py-3 text-left transition-colors hover:bg-error-container/15"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-error-container/25 text-error">
              <ShieldOff className="h-4 w-4" aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-on-surface">Desativar código por e-mail</span>
              <span className="mt-0.5 block text-xs text-on-surface-variant">
                {totpEnabled
                  ? 'O app autenticador continuará ativo'
                  : 'Sua conta ficará apenas com e-mail e senha'}
              </span>
            </span>
            <ChevronRight className="h-4 w-4 shrink-0 text-outline" aria-hidden />
          </button>
        </div>
      </AccountSettingsModal>

      <AccountSettingsModal
        open={modal === 'enroll'}
        onClose={handleCloseModal}
        lockDismiss={modalBusy}
        title="Ativar autenticação em dois fatores"
        description="Escaneie o QR code com Google Authenticator, Authy ou similar."
        icon={<ShieldCheck className="h-5 w-5" />}
      >
        {isStarting && !enrollData ? (
          <div className="flex flex-col items-center justify-center gap-4 py-10 text-on-surface-variant">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary-fixed/15">
              <Loader2 className="h-7 w-7 animate-spin text-primary" />
            </span>
            <p className="text-sm font-medium">Preparando QR code…</p>
          </div>
        ) : enrollData ? (
          <form action={verifyAction} className="space-y-5">
            <input type="hidden" name="factor_id" value={enrollData.factorId} />

            {enrollError && (
              <p className="rounded-lg bg-error-container/20 px-3 py-2 text-xs text-error">{enrollError}</p>
            )}
            {verifyState && 'error' in verifyState && (
              <p className="rounded-lg bg-error-container/20 px-3 py-2 text-xs text-error">{verifyState.error}</p>
            )}

            <MfaEnrollSteps />

            <div className="overflow-hidden rounded-2xl border-2 border-dashed border-primary-fixed-dim/55 bg-gradient-to-b from-primary-fixed/10 via-surface-container-high/30 to-surface-container-high/10 px-4 py-6">
              <p className="mb-4 text-center text-[11px] font-bold uppercase tracking-[0.14em] text-on-surface-variant">
                Escaneie o QR code
              </p>
              <div className="mx-auto flex w-fit items-center justify-center rounded-xl bg-white p-3 shadow-[0_4px_24px_rgba(0,80,97,0.1)] ring-1 ring-outline-variant/25 dark:bg-surface-bright">
                <img
                  src={enrollData.qrCode}
                  alt="QR code para autenticador"
                  width={180}
                  height={180}
                  className="h-[180px] w-[180px]"
                />
              </div>
            </div>

            <div className="rounded-xl border border-outline-variant/40 bg-surface-container-high/50 px-3.5 py-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-on-surface-variant">
                  Chave manual
                </p>
                <button
                  type="button"
                  onClick={handleCopySecret}
                  className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-primary/15 bg-primary-fixed/10 px-2.5 py-1 text-[11px] font-semibold text-primary transition-colors hover:bg-primary-fixed/20"
                >
                  {secretCopied ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      Copiado
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copiar
                    </>
                  )}
                </button>
              </div>
              <p className="rounded-lg bg-surface-container-lowest px-3 py-2.5 text-center font-mono text-xs leading-relaxed tracking-wider text-on-surface break-all select-all">
                {enrollData.secret}
              </p>
            </div>

            <div className="space-y-2">
              <label htmlFor="enroll_mfa_code" className="text-xs font-semibold text-on-surface-variant">
                Código de verificação
              </label>
              <input
                id="enroll_mfa_code"
                name="code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                required
                placeholder="000000"
                className={mfaOtpInputClass}
              />
              <p className="text-[11px] leading-relaxed text-on-surface-variant">
                Digite os 6 dígitos exibidos no app autenticador.
              </p>
            </div>

            <div className={accountFormActionsClass}>
              <button
                type="button"
                onClick={handleCloseModal}
                disabled={verifyPending}
                className={accountSecondaryBtnClass}
              >
                Cancelar
              </button>
              <button type="submit" disabled={verifyPending} className={accountPrimaryBtnClass}>
                {verifyPending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <ShieldCheck className="w-4 h-4" />
                )}
                Ativar
              </button>
            </div>
          </form>
        ) : (
          <div className="space-y-4">
            {enrollError && <p className="text-xs text-error">{enrollError}</p>}
            <p className="text-xs leading-relaxed text-on-surface-variant">
              Você precisará de um app autenticador no celular. Nada é alterado na sua conta até
              você confirmar o código de 6 dígitos.
            </p>
            <div className={accountFormActionsClass}>
              <button type="button" onClick={handleCloseModal} className={accountSecondaryBtnClass}>
                Cancelar
              </button>
              <button type="button" onClick={startTotpEnrollment} className={accountPrimaryBtnClass}>
                Gerar QR code
              </button>
            </div>
          </div>
        )}
      </AccountSettingsModal>

      <AccountSettingsModal
        open={modal === 'backup-codes' && Boolean(backupCodesShown?.length)}
        onClose={() => {
          setModal(null)
          setBackupCodesShown(null)
        }}
        title="Guarde seus códigos de backup"
        description="Estes códigos substituem o app autenticador no login. Cada um vale uma única vez."
        icon={<ShieldCheck className="h-5 w-5" />}
      >
        {backupCodesShown && <MfaBackupCodesDisplay codes={backupCodesShown} />}
        <div className="mt-4 flex justify-end">
          <button
            type="button"
            onClick={() => {
              setModal(null)
              setBackupCodesShown(null)
            }}
            className={accountPrimaryBtnClass}
          >
            Já guardei os códigos
          </button>
        </div>
      </AccountSettingsModal>

      <AccountSettingsModal
        open={modal === 'regenerate-backup'}
        onClose={() => {
          if (regenPending) return
          setModal(null)
        }}
        lockDismiss={regenPending}
        title="Regenerar códigos de backup"
        description="Isso invalida todos os códigos anteriores. Confirme com o app autenticador."
        icon={<ShieldCheck className="h-5 w-5" />}
      >
        <form action={regenAction} className="space-y-3">
          {regenState && 'error' in regenState && (
            <p className="text-xs text-error">{regenState.error}</p>
          )}
          <label htmlFor="regen_mfa_code" className="text-xs font-semibold text-on-surface-variant">
            Código do autenticador
          </label>
          <input
            id="regen_mfa_code"
            name="code"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            required
            placeholder="000000"
            className={mfaOtpInputClass}
          />
          <div className={accountFormActionsClass}>
            <button
              type="button"
              onClick={() => setModal(null)}
              disabled={regenPending}
              className={accountSecondaryBtnClass}
            >
              Cancelar
            </button>
            <button type="submit" disabled={regenPending} className={accountPrimaryBtnClass}>
              {regenPending && <Loader2 className="w-4 h-4 animate-spin" />}
              Regenerar
            </button>
          </div>
        </form>
      </AccountSettingsModal>

      <AccountSettingsModal
        open={modal === 'disable' && Boolean(factorId)}
        onClose={handleCloseModal}
        lockDismiss={unenrollPending}
        title="Desativar app autenticador"
        description={
          emailEnabled
            ? 'O código por e-mail continuará ativo. Confirme com o app autenticador.'
            : 'Sua conta ficará protegida apenas por e-mail e senha.'
        }
        icon={<ShieldOff className="h-5 w-5" />}
      >
        {factorId && (
          <form action={unenrollAction} className="space-y-3">
            <input type="hidden" name="factor_id" value={factorId} />
            <p className="text-xs text-on-surface-variant leading-relaxed">
              Digite o código do app autenticador para confirmar a desativação.
            </p>
            {unenrollState && 'error' in unenrollState && (
              <p className="text-xs text-error">{unenrollState.error}</p>
            )}
            <label htmlFor="disable_mfa_code" className="text-xs font-semibold text-on-surface-variant">
              Código de verificação
            </label>
            <input
              id="disable_mfa_code"
              name="code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              required
              placeholder="000000"
              className={mfaOtpInputClass}
            />
            <div className={accountFormActionsClass}>
              <button
                type="button"
                onClick={handleCloseModal}
                disabled={unenrollPending}
                className={accountSecondaryBtnClass}
              >
                Cancelar
              </button>
              <button type="submit" disabled={unenrollPending} className={dangerSubmitClass}>
                {unenrollPending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <ShieldOff className="w-4 h-4" />
                )}
                Confirmar desativação
              </button>
            </div>
          </form>
        )}
      </AccountSettingsModal>

      <AccountSettingsModal
        open={modal === 'enroll-email'}
        onClose={handleCloseModal}
        lockDismiss={modalBusy}
        title="Ativar 2FA por e-mail"
        description={`Enviaremos códigos de verificação para ${loginEmail} no login.`}
        icon={<Mail className="h-5 w-5" />}
      >
        <div className="space-y-4">
          {(emailFlowError || (emailEnrollState && 'error' in emailEnrollState)) && (
            <p className="text-xs text-error">
              {emailFlowError ??
                (emailEnrollState && 'error' in emailEnrollState ? emailEnrollState.error : '')}
            </p>
          )}

          {!emailEnrollSent ? (
            <>
              <p className="text-xs leading-relaxed text-on-surface-variant">
                Confirme com um código enviado agora para o seu e-mail de login.
              </p>
              <div className={accountFormActionsClass}>
                <button type="button" onClick={handleCloseModal} className={accountSecondaryBtnClass}>
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleSendEmailEnrollOtp}
                  disabled={isEmailSending}
                  className={accountPrimaryBtnClass}
                >
                  {isEmailSending && <Loader2 className="w-4 h-4 animate-spin" />}
                  Enviar código
                </button>
              </div>
            </>
          ) : (
            <form action={emailEnrollAction} className="space-y-3">
              <label htmlFor="email_enroll_code" className="text-xs font-semibold text-on-surface-variant">
                Código do e-mail
              </label>
              <input
                id="email_enroll_code"
                name="code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={8}
                required
                placeholder="000000"
                className={mfaOtpInputClass}
              />
              <div className={accountFormActionsClass}>
                <button
                  type="button"
                  onClick={handleCloseModal}
                  disabled={emailEnrollPending}
                  className={accountSecondaryBtnClass}
                >
                  Cancelar
                </button>
                <button type="submit" disabled={emailEnrollPending} className={accountPrimaryBtnClass}>
                  {emailEnrollPending && <Loader2 className="w-4 h-4 animate-spin" />}
                  Ativar
                </button>
              </div>
            </form>
          )}
        </div>
      </AccountSettingsModal>

      <AccountSettingsModal
        open={modal === 'disable-email'}
        onClose={handleCloseModal}
        lockDismiss={modalBusy}
        title="Desativar 2FA por e-mail"
        description={
          totpEnabled
            ? 'O app autenticador continuará ativo. Confirme com um código enviado ao e-mail.'
            : 'Sua conta ficará protegida apenas por e-mail e senha.'
        }
        icon={<ShieldOff className="h-5 w-5" />}
      >
        <div className="space-y-4">
          {(emailFlowError || (emailUnenrollState && 'error' in emailUnenrollState)) && (
            <p className="text-xs text-error">
              {emailFlowError ??
                (emailUnenrollState && 'error' in emailUnenrollState
                  ? emailUnenrollState.error
                  : '')}
            </p>
          )}

          {!emailDisableSent ? (
            <>
              <p className="text-xs leading-relaxed text-on-surface-variant">
                Enviaremos um código para {loginEmail} para confirmar a desativação.
              </p>
              <div className={accountFormActionsClass}>
                <button type="button" onClick={handleCloseModal} className={accountSecondaryBtnClass}>
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleSendEmailDisableOtp}
                  disabled={isEmailSending}
                  className={dangerSubmitClass}
                >
                  {isEmailSending && <Loader2 className="w-4 h-4 animate-spin" />}
                  Enviar código
                </button>
              </div>
            </>
          ) : (
            <form action={emailUnenrollAction} className="space-y-3">
              <label htmlFor="email_disable_code" className="text-xs font-semibold text-on-surface-variant">
                Código do e-mail
              </label>
              <input
                id="email_disable_code"
                name="code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={8}
                required
                placeholder="000000"
                className={mfaOtpInputClass}
              />
              <div className={accountFormActionsClass}>
                <button
                  type="button"
                  onClick={handleCloseModal}
                  disabled={emailUnenrollPending}
                  className={accountSecondaryBtnClass}
                >
                  Cancelar
                </button>
                <button type="submit" disabled={emailUnenrollPending} className={dangerSubmitClass}>
                  {emailUnenrollPending && <Loader2 className="w-4 h-4 animate-spin" />}
                  Confirmar desativação
                </button>
              </div>
            </form>
          )}
        </div>
      </AccountSettingsModal>
    </>
  )
}

function MfaEnrollSteps() {
  const steps = [
    'Abra Google Authenticator, Authy ou similar',
    'Escaneie o QR code ou cole a chave manual',
    'Digite o código de 6 dígitos abaixo',
  ]

  return (
    <div className="rounded-xl border border-outline-variant/35 bg-surface-container-high/35 px-3.5 py-3">
      <p className="mb-2.5 text-[11px] font-bold uppercase tracking-[0.08em] text-primary">
        Como configurar
      </p>
      <ol className="space-y-2">
        {steps.map((step, index) => (
          <li key={step} className="flex items-start gap-2.5 text-xs leading-relaxed text-on-surface-variant">
            <span className="mt-0.5 flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full bg-primary text-[11px] font-bold text-on-primary">
              {index + 1}
            </span>
            <span className="pt-0.5">{step}</span>
          </li>
        ))}
      </ol>
    </div>
  )
}
