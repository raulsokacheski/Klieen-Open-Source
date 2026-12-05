/**
 * Insere texto no textarea como edição nativa para preservar Ctrl+Z nos navegadores.
 */
export function insertSnippetAtCaret(el: HTMLTextAreaElement, snippet: string): void {
  if (!snippet) return

  if (typeof el.focus === 'function') {
    try {
      el.focus({ preventScroll: true })
    } catch {
      el.focus()
    }
  }

  const start = el.selectionStart
  const end = el.selectionEnd

  let handled = false
  try {
    handled =
      typeof document.execCommand === 'function'
      && document.execCommand('insertText', false, snippet)
  } catch {
    handled = false
  }

  if (!handled && typeof el.setRangeText === 'function') {
    try {
      el.setRangeText(snippet, start, end, 'end')
      handled = true
    } catch {
      handled = false
    }
  }

  if (!handled) {
    const before = el.value.slice(0, start)
    const after = el.value.slice(end)
    el.value = before + snippet + after
    const pos = start + snippet.length
    requestAnimationFrame(() => {
      try {
        el.setSelectionRange(pos, pos)
      } catch {
        /* ignore */
      }
    })
  }
}
