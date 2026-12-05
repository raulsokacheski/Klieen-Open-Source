import { PLAN_MESSAGES } from './messages'
import type { PlanResourceAddGate } from './types'

export function isPlanResourceAtLimit(currentCount: number, limit: number | null): boolean {
  return limit !== null && currentCount >= limit
}

/** Usa o gate calculado no servidor (contagem real + regras do plano). */
export function canAddPlanResource(gate: PlanResourceAddGate): boolean {
  return gate.canAdd
}

export function getPlanAddBlockedMessage(
  gate: PlanResourceAddGate,
  resourcePlural: string,
): string {
  if (gate.blockedMessage) return gate.blockedMessage
  if (gate.isAtLimit && gate.limit !== null) {
    return `Seu plano permite até ${gate.limit} ${resourcePlural}. Para cadastrar mais, faça upgrade do plano.`
  }
  return `Para cadastrar mais ${resourcePlural}, faça upgrade do plano.`
}

export function getPlanAddBlockedDialogTitle(gate: PlanResourceAddGate): string {
  if (gate.isAtLimit) return 'Limite do plano atingido'
  if (
    gate.blockedMessage === PLAN_MESSAGES.scaleLimit ||
    gate.blockedMessage === PLAN_MESSAGES.secretaryNotIncluded
  ) {
    return 'Limite do plano atingido'
  }
  return 'Upgrade de plano necessário'
}
