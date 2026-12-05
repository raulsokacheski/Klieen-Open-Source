/** Busca URL assinada via API (estável no dev; evita Server Action desatualizada após HMR). */
export async function fetchProntuarioFileUrl(
  filePath: string,
): Promise<{ url?: string; error?: string }> {
  try {
    const params = new URLSearchParams({ path: filePath })
    const res = await fetch(`/api/prontuario/file-url?${params.toString()}`, {
      method: 'GET',
      credentials: 'same-origin',
    })

    const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string }
    if (!res.ok) {
      return { error: data.error ?? 'Não foi possível abrir o arquivo.' }
    }

    if (!data.url) return { error: 'Não foi possível abrir o arquivo.' }
    return { url: data.url }
  } catch {
    return { error: 'Não foi possível abrir o arquivo.' }
  }
}
