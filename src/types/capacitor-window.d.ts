export {}

declare global {
  interface Window {
    Capacitor?: {
      isNativePlatform?: () => boolean
      getPlatform?: () => string
      Plugins?: Record<string, unknown>
      PluginHeaders?: Array<{ name: string; methods: Array<{ name: string; rtype?: string }> }>
      registerPlugin?: (name: string, impls?: Record<string, unknown>) => unknown
      nativePromise?: (pluginName: string, method: string, options?: unknown) => Promise<unknown>
      nativeCallback?: (
        pluginName: string,
        method: string,
        options?: unknown,
        callback?: unknown,
      ) => string
      isPluginAvailable?: (name: string) => boolean
    }
    /** Injetado pelo MainActivity Android — Custom Tabs sem depender do plugin JS. */
    KlieenNative?: {
      openUrl: (url: string) => void
      /** Token FCM pendente (SharedPreferences CapacitorStorage). */
      getPendingFcmToken?: () => string
      clearPendingFcmToken?: () => void
    }
    __KLIEEN_NATIVE__?: {
      overlayOpen?: boolean
      lastBackToastAt?: number
    }
  }
}
