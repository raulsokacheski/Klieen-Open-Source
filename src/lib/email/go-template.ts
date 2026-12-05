/** Substitui `{{ .Key }}` em HTML de templates Auth (estilo Go / Supabase). */
export function renderGoTemplate(html: string, vars: Record<string, string>): string {
  let out = html
  for (const [key, value] of Object.entries(vars)) {
    const re = new RegExp(`\\{\\{\\s*\\.${key}\\s*\\}\\}`, 'g')
    out = out.replace(re, () => value)
  }
  return out
}
