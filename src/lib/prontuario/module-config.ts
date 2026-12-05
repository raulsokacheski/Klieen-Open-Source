export function readModuleInstructions(config: Record<string, unknown> | undefined): string {
  const raw = config?.instructions
  return typeof raw === 'string' ? raw.trim() : ''
}

export function withModuleInstructions(
  config: Record<string, unknown>,
  instructions: string,
): Record<string, unknown> {
  const trimmed = instructions.trim()
  const next = { ...config }
  if (trimmed) next.instructions = trimmed
  else delete next.instructions
  return next
}
