'use client'

import {
  createContext,
  useContext,
  useLayoutEffect,
  useRef,
  type ReactNode,
} from 'react'
import {
  ClinicalExportToolbar,
  type ClinicalExportToolbarProps,
} from '@/components/clinical-documents/ClinicalExportToolbar'

type HeaderSlotContextValue = {
  setActions: (node: ReactNode | null) => void
}

const ClinicalFichaExportHeaderContext =
  createContext<HeaderSlotContextValue | null>(null)

export function ClinicalFichaExportHeaderProvider({
  setActions,
  children,
}: {
  setActions: (node: ReactNode | null) => void
  children: ReactNode
}) {
  return (
    <ClinicalFichaExportHeaderContext.Provider value={{ setActions }}>
      {children}
    </ClinicalFichaExportHeaderContext.Provider>
  )
}

/**
 * Quando há provider (header do atendimento), injeta a toolbar lá.
 * Caso contrário, renderiza sticky no topo do conteúdo da ficha.
 */
export function ClinicalFichaExportChrome(props: ClinicalExportToolbarProps) {
  const slot = useContext(ClinicalFichaExportHeaderContext)
  const propsRef = useRef(props)
  propsRef.current = props

  const hasPreview = Boolean(props.onPreview)

  useLayoutEffect(() => {
    if (!slot) return

    slot.setActions(
      <ClinicalExportToolbar
        paperSize={props.paperSize}
        onPaperSizeChange={(size) => propsRef.current.onPaperSizeChange(size)}
        onDownloadPdf={(size) => void propsRef.current.onDownloadPdf(size)}
        onPrint={(size) => void propsRef.current.onPrint(size)}
        onPreview={
          hasPreview ? () => propsRef.current.onPreview?.() : undefined
        }
        isExporting={props.isExporting}
        isPrinting={props.isPrinting}
        exportError={props.exportError}
        disabled={props.disabled}
        className={props.className}
      />,
    )

    return () => slot.setActions(null)
  }, [
    slot,
    props.paperSize,
    props.isExporting,
    props.isPrinting,
    props.exportError,
    props.disabled,
    props.className,
    hasPreview,
  ])

  if (slot) return null

  return (
    <div className="sticky top-0 z-20 -mx-1 flex justify-end border-b border-outline-variant/30 bg-surface/95 px-1 py-2.5 backdrop-blur-md supports-[backdrop-filter]:bg-surface/80">
      <ClinicalExportToolbar {...props} />
    </div>
  )
}
