/**
 * Lista para o admin inserir placeholders compatíveis com `buildBookingTemplateVars`
 * em `src/lib/notifications/booking-channel.ts`.
 */

export type InsertVarGroup = {
  /** Título do grupo na UI */
  group: string
  /** rótulo + nome da variável (sem {{ }}) */
  items: { label: string; var: string }[]
}

/** Ordem agrupada para chips + botões "Adicionar" */
export const BOOKING_TEMPLATE_INSERT_VAR_GROUPS: InsertVarGroup[] = [
  {
    group: 'Negócio',
    items: [
      { label: 'Nome do negócio', var: 'business_name' },
    ],
  },
  {
    group: 'Paciente',
    items: [
      { label: 'Nome', var: 'patient_name' },
      { label: 'Telefone/WhatsApp', var: 'patient_phone' },
      { label: 'E-mail', var: 'patient_email' },
      { label: 'Data de nascimento', var: 'patient_birth_date' },
      { label: 'Convênio informado', var: 'patient_convenio' },
    ],
  },
  {
    group: 'Profissional',
    items: [
      { label: 'Nome', var: 'professional_name' },
      { label: 'Telefone', var: 'professional_phone' },
      { label: 'E-mail', var: 'professional_email' },
    ],
  },
  {
    group: 'Serviço',
    items: [
      { label: 'Nome do serviço', var: 'service_name' },
      { label: 'Duração (min)', var: 'service_duration_min' },
      { label: 'Preço (BRL texto)', var: 'service_price_brl' },
      { label: 'Preço (centavos)', var: 'service_price_cents' },
    ],
  },
  {
    group: 'Data e horário',
    items: [
      { label: 'Data preferida', var: 'preferred_date' },
      { label: 'Horário preferido', var: 'preferred_time' },
      { label: 'Minutos antes (número)', var: 'minutes_before' },
      { label: 'Minutos antes (texto)', var: 'minutes_before_label' },
      { label: 'Data alvo (amanhã)', var: 'target_date' },
      { label: 'Data alvo (texto legível)', var: 'target_date_label' },
    ],
  },
  {
    group: 'Resumo da agenda (profissional)',
    items: [
      { label: 'Quantidade de atendimentos', var: 'appointment_count' },
      { label: 'Quantidade (texto)', var: 'appointment_count_label' },
      { label: 'Faixas de horário', var: 'time_ranges_label' },
    ],
  },
  {
    group: 'Retorno pós-consulta',
    items: [
      { label: 'Período desde a consulta (texto)', var: 'period_label' },
      { label: 'Data do retorno (texto)', var: 'due_date' },
      { label: 'Intervalo em meses (número)', var: 'interval_months' },
      { label: 'Link público de agendamento', var: 'public_booking_url' },
    ],
  },
  {
    group: 'Unidade e endereço',
    items: [
      { label: 'Nome da unidade', var: 'location_name' },
      {
        label: 'Endereço + Maps (recomendado)',
        var: 'location_maps_or_address',
      },
      { label: 'Link Google Maps', var: 'location_maps_url' },
      { label: 'Endereço (linha completa)', var: 'location_address_formatted' },
    ],
  },
  {
    group: 'Reagendamento',
    items: [
      { label: 'Data anterior', var: 'previous_preferred_date' },
      { label: 'Horário anterior', var: 'previous_preferred_time' },
      { label: 'Nova data', var: 'new_preferred_date' },
      { label: 'Novo horário', var: 'new_preferred_time' },
    ],
  },
  {
    group: 'Falha no WhatsApp (modelo ao prof.)',
    items: [
      { label: 'Motivo do erro da API', var: 'delivery_error' },
    ],
  },
  {
    group: 'Outros',
    items: [
      { label: 'ID do pedido', var: 'booking_request_id' },
      { label: 'Resumo do evento (PT)', var: 'summary_pt' },
      { label: 'Observações', var: 'notes' },
      { label: 'Status', var: 'status' },
    ],
  },
]

export function snippetForVar(variable: string): string {
  return `{{${variable}}}`
}

/** Dica curta exibida ao editar templates de eventos específicos. */
export const BOOKING_TEMPLATE_EVENT_EDITOR_HINTS: Partial<Record<string, string>> = {
  return_reminder_due:
    'Sugestão: use {{period_label}} (ex.: “6 meses”), {{due_date}} e {{public_booking_url}} para convidar o paciente a reagendar.',
}

/** Ordena grupos de variáveis priorizando as mais relevantes por evento. */
export function insertVarGroupsForEvent(event: string): InsertVarGroup[] {
  if (event === 'return_reminder_due') {
    const priority = new Set(['Negócio', 'Paciente', 'Profissional', 'Retorno pós-consulta'])
    return [
      ...BOOKING_TEMPLATE_INSERT_VAR_GROUPS.filter((g) => priority.has(g.group)),
      ...BOOKING_TEMPLATE_INSERT_VAR_GROUPS.filter((g) => !priority.has(g.group)),
    ]
  }
  return BOOKING_TEMPLATE_INSERT_VAR_GROUPS
}

/** Lista plana para busca no menu “botão direito”. */
export type FlatBookingInsertVar = { group: string; label: string; var: string }

export const FLAT_BOOKING_INSERT_VARS: FlatBookingInsertVar[] = BOOKING_TEMPLATE_INSERT_VAR_GROUPS.flatMap(
  (g) => g.items.map((i) => ({ ...i, group: g.group })),
)

/** Filtra por rótulo, nome da variável ou trecho {{var}} */
export function filterBookingInsertVars(
  flat: FlatBookingInsertVar[],
  query: string,
): FlatBookingInsertVar[] {
  const t = query.trim().toLowerCase()
  if (!t) return flat
  return flat.filter((row) => {
    const snip = snippetForVar(row.var).toLowerCase()
    return (
      row.label.toLowerCase().includes(t)
      || row.var.toLowerCase().includes(t)
      || row.group.toLowerCase().includes(t)
      || snip.includes(t)
    )
  })
}
