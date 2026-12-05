type Props = {
  planName: string
}

export function PlanReactivateSuccessBanner({ planName }: Props) {
  return (
    <div
      role="status"
      className="rounded-xl border border-primary/25 bg-primary/5 px-4 py-3 text-sm text-on-surface"
    >
      <p className="font-semibold">Assinatura reativada</p>
      <p className="mt-1 text-on-surface-variant">
        O plano <span className="font-medium text-on-surface">{planName}</span> continuará com cobrança
        recorrente normalmente. O cancelamento agendado foi desfeito.
      </p>
    </div>
  )
}
