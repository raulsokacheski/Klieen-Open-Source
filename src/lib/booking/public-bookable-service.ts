/**
 * Serviço que entra no link de agendamento: ativo e marcado para a página pública.
 * Campanha (`is_campaign_only`) continua sendo decidida em cada tela.
 */

const PUBLIC_BOOKABLE_SERVICE_EQ = [
  ['is_active', true],
  ['show_on_public_page', true],
] as const

type EqQuery = {
  eq(column: string, value: unknown): EqQuery
}

export type PublicBookableServiceRow = {
  is_active?: boolean | null
  show_on_public_page?: boolean | null
}

/** Trecho SQL sem alias, para consultas cruas em `business_services`. */
export const PUBLIC_BOOKABLE_SERVICE_SQL = PUBLIC_BOOKABLE_SERVICE_EQ
  .map(([column, value]) => `${column} = ${value ? 'true' : 'false'}`)
  .join(' AND ')

/** Sem `T extends EqQuery`: o builder do Postgres estoura a checagem estrutural do TypeScript. */
export function onlyPublicBookableServices<T>(query: T): T {
  let current = query as EqQuery
  for (const [column, value] of PUBLIC_BOOKABLE_SERVICE_EQ) {
    current = current.eq(column, value)
  }
  return current as T
}

export function isPublicBookableService(
  row: PublicBookableServiceRow | null | undefined,
): boolean {
  if (!row) return false
  return PUBLIC_BOOKABLE_SERVICE_EQ.every(([column, value]) => row[column] === value)
}
