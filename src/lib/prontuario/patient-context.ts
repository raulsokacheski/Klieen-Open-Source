export type EnsureProntuarioOptions = {
  businessPatientId?: string | null
  contactPhoneAvailable?: boolean
}

export function buildEnsureProntuarioOptions(
  businessPatientId?: string | null,
  contactPhoneAvailable?: boolean | null,
): EnsureProntuarioOptions | undefined {
  const opts: EnsureProntuarioOptions = {}
  if (businessPatientId) opts.businessPatientId = businessPatientId
  if (contactPhoneAvailable === false) opts.contactPhoneAvailable = false
  if (!opts.businessPatientId && opts.contactPhoneAvailable !== false) return undefined
  return opts
}
