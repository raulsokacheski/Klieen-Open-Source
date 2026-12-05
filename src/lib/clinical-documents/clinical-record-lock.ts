/** Mensagens e helpers compartilhados para bloqueio de fichas/documentos clínicos. */

export const CLINICAL_FICHA_LOCKED_MESSAGE =
  'Esta ficha foi finalizada e não pode ser editada.'

export const CLINICAL_FICHA_SESSION_ENDED_MESSAGE =
  'Este atendimento já foi encerrado. A ficha não pode ser alterada.'

export const CLINICAL_PRESCRIPTION_LOCKED_MESSAGE =
  'Esta receita foi confirmada e não pode ser editada.'

export const CLINICAL_ADDENDUM_REASON_REQUIRED =
  'Informe o motivo da correção (adendo).'

export const CLINICAL_ADDENDUM_PARENT_LOCKED_REQUIRED =
  'Só é possível adicionar correção em documentos finalizados.'

export function isClinicalRecordLocked(finalizedAt: string | null | undefined): boolean {
  return Boolean(finalizedAt)
}
