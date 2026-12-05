'use client'

import { useMemo, useState, useTransition } from 'react'
import { Bell, Loader2, CheckCircle2, AlertCircle, Search } from 'lucide-react'
import {
  adminSendPushNotification,
  listAdminPushRecipients,
  type AdminPushAppVariantFilter,
  type AdminPushBroadcastHistoryItem,
  type AdminPushRecipient,
} from '@/lib/actions/admin-push'
import { AdminPushHistory } from './AdminPushHistory'

type Props = {
  initialRecipients: AdminPushRecipient[]
  initialHistory: AdminPushBroadcastHistoryItem[]
}

function formatSeen(iso: string | null) {
  if (!iso) return '—'
  return new Date(iso).toLocaleString('pt-BR', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function AdminPushForm({ initialRecipients, initialHistory }: Props) {
  const [recipients, setRecipients] = useState(initialRecipients)
  const [history, setHistory] = useState(initialHistory)
  const [appVariant, setAppVariant] = useState<AdminPushAppVariantFilter>('prod')
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [mode, setMode] = useState<'selected' | 'all_with_devices'>('selected')
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [route, setRoute] = useState('/p/dashboard')
  const [confirmBroadcast, setConfirmBroadcast] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<{
    delivered: number
    targetedUsers: number
  } | null>(null)

  const [isRefreshing, startRefresh] = useTransition()
  const [isSending, startSend] = useTransition()

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return recipients
    return recipients.filter((r) => {
      const email = (r.email ?? '').toLowerCase()
      return email.includes(q) || r.userId.toLowerCase().includes(q)
    })
  }, [recipients, search])

  const selectedCount = mode === 'all_with_devices' ? recipients.length : selected.size

  function toggleUser(userId: string) {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(userId)) next.delete(userId)
      else next.add(userId)
      return next
    })
  }

  function selectVisible() {
    setSelected((prev) => {
      const next = new Set(prev)
      for (const r of filtered) next.add(r.userId)
      return next
    })
  }

  function clearSelection() {
    setSelected(new Set())
  }

  function refreshList(nextVariant: AdminPushAppVariantFilter) {
    setError(null)
    setResult(null)
    startRefresh(async () => {
      const listed = await listAdminPushRecipients({ appVariant: nextVariant })
      if ('error' in listed) {
        setError(listed.error)
        return
      }
      setRecipients(listed.recipients)
      setSelected(new Set())
      setConfirmBroadcast(false)
    })
  }

  function onVariantChange(v: AdminPushAppVariantFilter) {
    setAppVariant(v)
    refreshList(v)
  }

  function handleSend() {
    setError(null)
    setResult(null)
    startSend(async () => {
      const res = await adminSendPushNotification({
        title,
        body,
        route,
        mode,
        userIds: mode === 'selected' ? [...selected] : undefined,
        appVariant,
        confirmBroadcast: mode === 'all_with_devices' ? confirmBroadcast : false,
      })
      if ('error' in res) {
        setError(res.error)
        return
      }
      setResult({ delivered: res.delivered, targetedUsers: res.targetedUsers })
      if (res.historyItem) {
        setHistory((prev) =>
          [res.historyItem!, ...prev.filter((x) => x.id !== res.historyItem!.id)].slice(
            0,
            50,
          ),
        )
      }
      if (mode === 'all_with_devices') setConfirmBroadcast(false)
    })
  }

  return (
    <div className="space-y-6">
      <section className="space-y-3 rounded-2xl border border-outline-variant/30 bg-surface-container-low/40 p-4">
        <h2 className="text-sm font-semibold text-on-surface">Mensagem</h2>
        <label className="block space-y-1.5">
          <span className="text-xs text-outline">Título</span>
          <input
            type="text"
            value={title}
            maxLength={100}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full rounded-xl border border-outline-variant/40 bg-surface px-3 py-2.5 text-sm text-on-surface"
            placeholder="Ex.: Aviso KLIEEN"
          />
        </label>
        <label className="block space-y-1.5">
          <span className="text-xs text-outline">Texto</span>
          <textarea
            value={body}
            maxLength={300}
            rows={3}
            onChange={(e) => setBody(e.target.value)}
            className="w-full rounded-xl border border-outline-variant/40 bg-surface px-3 py-2.5 text-sm text-on-surface"
            placeholder="Mensagem curta do aviso"
          />
        </label>
        <label className="block space-y-1.5">
          <span className="text-xs text-outline">Rota ao tocar (opcional)</span>
          <input
            type="text"
            value={route}
            onChange={(e) => setRoute(e.target.value)}
            className="w-full rounded-xl border border-outline-variant/40 bg-surface px-3 py-2.5 text-sm font-mono text-on-surface"
            placeholder="/p/dashboard"
          />
        </label>
      </section>

      <section className="space-y-3 rounded-2xl border border-outline-variant/30 bg-surface-container-low/40 p-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="text-sm font-semibold text-on-surface">Destinatários</h2>
          <label className="space-y-1 text-xs text-outline">
            <span className="block">App variant</span>
            <select
              value={appVariant}
              onChange={(e) => onVariantChange(e.target.value as AdminPushAppVariantFilter)}
              className="cursor-pointer rounded-xl border border-outline-variant/40 bg-surface px-3 py-2 text-sm text-on-surface"
            >
              <option value="prod">prod</option>
              <option value="dev">dev</option>
              <option value="local">local</option>
              <option value="all">todos</option>
            </select>
          </label>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setMode('selected')
              setConfirmBroadcast(false)
            }}
            className={`cursor-pointer rounded-xl px-3 py-2 text-xs font-medium ${
              mode === 'selected'
                ? 'bg-primary text-on-primary'
                : 'bg-surface text-on-surface border border-outline-variant/40'
            }`}
          >
            Selecionar usuários
          </button>
          <button
            type="button"
            onClick={() => setMode('all_with_devices')}
            className={`cursor-pointer rounded-xl px-3 py-2 text-xs font-medium ${
              mode === 'all_with_devices'
                ? 'bg-primary text-on-primary'
                : 'bg-surface text-on-surface border border-outline-variant/40'
            }`}
          >
            Todos com device ({recipients.length})
          </button>
        </div>

        {mode === 'selected' && (
          <>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-outline" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar e-mail…"
                className="w-full rounded-xl border border-outline-variant/40 bg-surface py-2.5 pl-9 pr-3 text-sm"
              />
            </div>
            <div className="flex flex-wrap gap-2 text-xs">
              <button
                type="button"
                onClick={selectVisible}
                className="cursor-pointer rounded-lg border border-outline-variant/40 px-2.5 py-1.5 text-on-surface"
              >
                Marcar visíveis
              </button>
              <button
                type="button"
                onClick={clearSelection}
                className="cursor-pointer rounded-lg border border-outline-variant/40 px-2.5 py-1.5 text-on-surface"
              >
                Limpar
              </button>
              <span className="self-center text-outline">
                {selected.size} selecionado(s)
                {isRefreshing ? ' · atualizando…' : ''}
              </span>
            </div>
            <ul className="max-h-72 space-y-1 overflow-y-auto rounded-xl border border-outline-variant/25 bg-surface p-2">
              {filtered.length === 0 ? (
                <li className="px-2 py-4 text-center text-xs text-outline">
                  Nenhum dispositivo neste filtro.
                </li>
              ) : (
                filtered.map((r) => {
                  const checked = selected.has(r.userId)
                  return (
                    <li key={r.userId}>
                      <label className="flex cursor-pointer items-start gap-3 rounded-lg px-2 py-2 hover:bg-surface-container-low/80">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleUser(r.userId)}
                          className="mt-1 cursor-pointer"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium text-on-surface">
                            {r.email ?? '(sem e-mail)'}
                          </span>
                          <span className="block text-[11px] text-outline">
                            {r.deviceCount} device(s) · {r.platforms.join(', ') || '—'} ·{' '}
                            {r.appVariants.join(', ')} · visto {formatSeen(r.lastSeenAt)}
                          </span>
                        </span>
                      </label>
                    </li>
                  )
                })
              )}
            </ul>
          </>
        )}

        {mode === 'all_with_devices' && (
          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-warning/40 bg-warning-container/10 px-3 py-3 text-xs text-on-surface">
            <input
              type="checkbox"
              checked={confirmBroadcast}
              onChange={(e) => setConfirmBroadcast(e.target.checked)}
              className="mt-0.5 cursor-pointer"
            />
            <span>
              Confirmo enviar para <strong>todos</strong> os {recipients.length} usuário(s) com
              device no filtro <strong>{appVariant}</strong>.
            </span>
          </label>
        )}
      </section>

      {error && (
        <p className="flex items-start gap-2 rounded-xl border border-error/30 bg-error-container/20 px-3 py-2.5 text-sm text-error">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          {error}
        </p>
      )}
      {result && (
        <p className="flex items-start gap-2 rounded-xl border border-primary/30 bg-primary/10 px-3 py-2.5 text-sm text-on-surface">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
          Enviado: {result.delivered} device(s) ok · {result.targetedUsers} usuário(s) alvo.
          {result.delivered === 0
            ? ' Se zerou, confira FIREBASE_SERVICE_ACCOUNT_JSON no host ou tokens inválidos.'
            : null}
        </p>
      )}

      <button
        type="button"
        onClick={handleSend}
        disabled={isSending || selectedCount === 0 || !title.trim() || !body.trim()}
        className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-on-primary disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isSending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Bell className="h-4 w-4" />}
        Enviar push ({selectedCount})
      </button>

      <AdminPushHistory items={history} />
    </div>
  )
}
