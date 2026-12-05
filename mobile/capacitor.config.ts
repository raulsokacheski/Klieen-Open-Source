/**
 * Gerado por scripts/sync-capacitor-env.mjs (dev) — 2026-09-15T14:46:32.648Z
 * Não editar à mão: rode npm run sync:dev
 */
import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'br.com.klieen.app',
  appName: 'KLIEEN Dev',
  webDir: 'www',
  server: {
    // Sem server.url: bootstrap www redireciona ao ambiente fixo do flavor.
    // allowNavigation: hosts remotos ficam no WebView (não abrem Chrome).
    androidScheme: 'https',
    cleartext: true,
    allowNavigation: ['dev.agenda.exemplo.com'],
  },
  android: {
    allowMixedContent: true,
  },
  plugins: {
    SplashScreen: {
      // Mantém splash até bootstrap esconder (quando o vídeo começa a tocar).
      launchAutoHide: false,
      launchShowDuration: 8000,
      backgroundColor: '#FFFFFF',
      splashFullScreen: true,
      splashImmersive: true,
    },
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#FFFFFF',
    },
    // Android 15+ (targetSdk 35): evita barra de navegação transparente por cima do WebView.
    EdgeToEdge: {
      backgroundColor: '#FFFFFF',
    },
  },
}

export default config
