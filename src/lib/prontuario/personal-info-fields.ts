export const PERSONAL_INFO_FIELDS = [
  { key: 'name', label: 'Nome completo', type: 'text' as const, placeholder: 'Maria da Silva' },
  { key: 'birthdate', label: 'Data de nascimento', type: 'date' as const, placeholder: '' },
  {
    key: 'cpf',
    label: 'CPF',
    type: 'text' as const,
    placeholder: '000.000.000-00',
    inputMode: 'numeric' as const,
  },
  {
    key: 'phone',
    label: 'Telefone',
    type: 'tel' as const,
    placeholder: '(11) 91234-5678',
    inputMode: 'numeric' as const,
  },
  { key: 'city', label: 'Cidade', type: 'text' as const, placeholder: 'São Paulo' },
  { key: 'email', label: 'E-mail', type: 'email' as const, placeholder: 'email@exemplo.com' },
  { key: 'address', label: 'Endereço', type: 'text' as const, placeholder: 'Rua, número, bairro' },
] as const

export type PersonalInfoKey = (typeof PERSONAL_INFO_FIELDS)[number]['key']
