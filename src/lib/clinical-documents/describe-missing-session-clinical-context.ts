type MissingSessionClinicalContextInput = {
  professionalId: string | null
  editorContext: unknown | null
}

/** Mensagem quando faltam dados para ficha/documentos na sessão (só profissional + ficha ativa/liberada). */
export function describeMissingSessionClinicalContext(
  input: MissingSessionClinicalContextInput,
): string {
  if (!input.professionalId) {
    return 'Para usar a ficha clínica, especifique o profissional neste atendimento.'
  }
  if (!input.editorContext) {
    return 'Ative a ficha clínica em Fichas e libere-a para este profissional na gestão.'
  }
  return 'Não foi possível abrir a ficha clínica neste atendimento.'
}
