/** Conta objetos /Type /Page no buffer PDF (exclui /Pages). */
export function countPdfPages(pdf: Uint8Array): number {
  const raw = Buffer.from(pdf).toString('latin1')
  const matches = raw.match(/\/Type\s*\/Page(?!s)/g)
  return matches?.length ?? 0
}
