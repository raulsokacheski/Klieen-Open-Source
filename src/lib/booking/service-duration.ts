/** Duração de serviço: no mínimo 5 minutos, sempre em passos de 5. */

export const SERVICE_DURATION_STEP_MINUTES = 5
export const SERVICE_DURATION_MIN_MINUTES = 5

export const SERVICE_DURATION_ERROR =
  'A duração deve ser de 5 em 5 minutos, no mínimo 5 (ex.: 5, 15, 20, 25, 30).'

export function isAllowedServiceDuration(minutes: number): boolean {
  return (
    Number.isInteger(minutes) &&
    minutes >= SERVICE_DURATION_MIN_MINUTES &&
    minutes % SERVICE_DURATION_STEP_MINUTES === 0
  )
}

/** Aceita só inteiro positivo no texto do formulário. `20.5` e `20abc` não passam. */
export function parseServiceDurationMinutes(raw: string): number | null {
  const trimmed = raw.trim()
  if (!/^\d+$/.test(trimmed)) return null
  const minutes = Number(trimmed)
  return isAllowedServiceDuration(minutes) ? minutes : null
}

export function serviceDurationChoices(maxMinutes = 120): number[] {
  const choices: number[] = []
  for (
    let minutes = SERVICE_DURATION_MIN_MINUTES;
    minutes <= maxMinutes;
    minutes += SERVICE_DURATION_STEP_MINUTES
  ) {
    choices.push(minutes)
  }
  return choices
}
