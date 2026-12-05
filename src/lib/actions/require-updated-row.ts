/**
 * UPDATE/DELETE filtrado por id + escopo (business_id, status…) precisa devolver a linha.
 * Sem id, nada foi alterado: devolve a mensagem segura e o chamador não segue.
 */

type MutationError = { message?: string; code?: string; details?: string | null }

type MutationIdResult = {
  data: { id?: string | null } | null
  error: MutationError | null
}

type MutationReturningId = {
  select(columns: string): {
    maybeSingle(): PromiseLike<MutationIdResult>
  }
}

export async function requireUpdatedRowId(
  mutation: MutationReturningId,
  notFoundMessage: string,
  mapError: (error: MutationError) => string = () => notFoundMessage,
): Promise<{ error?: string }> {
  const { data, error } = await mutation.select('id').maybeSingle()
  if (error) return { error: mapError(error) }
  if (!data?.id) return { error: notFoundMessage }
  return {}
}
