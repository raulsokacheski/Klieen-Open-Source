/**
 * Evolution API gerenciada (servidor KLIEEN): URL base e API global.
 * Valores lidos do banco (klieen_official_evolution) via config-store.
 */

export type ManagedEvolutionConfig = {
  baseUrl: string
  globalApiKey: string
}

export {
  getManagedEvolutionConfig,
  isManagedEvolutionConfigured,
} from '@/lib/messaging/providers/evolution/config-store'
