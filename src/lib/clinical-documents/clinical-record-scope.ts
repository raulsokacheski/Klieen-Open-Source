import type { OperationalCallerCtx } from '@/lib/dashboard/operational-booking-scope'

type ScopeableQuery = {
  eq: (column: string, value: string) => ScopeableQuery
  in: (column: string, values: string[]) => ScopeableQuery
}

/** Filtra registros clínicos por escopo do caller (dono vê tudo; profissional só o dele). */
export function scopeClinicalProfessionalQuery<T>(query: T, ctx: OperationalCallerCtx): T {
  let scoped = query as unknown as ScopeableQuery
  if (ctx.linkedProfId) {
    scoped = scoped.eq('professional_id', ctx.linkedProfId)
  } else if (ctx.isSecretariado) {
    if (!ctx.assistedProfessionalIds?.length) {
      scoped = scoped.in('professional_id', ['00000000-0000-4000-8000-000000000000'])
    } else {
      scoped = scoped.in('professional_id', ctx.assistedProfessionalIds)
    }
  }
  return scoped as T
}
