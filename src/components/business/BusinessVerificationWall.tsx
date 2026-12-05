'use client'

import { useActionState, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { submitBusinessVerificationDocuments } from '@/lib/actions/business-verification'
import type { VerificationSubmitState } from '@/lib/business/business-verification-types'
import { BusinessVerificationAwaitingPanel } from '@/components/business/BusinessVerificationAwaitingPanel'
import { BusinessVerificationUploadForm } from '@/components/business/BusinessVerificationUploadForm'
import { BusinessSuspendedPanel } from '@/components/business/BusinessSuspendedPanel'
import {
  canResubmitVerificationWhileSuspended,
  getAccountSuspensionReasonDefinition,
} from '@/lib/business/account-suspension-reasons'
import type { AccountSuspensionReason } from '@/lib/business/account-suspension-reasons'
import { ShieldAlert, ShieldX } from 'lucide-react'
import type { BusinessAccountStatus } from '@/lib/business/account-status'

type Props = {
  businessName: string
  personKind: 'pf' | 'pj'
  accountStatus: BusinessAccountStatus
  verificationNote: string | null
  suspensionReason: AccountSuspensionReason | null
  verificationSubmittedAt: string | null
  priorDocuments: Array<{ id: string; doc_kind: string; file_name: string; created_at: string }>
}

type ViewMode = 'awaiting' | 'initial-upload' | 'additional-upload'

const initialState: VerificationSubmitState = undefined

function resolveInitialView(
  hasSubmission: boolean,
  accountStatus: BusinessAccountStatus,
): ViewMode {
  if (accountStatus !== 'pending_verification') return 'awaiting'
  return hasSubmission ? 'awaiting' : 'initial-upload'
}

export function BusinessVerificationWall({
  businessName,
  personKind,
  accountStatus,
  verificationNote,
  suspensionReason,
  verificationSubmittedAt,
  priorDocuments,
}: Props) {
  const router = useRouter()
  const [state, formAction, pending] = useActionState(submitBusinessVerificationDocuments, initialState)
  const formKeyRef = useRef(0)

  const docLabel = personKind === 'pj' ? 'CNPJ' : 'CPF'
  const isPendingVerification = accountStatus === 'pending_verification'
  const hasSubmission = Boolean(verificationSubmittedAt || priorDocuments.length > 0)

  const [view, setView] = useState<ViewMode>(() =>
    resolveInitialView(hasSubmission, accountStatus),
  )
  const [lastSubmittedAt, setLastSubmittedAt] = useState<string | null>(verificationSubmittedAt)
  const handledSuccessAtRef = useRef<string | null>(null)

  useEffect(() => {
    setLastSubmittedAt(verificationSubmittedAt)
  }, [verificationSubmittedAt])

  useEffect(() => {
    if (!state || !('success' in state)) return
    if (handledSuccessAtRef.current === state.submittedAt) return

    handledSuccessAtRef.current = state.submittedAt
    setLastSubmittedAt(state.submittedAt)
    setView('awaiting')
    formKeyRef.current += 1
    router.refresh()
  }, [state, router])

  const submitError = state && 'error' in state ? state.error : null
  const justSubmittedAt = state && 'success' in state ? state.submittedAt : null
  const suspendedCopy = getAccountSuspensionReasonDefinition(suspensionReason)

  return (
    <div className="mx-auto w-full max-w-2xl py-4 sm:py-6">
      <article className="overflow-hidden rounded-3xl border border-outline-variant/30 bg-surface-container-lowest shadow-[0_8px_32px_rgba(0,80,97,0.08)] dark:shadow-[0_8px_32px_rgba(0,0,0,0.25)]">
        <header className="relative overflow-hidden border-b border-outline-variant/20 bg-gradient-to-br from-amber-500/10 via-surface-container-lowest to-primary/[0.06] px-5 py-6 sm:px-8 sm:py-7">
          <div
            className="pointer-events-none absolute -right-6 -top-8 h-28 w-28 rounded-full bg-amber-500/15 blur-3xl"
            aria-hidden
          />
          <div className="relative flex items-start gap-4">
            <span
              className={[
                'flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ring-1',
                isPendingVerification
                  ? 'bg-amber-500/15 text-amber-700 ring-amber-500/20 dark:text-amber-300'
                  : 'bg-error/10 text-error ring-error/20',
              ].join(' ')}
            >
              {isPendingVerification ? (
                <ShieldAlert className="h-6 w-6" aria-hidden />
              ) : (
                <ShieldX className="h-6 w-6" aria-hidden />
              )}
            </span>
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-wide text-on-surface-variant">
                {isPendingVerification ? 'Conta em verificação' : 'Conta suspensa'}
              </p>
              <h1 className="mt-1 text-xl font-bold tracking-tight text-on-surface sm:text-2xl">
                {isPendingVerification
                  ? 'Verificação de titularidade'
                  : suspendedCopy.clientTitle}
              </h1>
              <p className="mt-1.5 inline-flex max-w-full truncate rounded-full bg-surface-container-high/70 px-3 py-1 text-sm font-semibold text-on-surface">
                {businessName}
              </p>
            </div>
          </div>
        </header>

        <div className="space-y-6 px-5 py-6 sm:px-8 sm:py-7">
          {isPendingVerification ? (
            <>
              {view === 'awaiting' ? (
                <BusinessVerificationAwaitingPanel
                  businessName={businessName}
                  verificationNote={verificationNote}
                  verificationSubmittedAt={lastSubmittedAt}
                  priorDocuments={priorDocuments}
                  justSubmittedAt={justSubmittedAt}
                  onSendAdditional={() => setView('additional-upload')}
                />
              ) : null}

              {view === 'initial-upload' ? (
                <>
                  <InitialUploadIntro
                    docLabel={docLabel}
                    verificationNote={verificationNote}
                  />
                  <form key={`initial-${formKeyRef.current}`} action={formAction}>
                    <BusinessVerificationUploadForm
                      personKind={personKind}
                      pending={pending}
                      error={submitError}
                      variant="primary"
                    />
                  </form>
                </>
              ) : null}

              {view === 'additional-upload' ? (
                <form key={`additional-${formKeyRef.current}`} action={formAction}>
                  <BusinessVerificationUploadForm
                    personKind={personKind}
                    pending={pending}
                    error={submitError}
                    variant="secondary"
                    onCancel={() => setView('awaiting')}
                  />
                </form>
              ) : null}
            </>
          ) : (
            <BusinessSuspendedPanel
              suspensionReason={suspensionReason}
              verificationNote={verificationNote}
              personKind={personKind}
              priorDocuments={priorDocuments}
              canResubmitDocuments={canResubmitVerificationWhileSuspended(suspensionReason)}
              formAction={formAction}
              pending={pending}
              submitError={submitError}
              justSubmittedAt={justSubmittedAt}
              formKey={formKeyRef.current}
            />
          )}
        </div>
      </article>
    </div>
  )
}

function InitialUploadIntro({
  docLabel,
  verificationNote,
}: {
  docLabel: string
  verificationNote: string | null
}) {
  return (
    <section className="space-y-4 text-sm leading-relaxed text-on-surface-variant">
      <p>
        Precisamos confirmar seu vínculo com o {docLabel} cadastrado. Enquanto a verificação não for
        concluída, o painel e a página pública ficam pausados.
      </p>
      <details className="group rounded-2xl border border-outline-variant/25 bg-surface-container-high/30 open:bg-surface-container-high/50">
        <summary className="cursor-pointer list-none px-4 py-3 text-sm font-semibold text-on-surface marker:content-none [&::-webkit-details-marker]:hidden">
          O que enviar e privacidade (LGPD)
        </summary>
        <div className="space-y-3 border-t border-outline-variant/20 px-4 py-3 text-sm leading-relaxed">
          <p>
            Envie documento com foto, Cartão CNPJ ou Contrato Social, conforme o caso. Evite incluir
            dados além do necessário para a verificação.
          </p>
          <p className="rounded-xl border border-amber-500/20 bg-amber-500/5 px-3 py-2.5 text-xs">
            Documentos com foto podem conter dados sensíveis (Art. 11, LGPD). Serão usados só para
            confirmar titularidade, com acesso restrito, e eliminados após a conclusão do processo.
          </p>
        </div>
      </details>
      {verificationNote ? (
        <div className="rounded-2xl border border-primary/20 bg-primary/5 px-4 py-3 text-on-surface">
          <p className="font-semibold">Orientação da equipe</p>
          <p className="mt-1">{verificationNote}</p>
        </div>
      ) : null}
    </section>
  )
}
