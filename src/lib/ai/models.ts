export const OPENAI_MODEL_IDS = [
  'gpt-5.5',
  'gpt-5.5-pro',
  'gpt-5.4',
  'gpt-5.4-mini',
  'gpt-5.4-nano',
  'gpt-4.1',
  'gpt-4.1-mini',
  'gpt-4.1-nano',
  'gpt-4o',
  'gpt-4o-mini',
  'o4-mini',
  'o3-mini',
  'o3',
] as const

export type OpenAiModel = (typeof OPENAI_MODEL_IDS)[number]

/** @deprecated use OPENAI_MODEL_IDS */
export const OPENAI_MODELS = OPENAI_MODEL_IDS

export const OPENAI_DEFAULT_MODEL: OpenAiModel = 'gpt-4o-mini'

export const OPENAI_MODEL_GROUPS: ReadonlyArray<{
  label: string
  options: ReadonlyArray<{ id: OpenAiModel; label: string }>
}> = [
  {
    label: 'GPT-5.5',
    options: [
      { id: 'gpt-5.5', label: 'GPT-5.5 — frontier (mais capaz)' },
      { id: 'gpt-5.5-pro', label: 'GPT-5.5 Pro — raciocínio profundo' },
    ],
  },
  {
    label: 'GPT-5.4',
    options: [
      { id: 'gpt-5.4', label: 'GPT-5.4' },
      { id: 'gpt-5.4-mini', label: 'GPT-5.4 mini — equilíbrio custo/qualidade' },
      { id: 'gpt-5.4-nano', label: 'GPT-5.4 nano — mais econômico' },
    ],
  },
  {
    label: 'GPT-4.1',
    options: [
      { id: 'gpt-4.1', label: 'GPT-4.1' },
      { id: 'gpt-4.1-mini', label: 'GPT-4.1 mini' },
      { id: 'gpt-4.1-nano', label: 'GPT-4.1 nano' },
    ],
  },
  {
    label: 'GPT-4o',
    options: [
      { id: 'gpt-4o', label: 'GPT-4o' },
      { id: 'gpt-4o-mini', label: 'GPT-4o mini — recomendado para análise de logs' },
    ],
  },
  {
    label: 'Raciocínio (o-series)',
    options: [
      { id: 'o4-mini', label: 'o4-mini' },
      { id: 'o3-mini', label: 'o3-mini' },
      { id: 'o3', label: 'o3' },
    ],
  },
]

export function isOpenAiModel(value: string): value is OpenAiModel {
  return (OPENAI_MODEL_IDS as readonly string[]).includes(value)
}

export function openAiModelLabel(modelId: string): string {
  for (const group of OPENAI_MODEL_GROUPS) {
    const found = group.options.find((o) => o.id === modelId)
    if (found) return found.label
  }
  return modelId
}
