'use client'

import { useEffect } from 'react'

import { reportBoundaryError } from '@/lib/monitoring/client'

export default function RootError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    reportBoundaryError(error)
  }, [error])

  return (
    <div className="flex min-h-[50vh] items-center justify-center p-6">
      <div className="w-full max-w-md rounded-2xl border border-outline-variant/30 bg-surface-container-low p-8 text-center shadow-sm">
        <h1 className="text-lg font-bold text-on-surface">Algo deu errado</h1>
        <p className="mt-2 text-sm leading-relaxed text-on-surface-variant">
          Ocorreu um erro inesperado nesta página. Nossa equipe foi notificada automaticamente.
        </p>
        <button
          type="button"
          onClick={() => reset()}
          className="mt-6 cursor-pointer rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-on-primary transition hover:opacity-90"
        >
          Tentar novamente
        </button>
      </div>
    </div>
  )
}
