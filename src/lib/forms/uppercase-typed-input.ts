/**
 * Caixa alta para persistência (blur/submit).
 * Não aplicar no DOM durante o evento `input`: isso briga com campos
 * controlados do React e apaga letras no meio da digitação (ex.: SILVA → SI).
 */
export function uppercaseTypedValue(value: string): string {
  return value.toLocaleUpperCase('pt-BR')
}
