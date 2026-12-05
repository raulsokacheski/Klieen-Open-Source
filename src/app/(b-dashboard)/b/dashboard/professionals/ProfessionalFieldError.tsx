'use client'

import { AlertTriangle } from 'lucide-react'

export function ProfessionalFieldError({ message }: { message?: string | null }) {
  if (!message) return null
  return (
    <p role="alert" className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-error">
      <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden />
      {message}
    </p>
  )
}
