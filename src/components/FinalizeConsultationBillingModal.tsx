'use client'

import { useEffect, useState } from 'react'
import { CalendarClock, Loader2, Plus, Trash2, X } from 'lucide-react'
import {
  type BookingRequest,
} from '@/lib/actions/booking-request'
import {
  getCheckoutReturnReminderOptions,
  type CheckoutReturnReminderOptions,
} from '@/lib/actions/return-reminders'
import {
  BILLING_PAYMENT_METHOD_LABELS,
  BILLING_PAYMENT_METHOD_VALUES,
  billingInputFromRow,
  amountDigitsForBillingSplit,
  type BillingPaymentMethod,
  type ConsultationBillingInput,
} from '@/lib/consultation-billing'
import {
  computeReturnDueDate,
  formatDueDatePt,
  periodLabelMonths,
  type ReturnReminderIntervalMonths,
} from '@/lib/notifications/return-reminder-utils'
import {
  digitsOnlyCurrencyInput,
  formatBrlTypingFromDigits,
  parseDigitsToCents,
} from '@/lib/currency/brl-input'

function centsToDigits(cents: number | null): string {
  if (cents == null || cents <= 0) return ''
  return String(cents)
}

export type FinalizeConsultationSubmitPayload = {
  billing: ConsultationBillingInput
  /** undefined = não alterar retorno; null = sem retorno; number = intervalo em meses */
  returnIntervalMonths?: ReturnReminderIntervalMonths | null
}

export type FinalizeConsultationBillingModalProps = {
  request: BookingRequest
  submitBilling: (input: FinalizeConsultationSubmitPayload) => Promise<{ error?: string }>
  submitLabel: string
  heading?: string
  /** Exibir seção de retorno pós-consulta (check-out). Desligar ao editar cobrança. */
  showReturnReminder?: boolean
  /** Pré-carregado no servidor para exibir a seção sem esperar server action no cliente. */
  initialReturnReminderOptions?: CheckoutReturnReminderOptions | null
  onClose: () => void
  onSuccess?: (payload?: FinalizeConsultationSubmitPayload) => void
}

function applyReturnReminderOptions(
  opts: CheckoutReturnReminderOptions,
  setReturnEnabled: (v: boolean) => void,
  setReturnIntervals: (v: ReturnReminderIntervalMonths[]) => void,
  setReturnInterval: (v: ReturnReminderIntervalMonths | null) => void,
  setSkipReturn: (v: boolean) => void,
) {
  setReturnEnabled(opts.enabled)
  setReturnIntervals(opts.intervals)
  if (opts.enabled && opts.defaultIntervalMonths) {
    setReturnInterval(opts.defaultIntervalMonths)
    setSkipReturn(false)
  }
}

function pickBillingFields(request: BookingRequest) {
  return {
    billing_was_charged: request.billing_was_charged,
    billing_amount_cents: request.billing_amount_cents,
    billing_payment_method: request.billing_payment_method,
    billing_card_installments: request.billing_card_installments,
    billing_payment_splits: request.billing_payment_splits,
    billing_notes: request.billing_notes,
    billing_updated_at: request.billing_updated_at,
  }
}

type SplitDraft = {
  key: string
  method: BillingPaymentMethod | ''
  amountDigits: string
  installments: number
}

function newSplitDraft(partial?: Partial<SplitDraft>): SplitDraft {
  return {
    key: partial?.key ?? `split-${Math.random().toString(36).slice(2, 9)}`,
    method: partial?.method ?? '',
    amountDigits: partial?.amountDigits ?? '',
    installments: partial?.installments ?? 1,
  }
}

function splitsFromInitial(initial: ReturnType<typeof billingInputFromRow>): SplitDraft[] {
  if (initial.paymentSplits.length > 0) {
    return initial.paymentSplits.map((s) =>
      newSplitDraft({
        method: s.method,
        amountDigits: centsToDigits(s.amountCents),
        installments: s.cardInstallments && s.cardInstallments >= 1 ? s.cardInstallments : 1,
      }),
    )
  }
  return [newSplitDraft()]
}

export function FinalizeConsultationBillingModal(props: FinalizeConsultationBillingModalProps) {
  const { request } = props
  const remountKey = `${request.id}:${request.billing_updated_at ?? ''}`
  return <FinalizeConsultationBillingModalInner key={remountKey} {...props} />
}

function FinalizeConsultationBillingModalInner({
  request,
  submitBilling,
  submitLabel,
  heading = 'Registrar cobrança',
  showReturnReminder = true,
  initialReturnReminderOptions = null,
  onClose,
  onSuccess,
}: FinalizeConsultationBillingModalProps) {
  const initial = billingInputFromRow(pickBillingFields(request))
  const prefetchedReturnOptions = initialReturnReminderOptions ?? undefined

  /** useState (não useTransition): o pending termina quando a action retorna,
   * sem ficar preso até router.push/refresh do onSuccess. */
  const [isPending, setIsPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [wasCharged, setWasCharged] = useState(initial.wasCharged)
  const [amountDigits, setAmountDigits] = useState(
    initial.amountCents != null && initial.amountCents > 0 ? centsToDigits(initial.amountCents) : '',
  )
  const [paymentSplits, setPaymentSplits] = useState<SplitDraft[]>(() => splitsFromInitial(initial))
  const [notes, setNotes] = useState(initial.notes ?? '')

  const [returnOptionsLoading, setReturnOptionsLoading] = useState(
    showReturnReminder && !prefetchedReturnOptions,
  )
  const [returnEnabled, setReturnEnabled] = useState(prefetchedReturnOptions?.enabled ?? false)
  const [returnIntervals, setReturnIntervals] = useState<ReturnReminderIntervalMonths[]>(
    prefetchedReturnOptions?.intervals ?? [],
  )
  const [returnInterval, setReturnInterval] = useState<ReturnReminderIntervalMonths | null>(
    prefetchedReturnOptions?.enabled && prefetchedReturnOptions.defaultIntervalMonths
      ? prefetchedReturnOptions.defaultIntervalMonths
      : null,
  )
  const [skipReturn, setSkipReturn] = useState(false)

  useEffect(() => {
    if (!showReturnReminder) {
      setReturnOptionsLoading(false)
      return
    }
    if (prefetchedReturnOptions) {
      applyReturnReminderOptions(
        prefetchedReturnOptions,
        setReturnEnabled,
        setReturnIntervals,
        setReturnInterval,
        setSkipReturn,
      )
      setReturnOptionsLoading(false)
      return
    }
    let cancelled = false
    setReturnOptionsLoading(true)
    void getCheckoutReturnReminderOptions(request.professional_id).then((opts) => {
      if (cancelled) return
      applyReturnReminderOptions(
        opts,
        setReturnEnabled,
        setReturnIntervals,
        setReturnInterval,
        setSkipReturn,
      )
      setReturnOptionsLoading(false)
    })
    return () => {
      cancelled = true
    }
  }, [showReturnReminder, request.professional_id, prefetchedReturnOptions])

  useEffect(() => {
    if (!wasCharged) return
    setPaymentSplits((prev) => {
      if (prev.length !== 1) return prev
      const only = prev[0]!
      if (only.amountDigits === amountDigits) return prev
      return [{ ...only, amountDigits }]
    })
  }, [wasCharged, amountDigits])

  const predictedDueDate =
    !skipReturn && returnInterval != null
      ? computeReturnDueDate(new Date(), returnInterval)
      : null

  const splitSumCents = wasCharged
    ? paymentSplits.reduce((acc, s) => acc + (s.amountDigits ? parseDigitsToCents(s.amountDigits) : 0), 0)
    : 0
  const totalCents = wasCharged && amountDigits ? parseDigitsToCents(amountDigits) : 0
  const splitMismatch = wasCharged && amountDigits && splitSumCents !== totalCents

  function buildPayload(): FinalizeConsultationSubmitPayload {
    const cents =
      !wasCharged || !amountDigits
        ? null
        : parseDigitsToCents(amountDigits)
    const splitsWithMethod = wasCharged
      ? paymentSplits.filter((s) => s.method)
      : []
    const billing: ConsultationBillingInput = {
      wasCharged: wasCharged,
      amountCents: wasCharged ? cents : null,
      paymentSplits: wasCharged
        ? splitsWithMethod.map((s) => ({
            method: s.method as BillingPaymentMethod,
            amountCents: parseDigitsToCents(
              amountDigitsForBillingSplit(s.amountDigits, amountDigits, splitsWithMethod.length),
            ),
            cardInstallments: s.method === 'credit_card' ? s.installments : null,
          }))
        : [],
      notes: notes.trim() ? notes.trim() : null,
    }

    if (!showReturnReminder) {
      return { billing }
    }

    if (!returnEnabled) {
      // Módulo desligado para o profissional: não criar retorno e cancelar vínculo desta consulta.
      return { billing, returnIntervalMonths: null }
    }

    return {
      billing,
      returnIntervalMonths: skipReturn ? null : returnInterval,
    }
  }

  async function handleSubmit() {
    setError(null)
    if (showReturnReminder && returnEnabled && !skipReturn && returnInterval == null) {
      setError('Selecione um intervalo de retorno ou marque "Sem retorno programado".')
      return
    }

    const payload = buildPayload()
    setIsPending(true)
    try {
      const res = await submitBilling(payload)
      if (res.error) {
        setError(res.error)
        return
      }
      // Fecha o modal e libera o spinner antes da navegação/refresh do caller.
      onClose()
      onSuccess?.(payload)
    } finally {
      setIsPending(false)
    }
  }

  const amountPreview = formatBrlTypingFromDigits(amountDigits)

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isPending) onClose()
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="billing-modal-title"
    >
      <div className="relative w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl border border-outline-variant/40 bg-surface-container-low shadow-xl dark:bg-surface-container-low">
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-outline-variant/30 bg-surface-container-low px-4 py-3 dark:bg-surface-container-low">
          <h2 id="billing-modal-title" className="text-base font-bold text-on-surface">
            {heading}
          </h2>
          <button
            type="button"
            onClick={() => !isPending && onClose()}
            className="flex h-9 w-9 items-center justify-center rounded-xl text-on-surface-variant hover:bg-surface-container-highest transition-colors cursor-pointer"
            aria-label="Fechar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-4">
          <div className="rounded-xl border border-outline-variant/35 bg-surface/60 px-3 py-2 text-sm text-on-surface">
            <p className="font-semibold">{request.patient_name}</p>
            {request.service_name ? (
              <p className="text-xs text-on-surface-variant mt-0.5">{request.service_name}</p>
            ) : null}
            {request.location_name?.trim() ? (
              <p className="text-xs text-on-surface-variant mt-0.5">
                Unidade: <span className="text-on-surface">{request.location_name.trim()}</span>
              </p>
            ) : null}
            {request.patient_convenio ? (
              <p className="text-xs text-on-surface-variant mt-2">
                Convênio no agendamento: <span className="text-on-surface">{request.patient_convenio}</span>
              </p>
            ) : null}
          </div>

          <fieldset className="space-y-2">
            <legend className="text-xs font-semibold uppercase tracking-wide text-on-surface-variant mb-2">
              Consulta cobrada?
            </legend>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setWasCharged(true)}
                className={`cursor-pointer rounded-xl px-3 py-2 text-sm font-semibold border transition-colors ${
                  wasCharged
                    ? 'border-primary bg-primary/12 text-primary'
                    : 'border-outline-variant/50 text-on-surface-variant hover:bg-surface-container-highest'
                }`}
              >
                Sim
              </button>
              <button
                type="button"
                onClick={() => {
                  setWasCharged(false)
                  setPaymentSplits([newSplitDraft()])
                  setAmountDigits('')
                }}
                className={`cursor-pointer rounded-xl px-3 py-2 text-sm font-semibold border transition-colors ${
                  !wasCharged
                    ? 'border-primary bg-primary/12 text-primary'
                    : 'border-outline-variant/50 text-on-surface-variant hover:bg-surface-container-highest'
                }`}
              >
                Não
              </button>
            </div>
          </fieldset>

          {wasCharged && (
            <>
              <div>
                <label htmlFor="bill-amount" className="mb-1.5 block text-xs font-semibold text-on-surface-variant">
                  Valor cobrado (R$)
                </label>
                <input
                  id="bill-amount"
                  inputMode="numeric"
                  autoComplete="off"
                  value={amountPreview}
                  onChange={(e) => setAmountDigits(digitsOnlyCurrencyInput(e.target.value))}
                  className="w-full rounded-xl border border-outline-variant/50 bg-surface px-3 py-2.5 text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/40"
                  placeholder="R$ 0,00"
                />
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-on-surface-variant">
                    Formas de pagamento
                  </p>
                  {paymentSplits.length < 10 ? (
                    <button
                      type="button"
                      onClick={() => setPaymentSplits((prev) => [...prev, newSplitDraft()])}
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-primary hover:bg-primary/10 cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden />
                      Adicionar
                    </button>
                  ) : null}
                </div>

                {paymentSplits.map((split, index) => (
                  <div
                    key={split.key}
                    className="rounded-xl border border-outline-variant/40 bg-surface/50 p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold uppercase tracking-wide text-on-surface-variant">
                        Pagamento {index + 1}
                      </span>
                      {paymentSplits.length > 1 ? (
                        <button
                          type="button"
                          onClick={() =>
                            setPaymentSplits((prev) => prev.filter((s) => s.key !== split.key))
                          }
                          className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-on-surface-variant hover:bg-error/10 hover:text-error cursor-pointer"
                          aria-label={`Remover pagamento ${index + 1}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      ) : null}
                    </div>

                    <select
                      value={split.method}
                      onChange={(e) => {
                        const method = e.target.value as BillingPaymentMethod | ''
                        setPaymentSplits((prev) =>
                          prev.map((s) =>
                            s.key === split.key
                              ? {
                                  ...s,
                                  method,
                                  installments: method === 'credit_card' ? s.installments : 1,
                                  amountDigits:
                                    s.amountDigits || amountDigits,
                                }
                              : s,
                          ),
                        )
                      }}
                      className="w-full rounded-xl border border-outline-variant/50 bg-surface px-3 py-2.5 text-sm text-on-surface cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary/40"
                    >
                      <option value="">Selecione…</option>
                      {BILLING_PAYMENT_METHOD_VALUES.map((m) => (
                        <option key={m} value={m}>
                          {BILLING_PAYMENT_METHOD_LABELS[m]}
                        </option>
                      ))}
                    </select>

                    <input
                      inputMode="numeric"
                      autoComplete="off"
                      value={formatBrlTypingFromDigits(split.amountDigits)}
                      onChange={(e) => {
                        const digits = digitsOnlyCurrencyInput(e.target.value)
                        setPaymentSplits((prev) =>
                          prev.map((s) => (s.key === split.key ? { ...s, amountDigits: digits } : s)),
                        )
                      }}
                      className="w-full rounded-xl border border-outline-variant/50 bg-surface px-3 py-2.5 text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/40"
                      placeholder="Valor desta forma (R$)"
                    />

                    {split.method === 'credit_card' ? (
                      <select
                        value={String(split.installments)}
                        onChange={(e) => {
                          const installments = Number(e.target.value)
                          setPaymentSplits((prev) =>
                            prev.map((s) => (s.key === split.key ? { ...s, installments } : s)),
                          )
                        }}
                        className="w-full rounded-xl border border-outline-variant/50 bg-surface px-3 py-2.5 text-sm text-on-surface cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary/40"
                      >
                        {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                          <option key={n} value={String(n)}>
                            {n}x no cartão
                          </option>
                        ))}
                      </select>
                    ) : null}
                  </div>
                ))}

                {splitMismatch ? (
                  <p className="text-xs text-amber-700 dark:text-amber-300" role="status">
                    Soma dos pagamentos ({formatBrlTypingFromDigits(centsToDigits(splitSumCents))}) difere do
                    total ({amountPreview}).
                  </p>
                ) : null}
              </div>
            </>
          )}

          {showReturnReminder && (returnOptionsLoading || returnEnabled) ? (
            <div className="rounded-xl border border-outline-variant/35 bg-surface/40 p-3 space-y-3">
              <div className="flex items-center gap-2">
                <CalendarClock className="h-4 w-4 text-primary shrink-0" aria-hidden />
                <p className="text-sm font-semibold text-on-surface">Retorno pós-consulta</p>
              </div>
              {returnOptionsLoading ? (
                <p className="text-xs text-on-surface-variant flex items-center gap-2">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                  Carregando opções…
                </p>
              ) : (
                <>
                  <div className="flex flex-wrap gap-2">
                    {returnIntervals.map((month) => (
                      <button
                        key={month}
                        type="button"
                        disabled={skipReturn}
                        onClick={() => {
                          setSkipReturn(false)
                          setReturnInterval(month)
                        }}
                        className={[
                          'cursor-pointer rounded-xl border px-3 py-1.5 text-sm font-medium transition-colors disabled:opacity-40',
                          !skipReturn && returnInterval === month
                            ? 'border-primary bg-primary/10 text-primary'
                            : 'border-outline-variant/40 text-on-surface-variant hover:border-outline-variant',
                        ].join(' ')}
                      >
                        {periodLabelMonths(month)}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setSkipReturn(true)}
                    className={[
                      'cursor-pointer text-xs font-semibold underline-offset-2 hover:underline',
                      skipReturn ? 'text-primary' : 'text-on-surface-variant',
                    ].join(' ')}
                  >
                    Sem retorno programado
                  </button>
                  {predictedDueDate ? (
                    <p className="text-xs text-on-surface-variant">
                      Retorno previsto para{' '}
                      <span className="font-semibold text-on-surface">
                        {formatDueDatePt(predictedDueDate)}
                      </span>
                    </p>
                  ) : null}
                </>
              )}
            </div>
          ) : null}

          <div>
            <label htmlFor="bill-notes" className="mb-1.5 block text-xs font-semibold text-on-surface-variant">
              Convênio negociado, desconto ou observações
            </label>
            <textarea
              id="bill-notes"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-xl border border-outline-variant/50 bg-surface px-3 py-2.5 text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/40 resize-none"
              placeholder="Opcional"
            />
          </div>

          {error && (
            <p className="text-sm font-medium text-error" role="alert">
              {error}
            </p>
          )}
        </div>

        <div className="sticky bottom-0 flex gap-2 border-t border-outline-variant/30 bg-surface-container-low p-4 dark:bg-surface-container-low">
          <button
            type="button"
            disabled={isPending}
            onClick={onClose}
            className="flex-1 cursor-pointer rounded-xl border border-error/40 bg-error-container/30 py-2.5 text-sm font-semibold text-error hover:bg-error-container/50 disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={isPending || returnOptionsLoading}
            onClick={handleSubmit}
            className="flex-1 flex items-center justify-center gap-2 cursor-pointer rounded-xl bg-primary py-2.5 text-sm font-semibold text-on-primary hover:opacity-95 disabled:opacity-50"
          >
            {isPending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
            {submitLabel}
          </button>
        </div>
      </div>
    </div>
  )
}
