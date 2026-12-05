import { createClient } from '@/lib/db-client/server'
import { redirect } from 'next/navigation'
import { UserCog, Mail, KeyRound, ShieldCheck } from 'lucide-react'
import { userCanChangeEmail } from '@/lib/auth/user-can-change-email'
import { userCanChangePassword } from '@/lib/auth/user-can-change-password'
import { getAccountMfaStatus } from '@/lib/auth/mfa-status'
import { getUserMfaExtras } from '@/lib/auth/mfa-fallback'
import { listTrustedDeviceGrants } from '@/lib/auth/mfa-grant'
import { ChangeEmailForm } from './ChangeEmailForm'
import { ChangePasswordForm } from './ChangePasswordForm'
import { TwoFactorSettings } from './TwoFactorSettings'
import { TrustedDevicesSettings } from './TrustedDevicesSettings'

export const metadata = { title: 'Configurações — Conta' }

type PageProps = {
  searchParams: Promise<{ message?: string }>
}

export default async function ContaPage({ searchParams }: PageProps) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { message: callbackMessage } = await searchParams

  const [canChangePassword, canChangeEmail, mfaStatus] = await Promise.all([
    Promise.resolve(userCanChangePassword(user)),
    Promise.resolve(userCanChangeEmail(user)),
    getAccountMfaStatus(supabase, user.id),
  ])

  const mfaExtras = mfaStatus.totpEnabled
      ? await getUserMfaExtras(user.id)
      : { mfaMethod: mfaStatus.primaryMethod, unusedBackupCodes: 0 }

  const trustedDevices =
    mfaStatus.totpEnabled || mfaStatus.emailEnabled
      ? await listTrustedDeviceGrants(user.id)
      : []

  const pendingEmail =
    typeof user.new_email === 'string' && user.new_email.trim() !== ''
      ? user.new_email.trim().toLowerCase()
      : null

  return (
    <div className="overflow-hidden rounded-2xl bg-surface-container-lowest shadow-ambient dark:bg-surface-container-lowest space-y-4 sm:space-y-6">
      {/* Header */}
      <div className="flex items-center gap-3 px-4 pt-4 sm:px-6 sm:pt-6">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary-fixed/20 text-primary">
          <UserCog className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <h2 className="text-base font-bold text-on-surface">Conta</h2>
          <p className="text-xs text-on-surface-variant">Suas credenciais de acesso</p>
        </div>
      </div>

      {/* E-mail */}
      <div className="border-t border-outline-variant/30 px-4 py-4 sm:px-6">
        <div className="mb-4 flex items-start gap-3">
          <Mail className="mt-0.5 h-4 w-4 shrink-0 text-on-surface-variant" />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-on-surface">E-mail</p>
            <p className="mt-0.5 text-xs text-on-surface-variant">
              Endereço usado para login e notificações.
            </p>
          </div>
        </div>
        <ChangeEmailForm
          canChangeEmail={canChangeEmail}
          currentEmail={user.email ?? ''}
          pendingEmail={pendingEmail}
          mfaMethod={mfaStatus.primaryMethod}
          callbackMessage={callbackMessage ?? null}
        />
      </div>

      {/* Password */}
      <div className="border-t border-outline-variant/30 px-4 py-4 sm:px-6">
        <div className="mb-4 flex items-start gap-3">
          <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-on-surface-variant" />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-on-surface">Senha</p>
            <p className="mt-0.5 text-xs text-on-surface-variant">Altere sua senha de acesso.</p>
          </div>
        </div>
        <ChangePasswordForm
          canChangePassword={canChangePassword}
          mfaMethod={mfaStatus.primaryMethod}
        />
      </div>

      {/* 2FA */}
      <div className="border-t border-outline-variant/30 px-4 py-4 sm:px-6 sm:pb-6">
        <div className="mb-4 flex items-start gap-3">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-on-surface-variant" />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-on-surface">Autenticação em dois fatores</p>
            <p className="mt-0.5 text-xs text-on-surface-variant">
              Adicione uma camada extra de segurança à sua conta.
            </p>
          </div>
        </div>
        <TwoFactorSettings
          totpEnabled={mfaStatus.totpEnabled}
          emailEnabled={mfaStatus.emailEnabled}
          factorId={mfaStatus.factorId}
          hasPendingSetup={mfaStatus.hasPendingSetup}
          unusedBackupCodes={mfaExtras.unusedBackupCodes}
          loginEmail={user.email ?? ''}
        />

        {(mfaStatus.totpEnabled || mfaStatus.emailEnabled) && (
          <div className="mt-6 border-t border-outline-variant/30 pt-5">
            <p className="mb-3 text-sm font-semibold text-on-surface">Dispositivos confiados</p>
            <TrustedDevicesSettings devices={trustedDevices} />
          </div>
        )}
      </div>
    </div>
  )
}
