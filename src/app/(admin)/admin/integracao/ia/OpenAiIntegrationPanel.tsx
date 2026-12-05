'use client'

import { useState, useTransition } from 'react'
import { CheckCircle2, Loader2, Sparkles } from 'lucide-react'

import {
  adminSaveOpenAiConfig,
  adminTestOpenAiConnection,
  type AdminOpenAiConfig,
} from '@/lib/actions/admin-openai-config'
import { OPENAI_MODEL_GROUPS, isOpenAiModel } from '@/lib/ai/models'

type Props = {
  initial: AdminOpenAiConfig
}

export function OpenAiIntegrationPanel({ initial }: Props) {
  const [apiKey, setApiKey] = useState('')
  const [model, setModel] = useState(initial.model)
  const [enabled, setEnabled] = useState(initial.enabled)
  const [maxOutputTokens, setMaxOutputTokens] = useState(initial.maxOutputTokens)
  const [configured, setConfigured] = useState(initial.configured)
  const [feedback, setFeedback] = useState<string | null>(null)
  const [feedbackOk, setFeedbackOk] = useState(false)
  const [testPassed, setTestPassed] = useState(false)
  const [isPending, startTransition] = useTransition()

  const apiKeyPlaceholder = initial.hasApiKey
    ? initial.apiKeyMasked || 'sk-••••••'
    : 'sk-proj-...'

  function buildInput() {
    return { apiKey, model, enabled, maxOutputTokens }
  }

  function runTest() {
    setFeedback(null)
    setTestPassed(false)
    startTransition(async () => {
      const result = await adminTestOpenAiConnection(buildInput())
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
      const result = await adminSaveOpenAiConfig(buildInput())
      if ('error' in result) {
        setFeedbackOk(false)
        setFeedback(result.error)
        return
      }
      setConfigured(enabled && (initial.hasApiKey || apiKey.trim().length > 0))
      setFeedbackOk(true)
      setTestPassed(true)
      setApiKey('')
      setFeedback(result.message ?? 'Configuração salva.')
    })
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-outline-variant/30 p-4 space-y-2">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-primary" />
          <p className="text-sm font-semibold text-on-surface">OpenAI</p>
        </div>
        <span
          className={[
            'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold border',
            configured
              ? 'bg-green-50 text-green-700 border-green-200 dark:bg-green-900/20 dark:text-green-300 dark:border-green-800'
              : 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-900/20 dark:text-amber-300 dark:border-amber-800',
          ].join(' ')}
        >
          {configured ? 'Ativa' : 'Pendente'}
        </span>
        <p className="text-xs text-on-surface-variant leading-relaxed">
          Usada para análise de logs em Segurança e Monitoramento. A chave fica apenas no servidor e
          nunca é exibida por completo.
        </p>
        <p className="text-xs text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-900/20 rounded-lg px-3 py-2 border border-amber-200/60 dark:border-amber-800/40">
          Logs podem conter IPs, user-agents e e-mails. Os dados filtrados são enviados à OpenAI com sua
          chave para gerar o relatório.
        </p>
      </div>

      <div className="rounded-2xl border border-outline-variant/30 p-4 space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="openai-api-key" className="text-xs font-semibold text-on-surface">
            API key
          </label>
          <input
            id="openai-api-key"
            type="password"
            value={apiKey}
            onChange={(e) => {
              setApiKey(e.target.value)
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
          <label htmlFor="openai-model" className="text-xs font-semibold text-on-surface">
            Modelo
          </label>
          <select
            id="openai-model"
            value={model}
            onChange={(e) => {
              setModel(e.target.value as AdminOpenAiConfig['model'])
              setTestPassed(false)
            }}
            className="w-full rounded-xl border border-outline-variant/30 bg-surface-container-low px-3 py-2.5 text-sm cursor-pointer"
          >
            {!isOpenAiModel(model) ? (
              <option value={model}>{model} (salvo)</option>
            ) : null}
            {OPENAI_MODEL_GROUPS.map((group) => (
              <optgroup key={group.label} label={group.label}>
                {group.options.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="openai-max-tokens" className="text-xs font-semibold text-on-surface">
            Máximo de tokens na resposta
          </label>
          <input
            id="openai-max-tokens"
            type="number"
            min={500}
            max={8000}
            step={100}
            value={maxOutputTokens}
            onChange={(e) => setMaxOutputTokens(Number(e.target.value))}
            className="w-full rounded-xl border border-outline-variant/30 bg-surface-container-low px-3 py-2.5 text-sm"
          />
        </div>

        <label className="flex cursor-pointer items-center gap-3">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => setEnabled(e.target.checked)}
            className="h-4 w-4 rounded border-outline-variant cursor-pointer"
          />
          <span className="text-sm text-on-surface">Integração ativa</span>
        </label>

        <div className="flex flex-wrap gap-2 pt-1">
          <button
            type="button"
            onClick={runTest}
            disabled={isPending}
            className="cursor-pointer rounded-xl border border-outline-variant px-4 py-2 text-sm font-semibold text-on-surface disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isPending ? 'Verificando…' : 'Testar conexão'}
          </button>
          <button
            type="button"
            onClick={runSave}
            disabled={isPending}
            className="cursor-pointer rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-on-primary disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isPending ? 'Salvando…' : 'Salvar configuração'}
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
            'inline-flex items-center gap-2 text-sm',
            feedbackOk ? 'text-green-700 dark:text-green-300' : 'text-error',
          ].join(' ')}
        >
          {feedbackOk ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <Loader2 className="h-4 w-4 shrink-0" />
          )}
          {feedback}
        </p>
      ) : null}
    </div>
  )
}
