'use client'

import { CheckCircle2, Clock3, FileText, Plus, ShieldCheck } from 'lucide-react'
import { formatVerificationDocKind } from '@/lib/business/verification-doc-kinds'

type DocumentRow = {
  id: string
  doc_kind: string
  file_name: string
  created_at: string
}

type Props = {
  businessName: string
  verificationNote: string | null
  verificationSubmittedAt: string | null
  priorDocuments: DocumentRow[]
  justSubmittedAt: string | null
  onSendAdditional: () => void
}

function formatSubmittedAt(iso: string | null): string | null {
  if (!iso) return null
  try {
    return new Date(iso).toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return null
  }
}

export function BusinessVerificationAwaitingPanel({
  businessName,
  verificationNote,
  verificationSubmittedAt,
  priorDocuments,
  justSubmittedAt,
  onSendAdditional,
}: Props) {
  const lastSubmittedLabel = formatSubmittedAt(justSubmittedAt ?? verificationSubmittedAt)

  return (
    <div className="space-y-5">
      {justSubmittedAt ? (
        <div
          role="status"
          className="flex items-start gap-3 rounded-2xl border border-green-500/30 bg-green-500/5 px-4 py-3 text-sm text-on-surface"
        >
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-green-600" aria-hidden />
          <div>
            <p className="font-semibold text-green-800 dark:text-green-300">Documento enviado com sucesso</p>
            <p className="mt-0.5 text-on-surface-variant">
              Sua equipe já pode analisar o arquivo. Você não precisa fazer nada por enquanto.
            </p>
          </div>
        </div>
      ) : null}

      <div className="relative overflow-hidden rounded-2xl border border-primary/20 bg-gradient-to-br from-primary/[0.08] via-surface-container-lowest to-tertiary/[0.06] p-5 sm:p-6">
        <div
          className="pointer-events-none absolute -right-8 -top-10 h-32 w-32 rounded-full bg-primary/15 blur-3xl"
          aria-hidden
        />
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-start">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary/15 text-primary ring-1 ring-primary/20">
            <Clock3 className="h-6 w-6 animate-pulse" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold uppercase tracking-wide text-primary">Em análise</p>
            <h2 className="mt-1 text-lg font-bold text-on-surface sm:text-xl">Aguarde a verificação</h2>
            <p className="mt-2 text-sm leading-relaxed text-on-surface-variant">
              Recebemos seus documentos para <span className="font-semibold text-on-surface">{businessName}</span>.
              Nossa equipe está analisando e você será liberado assim que a titularidade for confirmada.
            </p>
            {lastSubmittedLabel ? (
              <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-surface-container-high/80 px-3 py-1 text-xs font-medium text-on-surface-variant">
                <ShieldCheck className="h-3.5 w-3.5 text-primary" aria-hidden />
                Último envio: {lastSubmittedLabel}
              </p>
            ) : null}
          </div>
        </div>
      </div>

      <ol className="grid gap-2 sm:grid-cols-3" aria-label="Progresso da verificação">
        {[
          { label: 'Documentos enviados', done: true },
          { label: 'Análise em andamento', done: true, current: true },
          { label: 'Conta liberada', done: false },
        ].map((step, index) => (
          <li
            key={step.label}
            className={[
              'rounded-xl border px-3 py-3 text-center',
              step.current
                ? 'border-primary/30 bg-primary/5'
                : step.done
                  ? 'border-green-500/25 bg-green-500/5'
                  : 'border-outline-variant/25 bg-surface-container-high/30',
            ].join(' ')}
          >
            <span
              className={[
                'mx-auto mb-1.5 flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold',
                step.current
                  ? 'bg-primary text-on-primary'
                  : step.done
                    ? 'bg-green-600 text-white'
                    : 'bg-surface-container-high text-on-surface-variant',
              ].join(' ')}
            >
              {index + 1}
            </span>
            <p className="text-[11px] font-semibold leading-snug text-on-surface sm:text-xs">{step.label}</p>
          </li>
        ))}
      </ol>

      {verificationNote ? (
        <div className="rounded-2xl border border-primary/20 bg-primary/5 px-4 py-3 text-sm text-on-surface">
          <p className="font-semibold">Orientação da equipe</p>
          <p className="mt-1 leading-relaxed text-on-surface-variant">{verificationNote}</p>
        </div>
      ) : null}

      {priorDocuments.length > 0 ? (
        <div className="rounded-2xl border border-outline-variant/25 bg-surface-container-high/30 p-4">
          <p className="mb-3 text-xs font-bold uppercase tracking-wide text-on-surface-variant">
            Documentos recebidos
          </p>
          <ul className="space-y-2">
            {priorDocuments.slice(0, 8).map((doc) => (
              <li
                key={doc.id}
                className="flex items-center gap-3 rounded-xl bg-surface-container-lowest px-3 py-2.5"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <FileText className="h-4 w-4" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-on-surface">{doc.file_name}</p>
                  <p className="text-xs text-on-surface-variant">
                    {formatVerificationDocKind(doc.doc_kind)}
                    {doc.created_at
                      ? ` · ${formatSubmittedAt(doc.created_at) ?? ''}`
                      : null}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="rounded-2xl border border-outline-variant/25 bg-surface-container-high/20 px-4 py-4 text-sm text-on-surface-variant">
        <p className="font-medium text-on-surface">Enquanto isso</p>
        <ul className="mt-2 list-inside list-disc space-y-1 text-sm leading-relaxed">
          <li>O painel e a página pública de agendamento permanecem pausados.</li>
          <li>O prazo usual de análise é de 1 a 2 dias úteis.</li>
          <li>Você receberá acesso automaticamente após a aprovação.</li>
        </ul>
      </div>

      <button
        type="button"
        onClick={onSendAdditional}
        className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-outline-variant/40 bg-surface-container-lowest px-4 py-3 text-sm font-semibold text-on-surface transition-colors hover:bg-surface-container-high"
      >
        <Plus className="h-4 w-4" aria-hidden />
        Enviar documento adicional
      </button>
    </div>
  )
}
