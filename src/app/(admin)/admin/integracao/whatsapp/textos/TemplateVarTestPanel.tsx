'use client'

import { useEffect, useState } from 'react'
import { FlaskConical, Send } from 'lucide-react'
import {
  listTemplateVarTestLocations,
  previewTemplateVarTest,
  sendTemplateVarTest,
  type TemplateVarTestLocation,
} from '@/lib/actions/admin-template-var-test'

export function TemplateVarTestPanel() {
  const [locations, setLocations] = useState<TemplateVarTestLocation[]>([])
  const [locationId, setLocationId] = useState('')
  const [phone, setPhone] = useState('')
  const [preview, setPreview] = useState('')
  const [status, setStatus] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loadingList, setLoadingList] = useState(true)
  const [sending, setSending] = useState(false)

  useEffect(() => {
    let cancelled = false
    listTemplateVarTestLocations().then((result) => {
      if (cancelled) return
      setLoadingList(false)
      if ('error' in result) {
        setError(result.error)
        return
      }
      setLocations(result.locations)
      if (result.locations[0]) setLocationId(result.locations[0].id)
    })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (!locationId) return
    let cancelled = false
    const handle = setTimeout(() => {
      previewTemplateVarTest({ locationId, phone }).then((result) => {
        if (cancelled) return
        if ('error' in result) {
          setPreview('')
          setError(result.error)
          return
        }
        setPreview(result.message)
      })
    }, 350)
    return () => {
      cancelled = true
      clearTimeout(handle)
    }
  }, [locationId, phone])

  async function onSend() {
    setSending(true)
    setStatus(null)
    setError(null)
    const result = await sendTemplateVarTest({ locationId, phone })
    setSending(false)
    if ('error' in result) {
      setError(result.error)
      return
    }
    setStatus('Teste enviado pela instância oficial KLIEEN.')
  }

  return (
    <section className="relative rounded-2xl border border-outline-variant/30 bg-surface-container-lowest p-4 shadow-sm sm:p-5">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#25D366]/15 text-[#128C7E]">
          <FlaskConical className="h-5 w-5" aria-hidden />
        </span>
        <div>
          <h3 className="text-base font-bold tracking-tight text-on-surface">Teste de variáveis</h3>
          <p className="max-w-2xl text-sm leading-relaxed text-on-surface-variant">
            Escolha a unidade e um telefone. O endereço e o link do Maps saem do cadastro dessa
            unidade. As outras variáveis vão com exemplo fixo, para conferir a formatação. O envio
            usa a instância oficial KLIEEN.
          </p>
        </div>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className="block text-sm text-on-surface">
          <span className="mb-1 block text-xs font-medium text-on-surface-variant">Unidade</span>
          <select
            value={locationId}
            onChange={(event) => setLocationId(event.target.value)}
            disabled={loadingList || locations.length === 0}
            className="w-full cursor-pointer rounded-xl border border-outline-variant/40 bg-surface px-3 py-2.5 text-sm"
          >
            {locations.length === 0 ? (
              <option value="">{loadingList ? 'Carregando…' : 'Nenhuma unidade ativa'}</option>
            ) : (
              locations.map((location) => (
                <option key={location.id} value={location.id}>
                  {location.label}
                </option>
              ))
            )}
          </select>
        </label>
        <label className="block text-sm text-on-surface">
          <span className="mb-1 block text-xs font-medium text-on-surface-variant">Telefone</span>
          <input
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder="+55 42 98821-8643"
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            className="w-full rounded-xl border border-outline-variant/40 bg-surface px-3 py-2.5 text-sm"
          />
        </label>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => void onSend()}
          disabled={sending || !locationId || !phone.trim()}
          className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#128C7E] px-4 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Send className="h-4 w-4" aria-hidden />
          {sending ? 'Enviando…' : 'Enviar teste'}
        </button>
        {status ? <p className="text-sm text-[#128C7E]">{status}</p> : null}
        {error ? <p className="text-sm text-error">{error}</p> : null}
      </div>

      {preview ? (
        <pre className="mt-4 max-h-80 overflow-auto whitespace-pre-wrap rounded-xl bg-surface-container-high p-3 text-xs leading-relaxed text-on-surface">
          {preview}
        </pre>
      ) : null}
    </section>
  )
}
