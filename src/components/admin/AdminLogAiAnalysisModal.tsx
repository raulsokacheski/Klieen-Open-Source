'use client'

import { useCallback, useMemo, useState } from 'react'
import { Download, Loader2, Sparkles, X } from 'lucide-react'

import { renderMinimalMarkdown } from '@/lib/markdown/render-minimal'
import {
  MONITORING_ANALYSIS_PRESETS,
  MONITORING_PRESET_DESCRIPTIONS,
  MONITORING_PRESET_LABELS,
  SECURITY_ANALYSIS_PRESETS,
  SECURITY_PRESET_DESCRIPTIONS,
  SECURITY_PRESET_LABELS,
} from '@/lib/ai/log-analysis/presets'

export type AiAnalysisDomain = 'security' | 'monitoring'

type AnalysisResponse = {
  report: string
  preset: string
  presetLabel: string
  model: string
  generatedAt: string
  entrySampleSize: number
  totalMatching: number
  truncated: boolean
}

type Props = {
  open: boolean
  onClose: () => void
  domain: AiAnalysisDomain
  filterParams: Record<string, string | undefined>
}

function getPresets(domain: AiAnalysisDomain) {
  if (domain === 'security') {
    return SECURITY_ANALYSIS_PRESETS.map((id) => ({
      id,
      label: SECURITY_PRESET_LABELS[id],
      description: SECURITY_PRESET_DESCRIPTIONS[id],
    }))
  }
  return MONITORING_ANALYSIS_PRESETS.map((id) => ({
    id,
    label: MONITORING_PRESET_LABELS[id],
    description: MONITORING_PRESET_DESCRIPTIONS[id],
  }))
}

function analysisEndpoint(domain: AiAnalysisDomain): string {
  return domain === 'security'
    ? '/api/admin/ai/analyze/security'
    : '/api/admin/ai/analyze/monitoring'
}

function reportFilename(domain: AiAnalysisDomain, preset: string): string {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
  return `klieen-${domain}-ia-${preset}-${stamp}.md`
}

export function AdminLogAiAnalysisModal({ open, onClose, domain, filterParams }: Props) {
  const presets = useMemo(() => getPresets(domain), [domain])
  const [preset, setPreset] = useState(presets[0]?.id ?? '')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [configUrl, setConfigUrl] = useState<string | null>(null)
  const [result, setResult] = useState<AnalysisResponse | null>(null)

  const resetAndClose = useCallback(() => {
    setError(null)
    setConfigUrl(null)
    setResult(null)
    onClose()
  }, [onClose])

  async function runAnalysis() {
    setLoading(true)
    setError(null)
    setConfigUrl(null)
    setResult(null)

    try {
      const res = await fetch(analysisEndpoint(domain), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ preset, filters: filterParams }),
      })

      const data = (await res.json()) as AnalysisResponse & {
        error?: string
        configUrl?: string
      }

      if (!res.ok) {
        setError(data.error ?? 'Não foi possível gerar a análise.')
        setConfigUrl(data.configUrl ?? null)
        return
      }

      setResult(data)
    } catch {
      setError('Falha de rede ao gerar análise.')
    } finally {
      setLoading(false)
    }
  }

  function downloadReport() {
    if (!result) return
    const header = `# Análise IA — ${result.presetLabel}\n\n- Modelo: ${result.model}\n- Gerado em: ${new Date(result.generatedAt).toLocaleString('pt-BR')}\n- Amostra: ${result.entrySampleSize} de ${result.totalMatching} eventos${result.truncated ? ' (truncado)' : ''}\n\n---\n\n`
    const blob = new Blob([header + result.report], { type: 'text/markdown;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = reportFilename(domain, result.preset)
    a.click()
    URL.revokeObjectURL(url)
  }

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ai-analysis-title"
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-outline-variant/30 bg-surface shadow-xl">
        <div className="flex items-start justify-between gap-3 border-b border-outline-variant/20 px-5 py-4">
          <div>
            <h2 id="ai-analysis-title" className="flex items-center gap-2 text-lg font-bold text-on-surface">
              <Sparkles className="h-5 w-5 text-primary" />
              Verificar com IA
            </h2>
            <p className="mt-1 text-xs text-on-surface-variant">
              Usa os filtros atuais da página. A análise pode levar até 60 segundos.
            </p>
          </div>
          <button
            type="button"
            onClick={resetAndClose}
            className="cursor-pointer rounded-lg p-1.5 text-outline hover:bg-surface-container-highest"
            aria-label="Fechar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {!result ? (
            <fieldset className="space-y-2">
              <legend className="text-xs font-semibold text-on-surface-variant mb-2">
                O que deseja verificar?
              </legend>
              {presets.map((p) => (
                <label
                  key={p.id}
                  className={[
                    'flex cursor-pointer gap-3 rounded-xl border px-4 py-3 transition',
                    preset === p.id
                      ? 'border-primary/50 bg-primary/5 ring-1 ring-primary/20'
                      : 'border-outline-variant/30 hover:border-primary/25',
                  ].join(' ')}
                >
                  <input
                    type="radio"
                    name="ai-preset"
                    value={p.id}
                    checked={preset === p.id}
                    onChange={() => setPreset(p.id)}
                    className="mt-1 cursor-pointer"
                  />
                  <span>
                    <span className="block text-sm font-semibold text-on-surface">{p.label}</span>
                    <span className="mt-0.5 block text-xs text-on-surface-variant">{p.description}</span>
                  </span>
                </label>
              ))}
            </fieldset>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2 text-xs text-on-surface-variant">
                <span className="rounded-full bg-surface-container px-2.5 py-1">{result.presetLabel}</span>
                <span className="rounded-full bg-surface-container px-2.5 py-1">{result.model}</span>
                <span className="rounded-full bg-surface-container px-2.5 py-1">
                  {result.entrySampleSize} eventos amostrados
                  {result.truncated ? ' (mais no período)' : ''}
                </span>
              </div>
              <article
                className="prose-sm max-w-none text-on-surface"
                dangerouslySetInnerHTML={{ __html: renderMinimalMarkdown(result.report) }}
              />
            </div>
          )}

          {error ? (
            <p className="text-sm text-error">
              {error}
              {configUrl ? (
                <>
                  {' '}
                  <a href={configUrl} className="font-semibold underline">
                    Configurar integração
                  </a>
                </>
              ) : null}
            </p>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-outline-variant/20 px-5 py-4">
          {result ? (
            <>
              <button
                type="button"
                onClick={() => setResult(null)}
                className="cursor-pointer rounded-xl border border-outline-variant px-4 py-2.5 text-xs font-semibold text-on-surface"
              >
                Analisar novamente
              </button>
              <button
                type="button"
                onClick={downloadReport}
                className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-outline-variant/40 bg-surface px-4 py-2.5 text-xs font-semibold text-on-surface"
              >
                <Download className="h-4 w-4" />
                Baixar relatório (.md)
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={runAnalysis}
              disabled={loading || !preset}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-semibold text-on-primary disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              {loading ? 'Analisando…' : 'Gerar análise'}
            </button>
          )}
          <button
            type="button"
            onClick={resetAndClose}
            className="cursor-pointer rounded-xl border border-outline-variant px-4 py-2.5 text-xs font-semibold text-on-surface"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  )
}
