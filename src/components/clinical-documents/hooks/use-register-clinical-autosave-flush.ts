import { useEffect, useRef } from 'react'
import { registerClinicalAutosaveFlusher } from '@/lib/clinical-documents/clinical-autosave-flush'

/** Registra o flush do editor aberto; Encerrar espera esses rascunhos. */
export function useRegisterClinicalAutosaveFlush(flush: () => Promise<void>) {
  const flushRef = useRef(flush)
  flushRef.current = flush

  useEffect(() => {
    return registerClinicalAutosaveFlusher(() => flushRef.current())
  }, [])
}
