/** Detecta shell Capacitor (WebView nativo), sem importar @capacitor/* no bundle. */
export function isNativeCapacitor(): boolean {
  if (typeof window === 'undefined') return false
  // Bridge Capacitor só existe no APK — nunca no Chrome/Safari normal.
  if (window.Capacitor) return true
  // Interface nativa injetada pelo MainActivity (Custom Tabs).
  if (window.KlieenNative?.openUrl) return true
  return false
}
