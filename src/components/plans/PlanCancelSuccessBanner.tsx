type Props = {
  planName: string
  accessUntil: string
}

export function PlanCancelSuccessBanner({ planName, accessUntil }: Props) {
  const untilLabel = new Date(accessUntil).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  })

  return (
    <div
      role="status"
      className="rounded-xl border border-primary/25 bg-primary/5 px-4 py-3 text-sm text-on-surface"
    >
      <p className="font-semibold">Assinatura cancelada</p>
      <p className="mt-1 text-on-surface-variant">
        O plano <span className="font-medium text-on-surface">{planName}</span> permanece ativo até{' '}
        <span className="font-medium text-on-surface">{untilLabel}</span>. Depois disso, o negócio volta
        ao Grátis e não haverá novas cobranças.
      </p>
    </div>
  )
}
