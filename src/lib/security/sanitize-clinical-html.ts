import DOMPurify from 'isomorphic-dompurify'

/**
 * HTML clínico persistido pode ser documento completo (DOCTYPE + head/style)
 * ou fragmento. Sanitiza XSS sem destruir o layout de impressão/PDF.
 */
export const CLINICAL_HTML_CONFIG = {
  WHOLE_DOCUMENT: true,
  ADD_TAGS: ['html', 'head', 'body', 'link', 'base', 'meta', 'style'],
  ADD_ATTR: [
    'href',
    'rel',
    'charset',
    'content',
    'name',
    'http-equiv',
    'lang',
    'class',
    'id',
    'colspan',
    'rowspan',
    'target',
    'type',
    'media',
    'alt',
    'src',
    'width',
    'height',
  ],
  FORBID_TAGS: [
    'script',
    'iframe',
    'object',
    'embed',
    'form',
    'input',
    'button',
    'textarea',
    'select',
    'applet',
  ],
  ALLOW_DATA_ATTR: true,
  ALLOW_UNKNOWN_PROTOCOLS: false,
}

/**
 * DOMPurify (SAFE_FOR_XML) apaga o `<style>` inteiro quando o CSS contém `<`
 * seguido de letra — o Tailwind v4 faz isso em `@property { syntax: "<length>" }`.
 * Sem esse CSS o PDF perde grid, opacidade e posição: a marca d'água vira texto
 * no topo e o cabeçalho empilha. `\3c ` é o escape CSS de `<`, válido no Chromium.
 */
export function escapeStyleMarkupForSanitizer(html: string): string {
  return html.replace(/<style\b([^>]*)>([\s\S]*?)<\/style>/gi, (_match, attrs: string, css: string) => {
    return `<style${attrs}>${css.replace(/</g, '\\3c ')}</style>`
  })
}

/** Sanitiza HTML clínico antes de persistir ou renderizar (XSS armazenado). */
export function sanitizeClinicalHtml(html: string): string {
  const trimmed = escapeStyleMarkupForSanitizer(html.trim())
  if (!trimmed) return ''
  return DOMPurify.sanitize(trimmed, CLINICAL_HTML_CONFIG)
}
