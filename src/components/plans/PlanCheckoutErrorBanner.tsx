type Props = {
  error: string | null | undefined
}

export function PlanCheckoutErrorBanner({ error }: Props) {
  const message = error?.trim()
  if (!message) return null

  return (
    <div
      role="alert"
      className="rounded-xl border border-error/30 bg-error-container/15 px-4 py-3 text-sm text-error"
    >
      <p className="font-semibold">Não foi possível iniciar o pagamento</p>
      <p className="mt-1 text-error/90">{message}</p>
    </div>
  )
}
