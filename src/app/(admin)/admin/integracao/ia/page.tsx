import { getAdminOpenAiConfig } from '@/lib/actions/admin-openai-config'

import { OpenAiIntegrationPanel } from './OpenAiIntegrationPanel'

export default async function AdminOpenAiIntegracaoPage() {
  const config = await getAdminOpenAiConfig()

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-outline-variant/25 bg-surface-container-low/50 px-4 py-3 text-sm text-on-surface-variant">
        Configure a API OpenAI para análise assistida de logs em Segurança e Monitoramento. Teste a
        conexão antes de salvar.
      </div>
      <OpenAiIntegrationPanel initial={config} />
    </div>
  )
}
