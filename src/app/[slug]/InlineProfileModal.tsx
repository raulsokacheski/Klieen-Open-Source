'use client'

import { useActionState, useEffect, useRef, useState } from 'react'
import { updateUserProfile, type UserProfileState } from '@/lib/actions/auth'
import { X, Loader2, CheckCircle2 } from 'lucide-react'
import { formatBrazilPhoneInput } from '@/lib/phone/format-brazil-phone-input'
import { normalizePatientNameInput } from '@/lib/patients/normalize-patient-name'

export interface ProfileInitialData {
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

interface InlineProfileModalProps {
  initialData: ProfileInitialData
  onSaved: (name: string, phone: string) => void
  onClose: () => void
}

function formatCEP(value: string) {
  return value
    .replace(/\D/g, '')
    .slice(0, 8)
    .replace(/(\d{5})(\d{1,3})/, '$1-$2')
}

const fieldClass =
  'rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500 transition w-full'

export function InlineProfileModal({ initialData, onSaved, onClose }: InlineProfileModalProps) {
  const [state, formAction, isPending] = useActionState<UserProfileState, FormData>(
    updateUserProfile,
    undefined
  )

  const phoneRef = useRef<HTMLInputElement>(null)
  const cepRef   = useRef<HTMLInputElement>(null)

  // Track the name/phone the user typed so onSaved can use them
  const nameRef  = useRef<HTMLInputElement>(null)
  const phoneValRef = useRef(formatBrazilPhoneInput(initialData.phone))

  useEffect(() => {
    if (phoneRef.current) phoneRef.current.value = formatBrazilPhoneInput(initialData.phone)
    if (cepRef.current)   cepRef.current.value   = formatCEP(initialData.address_cep)
  }, [initialData])

  // After a successful save, extract saved name/phone and notify parent
  useEffect(() => {
    if (state && 'success' in state) {
      const name  = nameRef.current?.value.trim() ?? initialData.full_name
      const phone = phoneRef.current?.value ?? initialData.phone
      onSaved(name, phone)
    }
  }, [state])


  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/40 backdrop-blur-sm">
      <div className="bg-white rounded-t-3xl sm:rounded-3xl w-full sm:max-w-2xl max-h-[92dvh] flex flex-col shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-slate-100 shrink-0">
          <div>
            <h3 className="text-base font-bold text-slate-900">Completar perfil</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Salve seus dados para agilizar futuros agendamentos.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
            aria-label="Fechar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="overflow-y-auto flex-1 px-6 py-5 space-y-5">
          <form id="inline-profile-form" action={formAction} className="space-y-5">
            {/* ── Personal info ── */}
            <section className="bg-slate-50 rounded-2xl border border-slate-100 divide-y divide-slate-100">
              <div className="px-4 py-3">
                <h4 className="text-xs font-bold text-slate-600 uppercase tracking-wider">Dados Pessoais</h4>
              </div>

              <div className="px-4 py-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Full name */}
                <div className="sm:col-span-2 flex flex-col gap-1">
                  <label htmlFor="ip_full_name" className="text-xs font-semibold text-slate-600">Nome completo</label>
                  <input
                    ref={nameRef}
                    id="ip_full_name"
                    name="full_name"
                    type="text"
                    defaultValue={initialData.full_name}
                    autoComplete="name"
                    onChange={e => { e.target.value = normalizePatientNameInput(e.target.value) }}
                    className={`${fieldClass} uppercase`}
                    placeholder="Seu nome"
                  />
                </div>

                {/* E-mail (read-only) */}
                <div className="flex flex-col gap-1">
                  <label htmlFor="ip_email" className="text-xs font-semibold text-slate-600">E-mail</label>
                  <input
                    id="ip_email"
                    type="email"
                    value={initialData.email}
                    readOnly
                    className="rounded-xl border border-slate-200 bg-slate-100 px-3 py-2.5 text-sm text-slate-500 cursor-not-allowed w-full"
                  />
                  <p className="text-[10px] text-slate-400">Altere o e-mail em <span className="font-medium">Conta</span>.</p>
                </div>

                {/* Phone */}
                <div className="flex flex-col gap-1">
                  <label htmlFor="ip_phone" className="text-xs font-semibold text-slate-600">Telefone</label>
                  <input
                    id="ip_phone"
                    name="phone"
                    type="tel"
                    ref={phoneRef}
                    defaultValue={formatBrazilPhoneInput(initialData.phone)}
                    autoComplete="tel"
                    inputMode="numeric"
                    onChange={e => {
                      e.target.value = formatBrazilPhoneInput(e.target.value)
                      phoneValRef.current = e.target.value
                    }}
                    className={fieldClass}
                    placeholder="(11) 99999-9999"
                  />
                </div>

                {/* Birth date */}
                <div className="flex flex-col gap-1">
                  <label htmlFor="ip_birth_date" className="text-xs font-semibold text-slate-600">Data de nascimento</label>
                  <input
                    id="ip_birth_date"
                    name="birth_date"
                    type="date"
                    defaultValue={initialData.birth_date}
                    className={fieldClass}
                  />
                </div>
              </div>
            </section>

            {/* ── Address ── */}
            <section className="bg-slate-50 rounded-2xl border border-slate-100 divide-y divide-slate-100">
              <div className="px-4 py-3">
                <h4 className="text-xs font-bold text-slate-600 uppercase tracking-wider">Endereço</h4>
              </div>

              <div className="px-4 py-4 grid grid-cols-1 sm:grid-cols-6 gap-3">
                {/* CEP */}
                <div className="sm:col-span-2 flex flex-col gap-1">
                  <label htmlFor="ip_cep" className="text-xs font-semibold text-slate-600">CEP</label>
                  <input
                    id="ip_cep"
                    name="address_cep"
                    type="text"
                    ref={cepRef}
                    defaultValue={formatCEP(initialData.address_cep)}
                    inputMode="numeric"
                    onChange={e => { e.target.value = formatCEP(e.target.value) }}
                    className={fieldClass}
                    placeholder="00000-000"
                  />
                </div>

                {/* Logradouro */}
                <div className="sm:col-span-4 flex flex-col gap-1">
                  <label htmlFor="ip_logradouro" className="text-xs font-semibold text-slate-600">Logradouro</label>
                  <input
                    id="ip_logradouro"
                    name="address_logradouro"
                    type="text"
                    defaultValue={initialData.address_logradouro}
                    autoComplete="street-address"
                    className={fieldClass}
                    placeholder="Rua, Avenida..."
                  />
                </div>

                {/* Número */}
                <div className="sm:col-span-2 flex flex-col gap-1">
                  <label htmlFor="ip_numero" className="text-xs font-semibold text-slate-600">Número</label>
                  <input
                    id="ip_numero"
                    name="address_numero"
                    type="text"
                    defaultValue={initialData.address_numero}
                    className={fieldClass}
                    placeholder="123"
                  />
                </div>

                {/* Complemento */}
                <div className="sm:col-span-4 flex flex-col gap-1">
                  <label htmlFor="ip_complemento" className="text-xs font-semibold text-slate-600">Complemento</label>
                  <input
                    id="ip_complemento"
                    name="address_complemento"
                    type="text"
                    defaultValue={initialData.address_complemento}
                    className={fieldClass}
                    placeholder="Apto, sala... (opcional)"
                  />
                </div>

                {/* Bairro */}
                <div className="sm:col-span-3 flex flex-col gap-1">
                  <label htmlFor="ip_bairro" className="text-xs font-semibold text-slate-600">Bairro</label>
                  <input
                    id="ip_bairro"
                    name="address_bairro"
                    type="text"
                    defaultValue={initialData.address_bairro}
                    className={fieldClass}
                    placeholder="Bairro"
                  />
                </div>

                {/* Cidade */}
                <div className="sm:col-span-2 flex flex-col gap-1">
                  <label htmlFor="ip_cidade" className="text-xs font-semibold text-slate-600">Cidade</label>
                  <input
                    id="ip_cidade"
                    name="address_cidade"
                    type="text"
                    defaultValue={initialData.address_cidade}
                    autoComplete="address-level2"
                    className={fieldClass}
                    placeholder="Cidade"
                  />
                </div>

                {/* Estado */}
                <div className="sm:col-span-1 flex flex-col gap-1">
                  <label htmlFor="ip_estado" className="text-xs font-semibold text-slate-600">UF</label>
                  <input
                    id="ip_estado"
                    name="address_estado"
                    type="text"
                    maxLength={2}
                    defaultValue={initialData.address_estado}
                    autoComplete="address-level1"
                    className={fieldClass + ' uppercase'}
                    placeholder="SP"
                    onChange={e => { e.target.value = e.target.value.toUpperCase() }}
                  />
                </div>
              </div>
            </section>

            {/* Error feedback */}
            {state && 'error' in state && (
              <p className="text-sm text-red-600">{state.error}</p>
            )}
          </form>
        </div>

        {/* Footer actions */}
        <div className="px-6 py-4 border-t border-slate-100 flex items-center justify-end gap-3 shrink-0 bg-white rounded-b-3xl">
          <button
            type="button"
            onClick={onClose}
            className="text-sm font-medium text-slate-600 hover:text-slate-900 px-4 py-2.5 rounded-xl hover:bg-slate-100 transition-colors"
          >
            Cancelar
          </button>
          <button
            type="submit"
            form="inline-profile-form"
            disabled={isPending}
            className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 disabled:cursor-not-allowed text-white text-sm font-semibold px-5 py-2.5 rounded-xl transition-colors"
          >
            {isPending
              ? <><Loader2 className="w-4 h-4 animate-spin" /> Salvando…</>
              : <><CheckCircle2 className="w-4 h-4" /> Salvar e continuar</>
            }
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Embedded (inline) variant — same form, no modal overlay ──────────────────

interface EmbeddedProfileFormProps {
  initialData: ProfileInitialData
  onSaved: (name: string, phone: string) => void
}

export function EmbeddedProfileForm({ initialData, onSaved }: EmbeddedProfileFormProps) {
  const [state, formAction, isPending] = useActionState<UserProfileState, FormData>(
    updateUserProfile,
    undefined
  )

  const phoneRef = useRef<HTMLInputElement>(null)
  const nameRef  = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (phoneRef.current) phoneRef.current.value = formatBrazilPhoneInput(initialData.phone)
  }, [initialData])

  useEffect(() => {
    if (state && 'success' in state) {
      const name  = nameRef.current?.value.trim() ?? initialData.full_name
      const phone = phoneRef.current?.value ?? initialData.phone
      onSaved(name, phone)
    }
  }, [state])

  return (
    <form action={formAction} className="space-y-4">
      {/* ── Personal info ── */}
      <section className="bg-slate-50 rounded-2xl border border-slate-100 divide-y divide-slate-100">
        <div className="px-4 py-3">
          <h4 className="text-xs font-bold text-slate-600 uppercase tracking-wider">Dados Pessoais</h4>
        </div>

        <div className="px-4 py-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
          {/* Full name */}
          <div className="sm:col-span-2 flex flex-col gap-1">
            <label htmlFor="ep_full_name" className="text-xs font-semibold text-slate-600">Nome completo</label>
            <input
              ref={nameRef}
              id="ep_full_name"
              name="full_name"
              type="text"
              defaultValue={initialData.full_name}
              autoComplete="name"
              onChange={e => { e.target.value = normalizePatientNameInput(e.target.value) }}
              className={`${fieldClass} uppercase`}
              placeholder="Seu nome"
            />
          </div>

          {/* E-mail (read-only) */}
          <div className="flex flex-col gap-1">
            <label htmlFor="ep_email" className="text-xs font-semibold text-slate-600">E-mail</label>
            <input
              id="ep_email"
              type="email"
              value={initialData.email}
              readOnly
              className="rounded-xl border border-slate-200 bg-slate-100 px-3 py-2.5 text-sm text-slate-500 cursor-not-allowed w-full"
            />
            <p className="text-[10px] text-slate-400">Altere o e-mail em <span className="font-medium">Conta</span>.</p>
          </div>

          {/* Phone */}
          <div className="flex flex-col gap-1">
            <label htmlFor="ep_phone" className="text-xs font-semibold text-slate-600">Telefone</label>
            <input
              id="ep_phone"
              name="phone"
              type="tel"
              ref={phoneRef}
              defaultValue={formatBrazilPhoneInput(initialData.phone)}
              autoComplete="tel"
              inputMode="numeric"
              onChange={e => { e.target.value = formatBrazilPhoneInput(e.target.value) }}
              className={fieldClass}
              placeholder="(11) 99999-9999"
            />
          </div>

          {/* Birth date */}
          <div className="flex flex-col gap-1">
            <label htmlFor="ep_birth_date" className="text-xs font-semibold text-slate-600">Data de nascimento</label>
            <input
              id="ep_birth_date"
              name="birth_date"
              type="date"
              defaultValue={initialData.birth_date}
              className={fieldClass}
            />
          </div>
        </div>
      </section>

      <p className="text-xs text-slate-400 text-center px-2">
        Para atualizar seu endereço, acesse as <span className="font-medium text-slate-500">configurações da conta</span>.
      </p>

      {/* Error feedback */}
      {state && 'error' in state && (
        <p className="text-sm text-red-600">{state.error}</p>
      )}

      <button
        type="submit"
        disabled={isPending}
        className="w-full flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 disabled:cursor-not-allowed text-white font-bold py-3.5 rounded-2xl transition-colors"
      >
        {isPending
          ? <><Loader2 className="w-5 h-5 animate-spin" /> Salvando…</>
          : <><CheckCircle2 className="w-5 h-5" /> Salvar e continuar</>
        }
      </button>
    </form>
  )
}
