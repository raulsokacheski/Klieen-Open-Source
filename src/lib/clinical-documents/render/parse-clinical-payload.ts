/** Parse seguro de payload JSON descriptografado para tipos clínicos. */
export function parseClinicalPayload<T>(
  raw: Record<string, unknown>,
  fallback: () => T,
): T {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return fallback()
  return { ...fallback(), ...raw } as T
}
