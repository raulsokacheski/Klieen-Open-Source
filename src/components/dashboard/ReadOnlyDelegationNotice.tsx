import { Lock } from 'lucide-react'

type Props = {
  /** Texto curto do que está bloqueado, ex.: "horários e serviços" */
  topic: string
}

export function ReadOnlyDelegationNotice({ topic }: Props) {
  return (
    <div className="rounded-3xl border border-outline-variant/50 bg-surface-container-lowest p-6 sm:p-8 shadow-[0_8px_20px_rgba(0,80,97,0.07)]">
      <div className="flex gap-4">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-tertiary/15 text-tertiary">
          <Lock className="h-5 w-5" />
        </span>
        <div className="min-w-0 space-y-2">
          <h2 className="text-base font-bold text-on-surface">Gerenciado pelo responsável do negócio</h2>
          <p className="text-sm text-on-surface-variant leading-relaxed">
            A edição de {topic} está centralizada no painel de configurações do estabelecimento. Entre em contato com
            quem administra a conta do negócio se precisar de alterações.
          </p>
        </div>
      </div>
    </div>
  )
}
