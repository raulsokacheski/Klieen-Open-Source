import 'server-only'

export type LimitedJsonBody =
  | { ok: true; body: unknown }
  | { ok: false; status: 400 | 413 }

/**
 * Lê o corpo JSON parando em `maxBytes` (Content-Length declarado e bytes realmente
 * recebidos), sem bufferizar payload arbitrário em memória.
 */
export async function readJsonBodyLimited(request: Request, maxBytes: number): Promise<LimitedJsonBody> {
  const declared = Number(request.headers.get('content-length') ?? '')
  if (Number.isFinite(declared) && declared > maxBytes) return { ok: false, status: 413 }
  if (!request.body) return { ok: false, status: 400 }

  const reader = request.body.getReader()
  const chunks: Uint8Array[] = []
  let received = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    received += value.byteLength
    if (received > maxBytes) {
      await reader.cancel().catch(() => undefined)
      return { ok: false, status: 413 }
    }
    chunks.push(value)
  }

  try {
    return { ok: true, body: JSON.parse(Buffer.concat(chunks).toString('utf8')) }
  } catch {
    return { ok: false, status: 400 }
  }
}
