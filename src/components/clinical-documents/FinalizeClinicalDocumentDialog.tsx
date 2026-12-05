'use client'

import { ActionConfirmDialog } from '@/components/dashboard/ActionConfirmDialog'

type FinalizeClinicalDocumentDialogProps = {
  open: boolean
  documentLabel: string
  isPending?: boolean
  onConfirm: () => void
  onCancel: () => void
  /** Quando vem de Baixar/Imprimir, ajusta o copy do diálogo. */
  intent?: 'finalize' | 'export'
  exportKind?: 'pdf' | 'print'
}

export function FinalizeClinicalDocumentDialog({
  open,
  documentLabel,
  isPending = false,
  onConfirm,
  onCancel,
  intent = 'finalize',
  exportKind = 'pdf',
}: FinalizeClinicalDocumentDialogProps) {
  const exportAction = exportKind === 'print' ? 'imprimir' : 'baixar'
  const title =
    intent === 'export'
      ? `Salvar, finalizar e ${exportAction}?`
      : `Salvar e finalizar ${documentLabel.toLowerCase()}?`
  const description =
    intent === 'export'
      ? `Para ${exportAction} com segurança, a ${documentLabel.toLowerCase()} será salva e finalizada primeiro. Depois disso não será possível editar — correções futuras exigirão adendo.`
      : 'O documento será salvo e finalizado. Depois disso não será possível editar — correções futuras exigirão adendo.'
  const confirmLabel =
    intent === 'export'
      ? `Sim, finalizar e ${exportAction}`
      : 'Sim, salvar e finalizar'

  return (
    <ActionConfirmDialog
      open={open}
      title={title}
      description={description}
      confirmLabel={confirmLabel}
      cancelLabel="Cancelar"
      isPending={isPending}
      titleId="finalize-clinical-document-title"
      onConfirm={onConfirm}
      onCancel={onCancel}
    />
  )
}
