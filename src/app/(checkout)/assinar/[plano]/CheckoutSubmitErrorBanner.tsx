'use client'

import type { Step } from './checkout-shared'

export type CheckoutSubmitError = {
  message: string
  step?: Step
}

const STEP_ACTION_LABEL: Record<Step, string> = {
  1: 'Corrigir celular',
  2: 'Corrigir endereço',
  3: 'Corrigir pagamento',
}

export function CheckoutSubmitErrorBanner({
  error,
  onGoToStep,
}: {
  error: CheckoutSubmitError
  onGoToStep: (step: Step) => void
}) {
  const actionLabel = error.step ? STEP_ACTION_LABEL[error.step] : null

  return (
    <div
      style={{
        marginBottom: 16,
        padding: '14px 16px',
        borderRadius: 14,
        background: '#fef2f2',
        border: '1px solid #fecaca',
        fontSize: 13,
        color: '#991b1b',
        lineHeight: 1.5,
      }}
    >
      <p style={{ margin: 0 }}>{error.message}</p>
      {error.step && actionLabel ? (
        <button
          type="button"
          onClick={() => onGoToStep(error.step!)}
          style={{
            marginTop: 12,
            padding: '10px 14px',
            borderRadius: 10,
            border: '1px solid #fca5a5',
            background: '#fff',
            color: '#991b1b',
            fontSize: 13,
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          {actionLabel}
        </button>
      ) : null}
    </div>
  )
}
