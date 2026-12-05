/**
 * Lista curada de ocupações frequentes em anamnese (não é a CBO completa).
 * Busca normaliza acentos; valor salvo = rótulo exibido.
 */

export const COMMON_OCCUPATIONS: readonly string[] = [
  "Administrador(a)",
  "Advogado(a)",
  "Agricultor(a) / Produtor(a) rural",
  "Analista administrativo",
  "Analista de sistemas / TI",
  "Aposentado(a)",
  "Arquiteto(a)",
  "Artesão(ã)",
  "Assistente administrativo",
  "Assistente social",
  "Atendente / Recepcionista",
  "Autônomo(a)",
  "Auxiliar administrativo",
  "Auxiliar de limpeza / Serviços gerais",
  "Auxiliar de enfermagem",
  "Babá / Cuidador(a)",
  "Bancário(a)",
  "Barbeiro(a) / Cabeleireiro(a)",
  "Biomédico(a)",
  "Bombeiro(a)",
  "Caminhoneiro(a) / Motorista de caminhão",
  "Comerciante",
  "Comerciário(a) / Vendedor(a)",
  "Contador(a)",
  "Cozinheiro(a) / Chefe de cozinha",
  "Dentista",
  "Desempregado(a)",
  "Designer",
  "Do lar",
  "Economista",
  "Eletricista",
  "Empresário(a)",
  "Enfermeiro(a)",
  "Engenheiro(a)",
  "Estagiário(a)",
  "Estudante",
  "Farmacêutico(a)",
  "Fisioterapeuta",
  "Fonoaudiólogo(a)",
  "Fotógrafo(a)",
  "Garçom / Garçonete",
  "Gestor(a) / Gerente",
  "Jardineiro(a)",
  "Jornalista",
  "Marceneiro(a)",
  "Mecânico(a)",
  "Médico(a)",
  "Militar",
  "Motorista (aplicativo / táxi)",
  "Motorista de ônibus",
  "Músico(a)",
  "Nutricionista",
  "Odontólogo(a)",
  "Óptico(a)",
  "Optometrista",
  "Pedagogo(a) / Professor(a)",
  "Pedreiro(a)",
  "Pintor(a)",
  "Policial / Segurança",
  "Porteiro(a)",
  "Prestador(a) de serviços",
  "Profissional liberal",
  "Programador(a) / Desenvolvedor(a)",
  "Psicólogo(a)",
  "Publicitário(a)",
  "Químico(a)",
  "Representante comercial",
  "Secretário(a)",
  "Servidor(a) público(a)",
  "Técnico(a) de enfermagem",
  "Técnico(a) em informática",
  "Técnico(a) industrial",
  "Trabalhador(a) rural",
  "Veterinário(a)",
  "Outra",
].sort((a, b) => a.localeCompare(b, "pt-BR"));

export function normalizeOccupationSearch(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .trim();
}

export function filterOccupations(query: string, limit = 40): string[] {
  const q = normalizeOccupationSearch(query);
  if (!q) return [...COMMON_OCCUPATIONS];
  const starts: string[] = [];
  const contains: string[] = [];
  for (const item of COMMON_OCCUPATIONS) {
    const n = normalizeOccupationSearch(item);
    if (n.startsWith(q)) starts.push(item);
    else if (n.includes(q)) contains.push(item);
  }
  return [...starts, ...contains].slice(0, limit);
}
