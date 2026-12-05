/**
 * Normalização de nomes de pacientes.
 * Display/storage: MAIÚSCULO sem acentos.
 * Chave de match: minúsculo sem acentos (espaços colapsados).
 */

function stripAccents(name: string): string {
  return name.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
}

function stripAccentsAndCollapseSpaces(name: string): string {
  return stripAccents(name).trim().replace(/\s+/g, ' ')
}

/**
 * Feedback ao digitar: remove acentos e força maiúsculas,
 * sem trim (permite espaço entre palavras).
 */
export function normalizePatientNameInput(raw: string): string {
  return stripAccents(raw).toUpperCase()
}

/** Nome para persistência e exibição: JOSE DA SILVA */
export function normalizePatientDisplayName(name: string): string {
  return stripAccentsAndCollapseSpaces(name).toUpperCase()
}

/** Cidade do paciente: trim + espaços colapsados; vazio vira ''. */
export function normalizePatientCity(raw: string | null | undefined): string {
  return stripAccentsAndCollapseSpaces(raw ?? '').slice(0, 100)
}

/** Chave de identidade/duplicata: jose da silva */
export function normalizePatientNameForKey(name: string): string {
  return stripAccentsAndCollapseSpaces(name).toLowerCase()
}
