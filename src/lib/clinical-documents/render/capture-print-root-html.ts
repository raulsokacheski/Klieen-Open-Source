/** Extrai outerHTML do print-root no DOM (persistência client-side para PDF). */
export function capturePrintRootHtml(rootId: string): string | null {
  if (typeof document === 'undefined') return null
  const el = document.getElementById(rootId)
  return el?.outerHTML?.trim() ?? null
}

/** Aguarda o print-root aparecer no DOM (paginação/layout da pré-visualização). */
export function waitForPrintRootHtml(
  rootId: string,
  timeoutMs = 1500,
): Promise<string | null> {
  if (typeof document === 'undefined') return Promise.resolve(null)

  return new Promise((resolve) => {
    const start = performance.now()

    const tick = () => {
      const html = capturePrintRootHtml(rootId)
      if (html) {
        resolve(html)
        return
      }
      if (performance.now() - start >= timeoutMs) {
        resolve(null)
        return
      }
      requestAnimationFrame(tick)
    }

    tick()
  })
}

export function resolvePrintRootIdForType(
  kind: 'ficha' | 'prescription' | 'declaration' | 'receipt',
  options?: { psicanalise?: boolean },
): string {
  switch (kind) {
    case 'prescription':
      return 'prescription-print-root'
    case 'declaration':
      return 'declaration-print-root'
    case 'receipt':
      return 'receipt-print-root'
    case 'ficha':
    default:
      return options?.psicanalise
        ? 'psicanalise-record-print-root'
        : 'clinical-record-print-root'
  }
}
