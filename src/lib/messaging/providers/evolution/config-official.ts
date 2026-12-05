export type OfficialEvolutionConfig = {
  baseUrl: string
  instanceName: string
}

export {
  getOfficialEvolutionConfig,
  isOfficialEvolutionConfigured,
} from '@/lib/messaging/providers/evolution/config-store'
