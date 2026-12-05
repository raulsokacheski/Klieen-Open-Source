/// <reference types="@capacitor/cli" />

export {}

declare global {
  interface Window {
    Capacitor?: {
      isNativePlatform?: () => boolean
      getPlatform?: () => string
      Plugins?: Record<string, unknown>
    }
    __KLIEEN_NATIVE__?: {
      overlayOpen?: boolean
      lastBackToastAt?: number
    }
  }
}
