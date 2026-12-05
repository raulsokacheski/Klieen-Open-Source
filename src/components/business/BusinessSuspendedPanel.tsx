import Link from 'next/link'
import { AlertCircle, CheckCircle2, FileText, LifeBuoy, MessageSquareWarning } from 'lucide-react'
import { BusinessVerificationDocumentGuide } from '@/components/business/BusinessVerificationDocumentGuide'
import { BusinessVerificationUploadForm } from '@/components/business/BusinessVerificationUploadForm'
import { formatVerificationDocKind } from '@/lib/business/verification-doc-kinds'
import {
  getAccountSuspensionReasonDefinition,
  type AccountSuspensionReason,
} from '@/lib/business/account-suspension-reasons'

type DocumentRow = {
  id: string
  doc_kind: string
  file_name: string
  created_at: string
}

type Props = {
  suspensionReason: AccountSuspensionReason | null
  verificationNote: string | null
  personKind: 'pf' | 'pj'
  priorDocuments: DocumentRow[]
  canResubmitDocuments: boolean
  formAction: (payload: FormData) => void
  pending: boolean
  submitError: string | null
  justSubmittedAt: string | null
  formKey: number
}

export function BusinessSuspendedPanel({
  suspensionReason,
  verificationNote,
  personKind,
  priorDocuments,
  canResubmitDocuments,
  formAction,
  pending,
  submitError,
  justSubmittedAt,
  formKey,
}: Props) {
  const definition = getAccountSuspensionReasonDefinition(suspensionReason)

  return (
    <div className="space-y-5">
      {justSubmittedAt ? (
        <div
          role="status"
          className="flex items-start gap-3 rounded-2xl border border-green-500/30 bg-green-500/5 px-4 py-3 text-sm text-on-surface"
        >
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-green-600" aria-hidden />
          <div>
            <p className="font-semibold text-green-800 dark:text-green-300">Novos documentos recebidos</p>
            <p className="mt-0.5 text-on-surface-variant">
              Sua conta voltou para análise. Nossa equipe revisará os arquivos em breve.
            </p>
          </div>
        </div>
      ) : null}

      <div className="rounded-2xl border border-error/25 bg-error/5 px-4 py-4 sm:px-5 sm:py-5">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-error/10 text-error">
            <MessageSquareWarning className="h-5 w-5" aria-hidden />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-wide text-error">Motivo da suspensão</p>
            <p className="mt-1 text-sm font-semibold text-on-surface">{definition.clientTitle}</p>
            <p className="mt-2 text-sm leading-relaxed text-on-surface-variant">{definition.clientSummary}</p>
          </div>
        </div>
      </div>

      {verificationNote ? (
        <div className="rounded-2xl border border-primary/20 bg-primary/5 px-4 py-3 text-sm text-on-surface">
          <p className="font-semibold">Mensagem da equipe KLIEEN</p>
          <p className="mt-1 leading-relaxed text-on-surface-variant">{verificationNote}</p>
        </div>
      ) : null}

      {canResubmitDocuments ? (
        <>
          <BusinessVerificationDocumentGuide personKind={personKind} />

          {priorDocuments.length > 0 ? (
            <div className="rounded-2xl border border-outline-variant/25 bg-surface-container-high/30 p-4">
              <p className="mb-3 text-xs font-bold uppercase tracking-wide text-on-surface-variant">
                Envios anteriores (não aceitos)
              </p>
              <ul className="space-y-2">
                {priorDocuments.slice(0, 5).map((doc) => (
                  <li
                    key={doc.id}
                    className="flex items-center gap-3 rounded-xl bg-surface-container-lowest px-3 py-2.5 opacity-80"
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-error/10 text-error">
                      <FileText className="h-4 w-4" aria-hidden />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-on-surface">{doc.file_name}</p>
                      <p className="text-xs text-on-surface-variant">
                        {formatVerificationDocKind(doc.doc_kind)}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <form key={`resubmit-${formKey}`} action={formAction}>
            <BusinessVerificationUploadForm
              personKind={personKind}
              pending={pending}
              error={submitError}
              variant="primary"
              submitLabel="Enviar novos documentos"
            />
          </form>
        </>
      ) : (
        <>
          <section className="rounded-2xl border border-outline-variant/25 bg-surface-container-high/30 px-4 py-4">
            <div className="mb-3 flex items-center gap-2">
              <LifeBuoy className="h-4 w-4 text-primary" aria-hidden />
              <h2 className="text-sm font-bold text-on-surface">Como recorrer ou regularizar</h2>
            </div>
            <ol className="space-y-3">
              {definition.appealSteps.map((step, index) => (
                <li key={step} className="flex gap-3 text-sm leading-relaxed text-on-surface-variant">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
                    {index + 1}
                  </span>
                  <span className="pt-0.5">{step}</span>
                </li>
              ))}
            </ol>
          </section>

          <div className="rounded-2xl border border-outline-variant/25 bg-surface-container-high/20 px-4 py-3 text-xs leading-relaxed text-on-surface-variant">
            <div className="flex items-start gap-2">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-on-surface-variant" aria-hidden />
              <p>
                Enquanto a conta estiver suspensa, o painel e a página pública de agendamento permanecem
                indisponíveis. A reativação é feita manualmente após análise do suporte.
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row">
            <Link
              href="/p/dashboard/help"
              className="inline-flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-on-primary hover:opacity-90"
            >
              <LifeBuoy className="h-4 w-4" aria-hidden />
              Abrir suporte / recurso
            </Link>
            <Link
              href="/termos-de-uso"
              className="inline-flex flex-1 cursor-pointer items-center justify-center rounded-xl border border-outline-variant/40 bg-surface-container-lowest px-4 py-3 text-sm font-semibold text-on-surface transition-colors hover:bg-surface-container-high"
            >
              Ver termos de uso
            </Link>
          </div>
        </>
      )}
    </div>
  )
}
