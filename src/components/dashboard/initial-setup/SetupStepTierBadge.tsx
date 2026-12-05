type Props = {
  essential: boolean
  className?: string
}

/** Indica se a etapa é obrigatória para o Painel P ou apenas recomendada. */
export function SetupStepTierBadge({ essential, className = '' }: Props) {
  if (essential) {
    return (
      <span
        className={`inline-flex items-center rounded-md bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-900 dark:text-amber-200 ${className}`}
        title="Necessária para liberar o Painel do Profissional"
      >
        Obrigatório
      </span>
    )
  }

  return (
    <span
      className={`inline-flex items-center rounded-md bg-surface-container-high px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-on-surface-variant ${className}`}
      title="Melhora a experiência, mas não bloqueia o Painel do Profissional"
    >
      Recomendado
    </span>
  )
}
