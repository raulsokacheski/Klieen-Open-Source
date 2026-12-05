'use client'

import { useEffect, useId } from 'react'
import { toast } from '@/lib/toast'
import type { ProfileAutoSaveStatus as Status } from './profileFormAutoSave'

interface Props {
  status: Status
  errorMessage?: string | null
  className?: string
  /** Escopo estável para ids de toast (ex.: `gallery`, `texts`). */
  toastScope?: string
}

/**
 * Sincroniza status de autosave com toast centralizado.
 * Não renderiza UI inline — feedback via Sonner (`AppToaster` no layout raiz).
 */
export function ProfileAutoSaveStatus({
  status,
  errorMessage,
  toastScope,
}: Props) {
  const reactId = useId().replace(/:/g, '')
  const scope = toastScope ?? reactId

  useEffect(() => {
    if (status === 'saving') {
      toast.autosaveLoading(scope)
      return
    }

    toast.dismiss(`${scope}-loading`)

    if (status === 'saved') {
      toast.autosaved(undefined, scope)
    }
  }, [status, scope])

  useEffect(() => {
    if (errorMessage) {
      toast.autosaveError(errorMessage, scope)
    }
  }, [errorMessage, scope])

  useEffect(() => {
    return () => {
      toast.dismissAutosave(scope)
    }
  }, [scope])

  return null
}
