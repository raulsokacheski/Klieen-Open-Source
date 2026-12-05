'use client'

import { useEffect } from 'react'

import { reportBoundaryError } from '@/lib/monitoring/client'

export default function GlobalError({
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
    <html lang="pt-BR">
      <body className="flex min-h-screen items-center justify-center bg-[#f5fafb] p-6 font-sans text-[#1a1c1e]">
        <div className="w-full max-w-md rounded-2xl border border-[#d5e3e8] bg-white p-8 text-center shadow-sm">
          <h1 className="text-lg font-bold text-[#005061]">Algo deu errado</h1>
          <p className="mt-2 text-sm leading-relaxed text-[#44474a]">
            Ocorreu um erro inesperado. Nossa equipe foi notificada automaticamente.
          </p>
          <button
            type="button"
            onClick={() => reset()}
            className="mt-6 cursor-pointer rounded-xl bg-[#005061] px-5 py-2.5 text-sm font-semibold text-white transition hover:opacity-90"
          >
            Tentar novamente
          </button>
        </div>
      </body>
    </html>
  )
}
