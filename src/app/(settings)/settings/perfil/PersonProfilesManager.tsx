'use client'

import { useActionState, useState, useEffect, useTransition } from 'react'
import { updateUserProfile, type UserProfileState } from '@/lib/actions/auth'
import {
  addPersonProfile,
  updatePersonProfile,
  deletePersonProfile,
  type UserPersonProfile,
  type PersonProfileState,
} from '@/lib/actions/user-person-profiles'
import { Users, Plus, Trash2, ChevronDown, CheckCircle2, Loader2, User } from 'lucide-react'
import { normalizePatientNameInput } from '@/lib/patients/normalize-patient-name'

// ── Types ─────────────────────────────────────────────────────────────────────

export interface SelfData {
  full_name: string
  email: string
  phone: string
  birth_date: string
  address_cep: string
  address_logradouro: string
  address_numero: string
  address_complemento: string
  address_bairro: string
  address_cidade: string
  address_estado: string
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function formatPhone(value: string) {
  let digits = value.replace(/\D/g, '')
  if (digits.startsWith('55') && digits.length > 11) digits = digits.slice(2)
  digits = digits.slice(0, 11)
  if (digits.length <= 10)
    return digits.replace(/(\d{2})(\d{4})(\d{0,4})/, '($1) $2-$3').trim().replace(/-$/, '')
  return digits.replace(/(\d{2})(\d{5})(\d{0,4})/, '($1) $2-$3').trim().replace(/-$/, '')
}

function formatCEP(value: string) {
  return value.replace(/\D/g, '').slice(0, 8).replace(/(\d{5})(\d{1,3})/, '$1-$2')
}

function getInitials(name: string) {
  return name.split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase() || '?'
}

const inputClass =
  'w-full min-w-0 rounded-xl bg-surface-container-high px-3 py-2.5 text-sm text-on-surface placeholder:text-outline focus:outline-none focus:ring-2 focus:ring-primary/40 transition'

// ── Shared form fields ────────────────────────────────────────────────────────

type FormDefaults = Partial<{
  full_name: string | null
  phone: string | null
  birth_date: string | null
  address_cep: string | null
  address_logradouro: string | null
  address_numero: string | null
  address_complemento: string | null
  address_bairro: string | null
  address_cidade: string | null
  address_estado: string | null
}>

function PersonFormFields({ defaults = {} }: { defaults?: FormDefaults }) {
  return (
    <>
      {/* Name + Phone + Birth date */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="sm:col-span-2 flex flex-col gap-1">
          <label className="text-xs font-semibold text-on-surface-variant">Nome completo *</label>
          <input
            name="full_name" type="text" required autoComplete="off"
            defaultValue={defaults.full_name ?? ''}
            placeholder="Ex: MARIA SILVA"
            onChange={e => { e.target.value = normalizePatientNameInput(e.target.value) }}
            className={`${inputClass} uppercase`}
          />
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-xs font-semibold text-on-surface-variant">Telefone</label>
          <input
            name="phone" type="tel" inputMode="numeric"
            defaultValue={formatPhone(defaults.phone ?? '')}
            placeholder="(11) 99999-9999"
            onChange={e => { e.target.value = formatPhone(e.target.value) }}
            className={inputClass}
          />
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-xs font-semibold text-on-surface-variant">Data de nascimento</label>
          <input
            name="birth_date" type="date"
            defaultValue={defaults.birth_date ?? ''}
            className={inputClass}
          />
        </div>
      </div>

      {/* Address */}
      <div className="grid grid-cols-1 sm:grid-cols-6 gap-3 mt-3">
        <div className="sm:col-span-2 flex flex-col gap-1">
          <label className="text-xs font-semibold text-on-surface-variant">CEP</label>
          <input
            name="address_cep" type="text" inputMode="numeric"
            defaultValue={formatCEP(defaults.address_cep ?? '')}
            placeholder="00000-000"
            onChange={e => { e.target.value = formatCEP(e.target.value) }}
            className={inputClass}
          />
        </div>
        <div className="sm:col-span-4 flex flex-col gap-1">
          <label className="text-xs font-semibold text-on-surface-variant">Logradouro</label>
          <input
            name="address_logradouro" type="text"
            defaultValue={defaults.address_logradouro ?? ''}
            placeholder="Rua, Avenida..."
            className={inputClass}
          />
        </div>
        <div className="sm:col-span-2 flex flex-col gap-1">
          <label className="text-xs font-semibold text-on-surface-variant">Número</label>
          <input
            name="address_numero" type="text"
            defaultValue={defaults.address_numero ?? ''}
            placeholder="123"
            className={inputClass}
          />
        </div>
        <div className="sm:col-span-4 flex flex-col gap-1">
          <label className="text-xs font-semibold text-on-surface-variant">Complemento</label>
          <input
            name="address_complemento" type="text"
            defaultValue={defaults.address_complemento ?? ''}
            placeholder="Apto, sala... (opcional)"
            className={inputClass}
          />
        </div>
        <div className="sm:col-span-3 flex flex-col gap-1">
          <label className="text-xs font-semibold text-on-surface-variant">Bairro</label>
          <input
            name="address_bairro" type="text"
            defaultValue={defaults.address_bairro ?? ''}
            placeholder="Bairro"
            className={inputClass}
          />
        </div>
        <div className="sm:col-span-2 flex flex-col gap-1">
          <label className="text-xs font-semibold text-on-surface-variant">Cidade</label>
          <input
            name="address_cidade" type="text"
            defaultValue={defaults.address_cidade ?? ''}
            placeholder="Cidade"
            className={inputClass}
          />
        </div>
        <div className="sm:col-span-1 flex flex-col gap-1">
          <label className="text-xs font-semibold text-on-surface-variant">UF</label>
          <input
            name="address_estado" type="text" maxLength={2}
            defaultValue={defaults.address_estado ?? ''}
            placeholder="SP"
            onChange={e => { e.target.value = e.target.value.toUpperCase() }}
            className={inputClass + ' uppercase'}
          />
        </div>
      </div>
    </>
  )
}

function FormActions({ onCancel, isPending }: { onCancel: () => void; isPending: boolean }) {
  return (
    <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
      <button
        type="button"
        onClick={onCancel}
        className="w-full cursor-pointer rounded-xl bg-surface-container-high px-4 py-2.5 text-xs font-semibold text-on-surface-variant transition-colors hover:bg-surface-container-highest sm:w-auto sm:py-2"
      >
        Cancelar
      </button>
      <button
        type="submit"
        disabled={isPending}
        className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl gradient-primary px-4 py-2.5 text-xs font-semibold text-on-primary transition-colors disabled:opacity-60 sm:w-auto sm:py-2"
      >
        {isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
        Salvar
      </button>
    </div>
  )
}

// ── SelfCard ──────────────────────────────────────────────────────────────────

function SelfCard({
  selfData,
  expanded,
  onToggle,
  onSaved,
}: {
  selfData: SelfData
  expanded: boolean
  onToggle: () => void
  onSaved: () => void
}) {
  const [state, formAction, isPending] = useActionState<UserProfileState, FormData>(
    updateUserProfile,
    undefined
  )

  useEffect(() => {
    if (state && 'success' in state) onSaved()
  }, [state]) // eslint-disable-line react-hooks/exhaustive-deps

  const displayName = selfData.full_name || selfData.email.split('@')[0]

  return (
    <div className="rounded-2xl border border-outline-variant bg-surface-container-lowest overflow-hidden">
      {/* Header */}
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full cursor-pointer items-center gap-2.5 px-4 py-3.5 text-left transition-colors hover:bg-surface-container-low/50 sm:gap-3 sm:px-5 sm:py-4"
      >
        <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center font-bold text-sm shrink-0 select-none">
          {selfData.full_name ? getInitials(selfData.full_name) : <User className="w-5 h-5" />}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm font-bold text-on-surface truncate">{displayName}</span>
            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-primary/10 text-primary shrink-0">Você</span>
          </div>
          {selfData.phone && (
            <p className="text-xs text-on-surface-variant mt-0.5">{formatPhone(selfData.phone)}</p>
          )}
        </div>
        <ChevronDown className={`w-4 h-4 text-outline-variant shrink-0 transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`} />
      </button>

      {/* Form */}
      {expanded && (
        <form action={formAction} className="space-y-3 border-t border-outline-variant/40 px-4 py-4 sm:px-5 sm:py-5">
          {/* E-mail read-only */}
          <div className="flex flex-col gap-1">
            <label className="text-xs font-semibold text-on-surface-variant">E-mail</label>
            <input
              type="email"
              value={selfData.email}
              readOnly
              className={inputClass + ' cursor-not-allowed text-on-surface-variant'}
            />
            <p className="text-[10px] text-outline">
              Altere o e-mail em <span className="font-medium">Conta.</span>
            </p>
          </div>

          <PersonFormFields defaults={selfData} />

          {state && 'error' in state && (
            <p className="text-xs text-error">{state.error}</p>
          )}

          <FormActions onCancel={onToggle} isPending={isPending} />
        </form>
      )}
    </div>
  )
}

// ── PersonCard ────────────────────────────────────────────────────────────────

function PersonCard({
  person,
  expanded,
  onToggle,
  onSaved,
}: {
  person: UserPersonProfile
  expanded: boolean
  onToggle: () => void
  onSaved: () => void
}) {
  const [state, formAction, isPending] = useActionState<PersonProfileState, FormData>(
    updatePersonProfile,
    undefined
  )
  const [isPendingDelete, startDelete] = useTransition()

  useEffect(() => {
    if (state && 'success' in state) onSaved()
  }, [state]) // eslint-disable-line react-hooks/exhaustive-deps

  function handleDelete(e: React.MouseEvent) {
    e.stopPropagation()
    startDelete(async () => {
      await deletePersonProfile(person.id)
    })
  }

  return (
    <div className="rounded-2xl border border-outline-variant bg-surface-container-lowest overflow-hidden">
      {/* Header */}
      <div
        className="flex cursor-pointer select-none items-center gap-2.5 px-4 py-3.5 transition-colors hover:bg-surface-container-low/50 sm:gap-3 sm:px-5 sm:py-4"
        onClick={onToggle}
      >
        <div className="w-10 h-10 rounded-xl bg-secondary/10 text-secondary flex items-center justify-center font-bold text-sm shrink-0 select-none">
          {getInitials(person.full_name)}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm font-bold text-on-surface truncate">{person.full_name}</span>
          </div>
          {person.phone && (
            <p className="text-xs text-on-surface-variant mt-0.5">{formatPhone(person.phone)}</p>
          )}
        </div>
        <button
          type="button"
          onClick={handleDelete}
          disabled={isPendingDelete}
          className="w-8 h-8 flex items-center justify-center rounded-xl text-on-surface-variant hover:bg-red-50 hover:text-red-500 transition-colors shrink-0 disabled:opacity-50 cursor-pointer"
          title="Remover"
        >
          {isPendingDelete
            ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
            : <Trash2 className="w-3.5 h-3.5" />
          }
        </button>
        <ChevronDown className={`w-4 h-4 text-outline-variant shrink-0 transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`} />
      </div>

      {/* Form */}
      {expanded && (
        <form action={formAction} className="space-y-3 border-t border-outline-variant/40 px-4 py-4 sm:px-5 sm:py-5">
          <input type="hidden" name="id" value={person.id} />

          <PersonFormFields defaults={person} />

          {state && 'error' in state && (
            <p className="text-xs text-error">{state.error}</p>
          )}

          <FormActions onCancel={onToggle} isPending={isPending} />
        </form>
      )}
    </div>
  )
}

// ── AddPersonCard ─────────────────────────────────────────────────────────────

function AddPersonCard({ onDone }: { onDone: () => void }) {
  const [state, formAction, isPending] = useActionState<PersonProfileState, FormData>(
    addPersonProfile,
    undefined
  )

  useEffect(() => {
    if (state && 'success' in state) onDone()
  }, [state]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="rounded-2xl border-2 border-dashed border-primary/30 bg-primary/5 overflow-hidden">
      <div className="flex items-center gap-2.5 border-b border-primary/20 px-4 py-3.5 sm:gap-3 sm:px-5 sm:py-4">
        <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
          <Users className="w-5 h-5" />
        </div>
        <p className="text-sm font-bold text-on-surface flex-1">Nova pessoa</p>
        <button
          type="button"
          onClick={onDone}
          className="w-8 h-8 flex items-center justify-center rounded-xl text-on-surface-variant hover:bg-surface-container-high transition-colors cursor-pointer text-lg leading-none"
          aria-label="Cancelar"
        >
          ×
        </button>
      </div>

      <form action={formAction} className="space-y-3 px-4 py-4 sm:px-5 sm:py-5">
        <PersonFormFields />

        {state && 'error' in state && (
          <p className="text-xs text-error">{state.error}</p>
        )}

        <FormActions onCancel={onDone} isPending={isPending} />
      </form>
    </div>
  )
}

// ── Main export ───────────────────────────────────────────────────────────────

interface PersonProfilesManagerProps {
  selfData: SelfData
  personProfiles: UserPersonProfile[]
}

export function PersonProfilesManager({ selfData, personProfiles }: PersonProfilesManagerProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null)

  function toggle(id: string) {
    setExpandedId(prev => prev === id ? null : id)
  }

  return (
    <section className="space-y-3">
      <div className="mb-1 flex flex-col gap-3 px-0.5 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h3 className="text-sm font-bold text-on-surface">Dados Pessoais</h3>
          <p className="mt-0.5 text-xs text-on-surface-variant">
            Clique em um perfil para editar. Adicione pessoas para agendar em nome delas.
          </p>
        </div>
        {expandedId !== '__new__' && (
          <button
            type="button"
            onClick={() => setExpandedId('__new__')}
            className="flex w-full shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-semibold text-primary transition-colors hover:bg-primary/10 sm:w-auto sm:py-2"
          >
            <Plus className="w-4 h-4" />
            Adicionar
          </button>
        )}
      </div>

      {/* Self */}
      <SelfCard
        selfData={selfData}
        expanded={expandedId === 'self'}
        onToggle={() => toggle('self')}
        onSaved={() => setExpandedId(null)}
      />

      {/* Other people */}
      {personProfiles.map(p => (
        <PersonCard
          key={p.id}
          person={p}
          expanded={expandedId === p.id}
          onToggle={() => toggle(p.id)}
          onSaved={() => setExpandedId(null)}
        />
      ))}

      {/* Add new person */}
      {expandedId === '__new__' && (
        <AddPersonCard onDone={() => setExpandedId(null)} />
      )}
    </section>
  )
}
