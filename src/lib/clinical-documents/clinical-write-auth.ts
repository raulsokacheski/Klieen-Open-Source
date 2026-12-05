import {
  assertOperationalProfessionalAllowed,
  type OperationalCallerCtx,
} from '@/lib/dashboard/operational-booking-scope'

export const CLINICAL_PROFESSIONAL_DENIED = 'Sem permissão para este profissional.'

/** Bloqueia secretariado em ações exclusivas do profissional (receita, encerrar, etc.). */
export function assertProfessionalClinicalAction(
  ctx: OperationalCallerCtx | null | undefined,
  actionLabel = 'esta ação',
): { error: string } | null {
  if (!ctx) return { error: 'Negócio não encontrado.' }
  if (ctx.isSecretariado) {
    return { error: `Secretariado não pode executar ${actionLabel}.` }
  }
  return null
}

/**
 * Ficha/documento sempre pertence a um profissional: vinculado só o dele, dono o selecionado
 * no painel, secretariado os assistidos.
 */
export function assertClinicalWriteScope(
  ctx: OperationalCallerCtx | null | undefined,
  professionalId: string | null | undefined,
): { error: string } | null {
  if (!ctx) return { error: 'Negócio não encontrado.' }
  if (!professionalId?.trim()) {
    return { error: 'Profissional do atendimento não identificado.' }
  }
  if (!assertOperationalProfessionalAllowed(ctx, professionalId).ok) {
    return { error: CLINICAL_PROFESSIONAL_DENIED }
  }
  return null
}
