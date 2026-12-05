/**
 * Força o teclado virtual a fechar no iOS/Android.
 * `blur()` sozinho falha com frequência quando o input some no mesmo gesto
 * (ex.: fechar modal com preventDefault no pointerdown).
 */
export function dismissMobileKeyboard(): void {
  if (typeof document === 'undefined') return

  const active = document.activeElement
  if (active instanceof HTMLElement) active.blur()

  const probe = document.createElement('input')
  probe.setAttribute('readonly', 'true')
  probe.setAttribute('inputmode', 'none')
  probe.setAttribute('aria-hidden', 'true')
  probe.tabIndex = -1
  probe.style.cssText =
    'position:fixed;top:0;left:0;opacity:0;height:1px;width:1px;font-size:16px;border:0;padding:0;margin:0;pointer-events:none;'

  document.body.appendChild(probe)
  try {
    probe.focus({ preventScroll: true })
  } catch {
    probe.focus()
  }
  probe.blur()
  probe.remove()
}
