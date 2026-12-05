type AutosaveFlusher = () => Promise<void>

const flushers = new Set<AutosaveFlusher>()

export function registerClinicalAutosaveFlusher(flush: AutosaveFlusher): () => void {
  flushers.add(flush)
  return () => {
    flushers.delete(flush)
  }
}

/** Grava rascunhos pendentes (ficha, receita, termo, etc.) antes de encerrar. */
export async function flushClinicalAutosaves(): Promise<void> {
  await Promise.allSettled([...flushers].map((flush) => flush()))
}
