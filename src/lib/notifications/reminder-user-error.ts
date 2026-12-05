/**
 * Mensagens curtas para o painel (agenda / modal) — sem detalhes técnicos da Evolution API.
 */
export function toSimpleBookingReminderUserError(raw: string | undefined | null): string {
  const text = String(raw ?? '').trim()
  if (!text) {
    return 'Não foi possível enviar a mensagem para este número.'
  }

  const lower = text.toLowerCase()

  if (
    lower.includes('consulta não encontrada') ||
    lower.includes('consulta nao encontrada') ||
    lower.includes('consulta inválida') ||
    lower.includes('consulta invalida')
  ) {
    return 'Consulta não encontrada.'
  }

  if (
    lower.includes('negócio não encontrado') ||
    lower.includes('negocio nao encontrado') ||
    lower.includes('estabelecimento não encontrado')
  ) {
    return 'Estabelecimento não encontrado.'
  }

  if (
    lower.includes('não configurado') ||
    lower.includes('nao configurado') ||
    lower.includes('desativado') ||
    lower.includes('provedor de mensagens')
  ) {
    return 'WhatsApp não está disponível para enviar mensagens no momento.'
  }

  if (
    lower.includes('servidor') ||
    lower.includes('timeout') ||
    lower.includes('tempo limite') ||
    lower.includes('conexão com o servidor') ||
    lower.includes('conexao com o servidor') ||
    lower.includes('erro do servidor whatsapp') ||
    lower.includes('http') ||
    /\b5\d{2}\b/.test(lower) ||
    lower.includes('tente novamente')
  ) {
    return 'Erro no servidor ao enviar a mensagem. Tente novamente em instantes.'
  }

  if (
    lower.includes('telefone') ||
    lower.includes('número') ||
    lower.includes('numero') ||
    lower.includes('inválido') ||
    lower.includes('invalido') ||
    lower.includes('incompleto') ||
    lower.includes('exists') ||
    lower.includes('não encontrado no whatsapp') ||
    lower.includes('nao encontrado no whatsapp') ||
    lower.includes('não existe no whatsapp') ||
    lower.includes('nao existe no whatsapp') ||
    lower.includes('tentativas') ||
    lower.includes('não foi possível enviar') ||
    lower.includes('nao foi possivel enviar')
  ) {
    return 'Não foi possível enviar a mensagem para este número.'
  }

  return 'Não foi possível enviar a mensagem para este número.'
}
