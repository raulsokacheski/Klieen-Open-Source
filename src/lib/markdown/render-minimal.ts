/** Conversor markdown mínimo → HTML (sem dependências externas). */
export function renderMinimalMarkdown(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/^### (.+)$/gm, '<h3 class="text-base font-semibold mt-4 mb-2">$1</h3>')
    .replace(/^## (.+)$/gm, '<h2 class="text-lg font-bold mt-5 mb-2">$1</h2>')
    .replace(/^# (.+)$/gm, '<h1 class="text-xl font-bold mt-6 mb-3">$1</h1>')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>')
    .replace(/`([^`]+)`/g, '<code class="rounded bg-surface-container px-1 py-0.5 text-xs">$1</code>')
    .replace(/^\- (.+)$/gm, '<li>$1</li>')
    .replace(/(<li>.*<\/li>\n?)+/g, (m) => `<ul class="list-disc pl-5 space-y-1 my-2">${m}</ul>`)
    .replace(/^\d+\. (.+)$/gm, '<li>$1</li>')
    .replace(/^---+$/gm, '<hr class="my-4 border-outline-variant/30">')
    .split(/\n{2,}/)
    .map((block) => {
      const trimmed = block.trim()
      if (/^<(h[1-3]|ul|ol|li|hr|blockquote)/.test(trimmed)) return trimmed
      return `<p class="my-2 leading-relaxed">${trimmed.replace(/\n/g, '<br>')}</p>`
    })
    .join('\n')
}
