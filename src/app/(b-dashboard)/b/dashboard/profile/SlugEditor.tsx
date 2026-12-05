'use client'

import { useActionState, useEffect, useRef, useState } from 'react'
import { updateBusinessSlug, checkSlugAvailability, type SlugFormState } from '@/lib/actions/business'
import { Link2, CheckCircle2, Loader2, XCircle, Pencil, X, Check } from 'lucide-react'

interface SlugEditorProps {
  currentSlug: string
  compact?: boolean
  embedded?: boolean
  startEditing?: boolean
  onEditingChange?: (editing: boolean) => void
  className?: string
}

type AvailabilityState = 'idle' | 'checking' | 'available' | 'taken' | 'invalid'

function slugify(value: string) {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+/, '')
    .substring(0, 60)
}

export function SlugEditor({
  currentSlug,
  compact = false,
  embedded = false,
  startEditing = false,
  onEditingChange,
  className = '',
}: SlugEditorProps) {
  const [editing, setEditingState] = useState(startEditing)
  const [value, setValue] = useState(currentSlug)
  const [displaySlug, setDisplaySlug] = useState(currentSlug)
  const [availability, setAvailability] = useState<AvailabilityState>('idle')
  const [availabilityMessage, setAvailabilityMessage] = useState('')
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  function setEditing(next: boolean) {
    setEditingState(next)
    onEditingChange?.(next)
  }

  const [state, formAction, isPending] = useActionState<SlugFormState, FormData>(
    updateBusinessSlug,
    undefined
  )

  useEffect(() => {
    if (startEditing) setEditingState(true)
  }, [startEditing])

  // On success, update display slug and close editor
  useEffect(() => {
    if (state && 'success' in state) {
      setDisplaySlug(state.slug)
      setValue(state.slug)
      setEditing(false)
      setAvailability('idle')
    }
  }, [state])

  // Focus input when editing starts
  useEffect(() => {
    if (editing) {
      setValue(currentSlug)
      setAvailability('idle')
      setAvailabilityMessage('')
      setTimeout(() => inputRef.current?.focus(), 50)
    }
  }, [editing, currentSlug])

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    const raw = slugify(e.target.value)
    setValue(raw)

    if (debounceRef.current) clearTimeout(debounceRef.current)

    if (!raw || raw === currentSlug) {
      setAvailability('idle')
      setAvailabilityMessage('')
      return
    }

    if (raw.length < 3) {
      setAvailability('invalid')
      setAvailabilityMessage('Mínimo 3 caracteres.')
      return
    }

    setAvailability('checking')
    setAvailabilityMessage('')

    debounceRef.current = setTimeout(async () => {
      const result = await checkSlugAvailability(raw)
      if (result.error) {
        setAvailability('invalid')
        setAvailabilityMessage(result.error)
      } else if (result.available) {
        setAvailability('available')
        setAvailabilityMessage('Disponível!')
      } else {
        setAvailability('taken')
        setAvailabilityMessage('Este URL já está em uso.')
      }
    }, 500)
  }

  function handleCancel() {
    setValue(currentSlug)
    setEditing(false)
    setAvailability('idle')
    setAvailabilityMessage('')
    if (debounceRef.current) clearTimeout(debounceRef.current)
  }

  const canSave =
    !isPending &&
    value.length >= 3 &&
    (value === currentSlug || availability === 'available')

  const statusIcon =
    availability === 'checking' ? (
      <Loader2 className="w-3.5 h-3.5 animate-spin text-outline" />
    ) : availability === 'available' ? (
      <CheckCircle2 className="w-3.5 h-3.5 text-primary" />
    ) : availability === 'taken' || availability === 'invalid' ? (
      <XCircle className="w-3.5 h-3.5 text-error" />
    ) : null

  const embeddedShell =
    'border-0 bg-transparent shadow-none rounded-none px-4 py-3.5 sm:px-5 sm:py-4'
  const compactShell =
    'rounded-xl border border-outline-variant/40 bg-surface-container-lowest px-3 py-2 shadow-sm'

  if (compact && !editing) {
    return (
      <div
        className={[
          embedded ? embeddedShell : compactShell,
          'flex min-w-0 items-center gap-2',
          className,
        ].join(' ')}
      >
        {embedded ? (
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-bold uppercase tracking-wider text-outline">Link público</p>
            <div className="mt-1 flex min-w-0 items-center gap-2">
              <Link2 className="h-3.5 w-3.5 shrink-0 text-outline" aria-hidden />
              <span className="min-w-0 flex-1 truncate font-mono text-xs text-on-surface-variant">
                /<span className="font-semibold text-on-surface">{displaySlug}</span>
              </span>
            </div>
          </div>
        ) : (
          <>
            <Link2 className="h-3.5 w-3.5 shrink-0 text-outline" aria-hidden />
            <span className="min-w-0 flex-1 truncate text-xs font-mono text-on-surface-variant">
              /<span className="font-semibold text-on-surface">{displaySlug}</span>
            </span>
          </>
        )}
        <button
          type="button"
          onClick={() => setEditing(true)}
          className="inline-flex shrink-0 cursor-pointer items-center gap-1 self-end text-[11px] font-bold text-primary transition-colors hover:text-primary/80 sm:self-center"
        >
          <Pencil className="h-3 w-3" />
          <span className="hidden sm:inline">Editar</span>
        </button>
      </div>
    )
  }

  return (
    <div
      className={[
        embedded
          ? embeddedShell
          : compact
            ? compactShell + ' px-3 py-2.5'
            : 'rounded-3xl border border-outline-variant/50 bg-surface-container-lowest px-4 py-4 shadow-[0_8px_20px_rgba(0,80,97,0.07)] sm:px-5',
        className,
      ].join(' ')}
    >
      {!compact && (
      <div className="flex items-center justify-between mb-3">
        <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-outline flex items-center gap-1.5">
          <Link2 className="w-3.5 h-3.5" />
          URL pública
        </p>
        {!editing && (
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:text-primary/80 transition-colors"
          >
            <Pencil className="w-3 h-3" />
            Editar
          </button>
        )}
      </div>
      )}

      {!editing ? (
        <div className="bg-surface-container rounded-xl px-3 py-2">
          <span className="text-xs font-mono text-on-surface-variant truncate block">
            /<span className="text-on-surface font-semibold">{displaySlug}</span>
          </span>
        </div>
      ) : (
        <form action={formAction} className="space-y-3">
          <div>
            <div className="flex items-center rounded-xl overflow-hidden bg-surface-container-high ring-2 ring-primary focus-within:ring-primary/80 transition-all">
              <span className="pl-3 text-xs text-outline font-mono whitespace-nowrap shrink-0">
                /
              </span>
              <input
                ref={inputRef}
                name="slug"
                type="text"
                value={value}
                onChange={handleChange}
                placeholder="meu-negocio"
                maxLength={60}
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                className="flex-1 min-w-0 px-1 py-2.5 bg-transparent text-on-surface text-xs font-mono focus:outline-none"
              />
              {statusIcon && (
                <span className="pr-3 shrink-0">{statusIcon}</span>
              )}
            </div>

            {availabilityMessage && (
              <p
                className={`mt-1 text-[11px] ${
                  availability === 'available' ? 'text-primary' : 'text-error'
                }`}
              >
                {availabilityMessage}
              </p>
            )}
          </div>

          {state && 'error' in state && (
            <p className="text-[11px] text-error">{state.error}</p>
          )}

          <div className="flex gap-2">
            <button
              type="submit"
              disabled={!canSave}
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold bg-primary text-on-primary hover:bg-primary/90 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              {isPending ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Check className="w-3.5 h-3.5" />
              )}
              Salvar
            </button>
            <button
              type="button"
              onClick={handleCancel}
              className="inline-flex items-center justify-center gap-1 rounded-xl px-3 py-2 text-xs font-semibold text-on-surface-variant hover:bg-surface-container-highest/50 transition-colors"
            >
              <X className="w-3.5 h-3.5" />
              Cancelar
            </button>
          </div>

          {state && 'success' in state && (
            <div className="flex items-center gap-1.5 text-[11px] text-primary">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              URL atualizado com sucesso!
            </div>
          )}
        </form>
      )}
    </div>
  )
}
