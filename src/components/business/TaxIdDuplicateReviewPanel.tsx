'use client'

import { useActionState, useState } from 'react'
import { requestTaxIdOwnershipReview } from '@/lib/actions/tickets'
import { TaxIdOwnershipDeclaration } from '@/components/business/TaxIdOwnershipDeclaration'
import type { LegalPersonType } from '@/lib/validation/br-tax-id'
import { AlertTriangle, CheckCircle2, Loader2, ShieldQuestion, X } from 'lucide-react'

type PersonKind = 'pf' | 'pj'

type Props = {
  legalPersonType: PersonKind
  taxId: string
  businessName: string
  context: 'register' | 'legal_update'
  onDismiss?: () => void
}

export function TaxIdDuplicateReviewPanel({
  legalPersonType,
  taxId,
  businessName,
  context,
  onDismiss,
}: Props) {
  const [isOpen, setIsOpen] = useState(false)
  const [notes, setNotes] = useState('')
  const [state, formAction, isPending] = useActionState(requestTaxIdOwnershipReview, undefined)

  const docLabel = legalPersonType === 'pf' ? 'CPF' : 'CNPJ'

  if (state && 'success' in state) {
    return (
      <div className="mb-5 rounded-2xl border border-tertiary/30 bg-tertiary/8 p-4 text-sm">
        <div className="flex items-start gap-3">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-tertiary" aria-hidden />
          <div>
            <p className="font-semibold text-on-surface">Solicitação enviada</p>
            <p className="mt-1 leading-relaxed text-on-surface-variant">
              Chamado <span className="font-mono font-bold">#{state.ticketNumber}</span> criado.
              Nossa equipe vai analisar a titularidade do {docLabel} e entrar em contato por e-mail.
            </p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <>
      <div className="mb-5 rounded-2xl border border-warning/35 bg-warning/8 p-4 text-sm">
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-warning" aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-on-surface">Documento já cadastrado</p>
            <p className="mt-1 leading-relaxed text-on-surface-variant">
              Já existe um negócio registrado com este {docLabel}. Se você é o titular ou representante
              legal, pode solicitar uma revisão de titularidade para nossa equipe analisar.
            </p>
            <button
              type="button"
              onClick={() => setIsOpen(true)}
              className="mt-3 inline-flex cursor-pointer items-center gap-2 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-on-primary transition hover:brightness-105"
            >
              <ShieldQuestion className="h-4 w-4" aria-hidden />
              Solicitar revisão de titularidade
            </button>
          </div>
        </div>
      </div>

      {isOpen ? (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="tax-id-review-title"
        >
          <div className="relative w-full max-w-lg rounded-3xl border border-outline-variant/35 bg-surface-container-lowest shadow-2xl">
            <button
              type="button"
              onClick={() => {
                if (isPending) return
                setIsOpen(false)
                onDismiss?.()
              }}
              className="absolute right-4 top-4 cursor-pointer rounded-xl p-1.5 text-on-surface-variant hover:bg-surface-container-high"
              aria-label="Fechar"
            >
              <X className="h-5 w-5" />
            </button>

            <form action={formAction} className="px-5 py-5 sm:px-6">
              <div className="flex items-start gap-3 pr-8">
                <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                  <ShieldQuestion className="h-5 w-5" aria-hidden />
                </span>
                <div className="min-w-0">
                  <h2 id="tax-id-review-title" className="text-base font-bold text-on-surface">
                    Solicitar revisão de titularidade
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-on-surface-variant">
                    Abriremos um chamado para a equipe administrativa verificar quem é o titular deste{' '}
                    {docLabel}. Envie apenas informações verdadeiras; dados falsos podem resultar em
                    suspensão da conta.
                  </p>
                </div>
              </div>

              <input type="hidden" name="legal_person_type" value={legalPersonType} />
              <input type="hidden" name="cnpj" value={taxId} />
              <input type="hidden" name="proposed_business_name" value={businessName} />
              <input type="hidden" name="review_context" value={context} />

              <div className="mt-4 space-y-3">
                <label className="block text-sm font-medium text-on-surface-variant" htmlFor="review_notes">
                  Observações (opcional)
                </label>
                <textarea
                  id="review_notes"
                  name="user_notes"
                  rows={4}
                  maxLength={2000}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ex.: sou o titular do CNPJ e a conta antiga foi criada por ex-funcionário..."
                  className="w-full rounded-xl border border-outline-variant bg-surface-container-high px-3 py-2.5 text-sm text-on-surface placeholder:text-outline focus:border-transparent focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>

              <div className="mt-4">
                <TaxIdOwnershipDeclaration
                  personKind={legalPersonType}
                  id="tax_id_review_ownership_declaration"
                />
              </div>

              {state && 'error' in state ? (
                <div className="mt-4 rounded-2xl border border-error/20 bg-error/10 px-3 py-3 text-xs text-error">
                  {state.error}
                </div>
              ) : null}

              <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => {
                    if (isPending) return
                    setIsOpen(false)
                  }}
                  disabled={isPending}
                  className="inline-flex min-h-[42px] cursor-pointer items-center justify-center rounded-xl border border-outline-variant px-4 py-2 text-sm font-semibold text-on-surface transition hover:bg-surface-container-high disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-on-primary transition hover:brightness-105 disabled:opacity-50"
                >
                  {isPending ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                      Enviando…
                    </>
                  ) : (
                    'Enviar solicitação'
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </>
  )
}
