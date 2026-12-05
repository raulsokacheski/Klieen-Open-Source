import Link from 'next/link'
import { ShieldAlert } from 'lucide-react'

export function BusinessPublicUnavailablePage({ businessName }: { businessName?: string }) {
  return (
    <div className="flex min-h-[70vh] items-center justify-center px-4 py-12">
      <div className="max-w-md rounded-2xl border border-outline-variant/30 bg-surface-container-lowest p-8 text-center shadow-ambient">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-amber-500/15 text-amber-700">
          <ShieldAlert className="h-6 w-6" aria-hidden />
        </div>
        <h1 className="text-lg font-bold text-on-surface">Página temporariamente indisponível</h1>
        {businessName ? (
          <p className="mt-2 text-sm font-medium text-on-surface">{businessName}</p>
        ) : null}
        <p className="mt-3 text-sm leading-relaxed text-on-surface-variant">
          Este estabelecimento está com o agendamento online pausado no momento. Tente novamente mais
          tarde ou entre em contato diretamente com a clínica.
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex cursor-pointer rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-on-primary hover:opacity-90"
        >
          Voltar ao início
        </Link>
      </div>
    </div>
  )
}
