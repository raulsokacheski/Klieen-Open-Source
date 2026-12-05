/** Extrai o elemento `<div id="…">` completo do markup gerado por renderToStaticMarkup. */
export function extractDivById(html: string, id: string): string {
  const needle = `id="${id}"`
  const idx = html.indexOf(needle)
  if (idx === -1) return html.trim()

  const start = html.lastIndexOf('<div', idx)
  if (start === -1) return html.trim()

  let depth = 0
  let i = start

  while (i < html.length) {
    if (html.startsWith('<div', i)) {
      depth += 1
      const close = html.indexOf('>', i)
      if (close === -1) break
      i = close + 1
      continue
    }

    if (html.startsWith('</div>', i)) {
      depth -= 1
      i += 6
      if (depth === 0) return html.slice(start, i)
      continue
    }

    i += 1
  }

  return html.slice(start).trim()
}
