const SIMPLE_DOCUMENT_PRINT_ROOTS = new Set([
  'prescription-print-root',
  'declaration-print-root',
  'receipt-print-root',
])

export function preparePrintClone(root: HTMLElement, printRootId: string): void {
  if (printRootId === 'clinical-record-print-root') {
    root.querySelectorAll('[data-pdf-exclude="true"], .clinical-record-preview-toolbar').forEach((el) => {
      el.remove()
    })

    root.querySelectorAll('.clinical-record-page').forEach((page) => {
      page.classList.add('clinical-record-page--active')
      ;(page as HTMLElement).style.removeProperty('display')
    })
  }

  if (SIMPLE_DOCUMENT_PRINT_ROOTS.has(printRootId)) {
    root.style.removeProperty('aspect-ratio')
    root.style.removeProperty('max-width')
    root.style.removeProperty('box-shadow')
    for (const cls of [...root.classList]) {
      if (cls.startsWith('aspect-') || cls.startsWith('max-w-')) {
        root.classList.remove(cls)
      }
    }
  }
  root.querySelectorAll('img').forEach((img, index) => {
    const liveImg = document.querySelectorAll(`#${printRootId} img`)[index] as
      | HTMLImageElement
      | undefined

    if (liveImg?.src) {
      img.setAttribute('src', liveImg.src)
    }
  })
}
