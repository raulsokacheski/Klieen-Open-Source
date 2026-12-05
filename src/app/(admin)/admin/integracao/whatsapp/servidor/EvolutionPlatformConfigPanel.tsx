'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { CheckCircle2, Loader2, Server } from 'lucide-react'
import {
  adminSaveEvolutionPlatformConnection,
  adminTestEvolutionPlatformConnection,
  type AdminEvolutionPlatformConfig,
} from '@/lib/actions/admin-evolution-config'

type Props = {
  initial: AdminEvolutionPlatformConfig
}

export function EvolutionPlatformConfigPanel({ initial }: Props) {
  const [managedBaseUrl, setManagedBaseUrl] = useState(initial.managedBaseUrl)
  const [globalApiKey, setGlobalApiKey] = useState('')
  const [officialInstanceName, setOfficialInstanceName] = useState(initial.officialInstanceName)
  const [configured, setConfigured] = useState(initial.configured)
  const [feedback, setFeedback] = useState<string | null>(null)
  const [feedbackOk, setFeedbackOk] = useState(false)
  const [testPassed, setTestPassed] = useState(false)
  const [isPending, startTransition] = useTransition()

  const apiKeyPlaceholder = initial.hasApiKey
    ? initial.apiKeyMasked || '••••••••••••'
    : 'Cole a API key global da Evolution'

  function buildInput() {
    return {
      managedBaseUrl,
      globalApiKey,
      officialInstanceName,
    }
  }

  function runTest() {
    setFeedback(null)
    setTestPassed(false)
    startTransition(async () => {
      const result = await adminTestEvolutionPlatformConnection(buildInput())
      if ('error' in result) {
        setFeedbackOk(false)
        setFeedback(result.error)
        return
      }
      setFeedbackOk(true)
      setTestPassed(true)
      setFeedback(result.message ?? 'Conexão verificada.')
    })
  }

  function runSave() {
    setFeedback(null)
    startTransition(async () => {
      const result = await adminSaveEvolutionPlatformConnection(buildInput())
      if ('error' in result) {
        setFeedbackOk(false)
        setFeedback(result.error)
        return
      }
      setConfigured(true)
      setFeedbackOk(true)
      setTestPassed(true)
      setGlobalApiKey('')
      setFeedback(result.message ?? 'Configuração salva.')
    })
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-outline-variant/30 p-4 space-y-2">
        <div className="flex items-center gap-2">
          <Server className="h-4 w-4 text-primary" />
          <p className="text-sm font-semibold text-on-surface">Servidor Evolution API</p>
        </div>
        <span
          className={[
            'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold border',
            configured
              ? 'bg-green-50 text-green-700 border-green-200'
              : 'bg-amber-50 text-amber-700 border-amber-200',
          ].join(' ')}
        >
          {configured ? 'Configurado' : 'Pendente'}
        </span>
        <p className="text-xs text-on-surface-variant leading-relaxed">
          Credenciais usadas pela plataforma para criar instâncias e enviar mensagens quando o consultório
          não conecta WhatsApp próprio. Após salvar, use a aba{' '}
          <Link href="/admin/integracao/whatsapp/conexao" className="font-semibold text-primary hover:underline">
            Conexão
          </Link>{' '}
          para parear o número oficial.
        </p>
      </div>

      <div className="rounded-2xl border border-outline-variant/30 p-4 space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="evo-base-url" className="text-xs font-semibold text-on-surface">
            URL base
          </label>
          <input
            id="evo-base-url"
            type="url"
            value={managedBaseUrl}
            onChange={(e) => {
              setManagedBaseUrl(e.target.value)
              setTestPassed(false)
            }}
            placeholder="https://evolution.seudominio.com"
            className="w-full rounded-xl border border-outline-variant/30 bg-surface-container-low px-3 py-2.5 text-sm"
            autoComplete="off"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="evo-api-key" className="text-xs font-semibold text-on-surface">
            API key global
          </label>
          <input
            id="evo-api-key"
            type="password"
            value={globalApiKey}
            onChange={(e) => {
              setGlobalApiKey(e.target.value)
              setTestPassed(false)
            }}
            placeholder={apiKeyPlaceholder}
            className="w-full rounded-xl border border-outline-variant/30 bg-surface-container-low px-3 py-2.5 text-sm"
            autoComplete="new-password"
          />
          {initial.hasApiKey ? (
            <p className="text-[11px] text-on-surface-variant">
              Deixe em branco para manter a chave atual ({initial.apiKeyMasked}).
            </p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <label htmlFor="evo-instance-name" className="text-xs font-semibold text-on-surface">
            Nome da instância oficial
          </label>
          <input
            id="evo-instance-name"
            type="text"
            value={officialInstanceName}
            onChange={(e) => {
              setOfficialInstanceName(e.target.value)
              setTestPassed(false)
            }}
            placeholder="klieen-oficial"
            className="w-full rounded-xl border border-outline-variant/30 bg-surface-container-low px-3 py-2.5 text-sm"
            autoComplete="off"
          />
          <p className="text-[11px] text-on-surface-variant">
            Apenas letras minúsculas, números e hífens (máx. 50 caracteres).
          </p>
        </div>

        <div className="flex flex-wrap gap-2 pt-1">
          <button
            type="button"
            onClick={runTest}
            disabled={isPending}
            className="rounded-xl border border-outline-variant px-4 py-2 text-sm font-semibold text-on-surface disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            {isPending ? 'Verificando...' : 'Testar conexão'}
          </button>
          <button
            type="button"
            onClick={runSave}
            disabled={isPending}
            className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-on-primary disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            {isPending ? 'Salvando...' : 'Salvar configuração'}
          </button>
        </div>

        {testPassed && !isPending ? (
          <p className="text-xs text-green-700 dark:text-green-300">
            Conexão testada com sucesso. Você pode salvar com segurança.
          </p>
        ) : null}
      </div>

      {feedback ? (
        <p
          className={[
            'text-sm inline-flex items-center gap-2',
            feedbackOk ? 'text-green-700 dark:text-green-300' : 'text-error',
          ].join(' ')}
        >
          {feedbackOk ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <Loader2 className="w-4 h-4 shrink-0" />}
          {feedback}
        </p>
      ) : null}
    </div>
  )
}
