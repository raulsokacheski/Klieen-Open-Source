'use client'

import { useActionState, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  addPersonProfile,
  type PersonProfileState,
  type UserPersonProfile,
} from '@/lib/actions/user-person-profiles'
import { X, Loader2, CheckCircle2, Users } from 'lucide-react'
import { formatBrazilPhoneInput } from '@/lib/phone/format-brazil-phone-input'
import { normalizePatientNameInput } from '@/lib/patients/normalize-patient-name'

const inputClass =
  'w-full px-4 py-3 rounded-xl border border-outline-variant bg-surface-container-high text-on-surface placeholder-outline focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition text-sm'

interface AddPersonModalProps {
  onClose: () => void
  onAdded: (person: UserPersonProfile) => void
}

export function AddPersonModal({ onClose, onAdded }: AddPersonModalProps) {
  const router = useRouter()
  const [state, formAction, isPending] = useActionState<PersonProfileState, FormData>(
    addPersonProfile,
    undefined
  )
  const [phone, setPhone] = useState('')
  const successHandled = useRef(false)

  useEffect(() => {
    if (!state || !('success' in state) || !state.person || successHandled.current) return
    successHandled.current = true
    onAdded(state.person)
    router.refresh()
  }, [state, onAdded, router])

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/40 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-person-title"
      onClick={onClose}
    >
      <div
        className="bg-surface-container-lowest rounded-t-3xl sm:rounded-3xl w-full sm:max-w-lg max-h-[92dvh] flex flex-col shadow-2xl border border-outline-variant/30"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-outline-variant/40 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 id="add-person-title" className="text-base font-bold text-on-surface truncate">
                Nova pessoa
              </h3>
              <p className="text-xs text-on-surface-variant mt-0.5">
                Os dados ficam na sua conta; você pode complementar o endereço depois em Perfil.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 flex items-center justify-center rounded-xl text-on-surface-variant hover:bg-surface-container-high transition-colors shrink-0 cursor-pointer"
            aria-label="Fechar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto flex-1 px-5 py-5">
          <form action={formAction} className="space-y-4">
            <div>
              <label htmlFor="apm-full_name" className="block text-sm font-semibold text-on-surface-variant mb-1.5">
                Nome completo <span className="text-red-500">*</span>
              </label>
              <input
                id="apm-full_name"
                name="full_name"
                type="text"
                required
                autoComplete="name"
                placeholder="Ex: MARIA SILVA"
                onChange={e => { e.target.value = normalizePatientNameInput(e.target.value) }}
                className={`${inputClass} uppercase`}
              />
            </div>
            <div>
              <label htmlFor="apm-phone" className="block text-sm font-semibold text-on-surface-variant mb-1.5">
                Telefone <span className="text-slate-400 font-normal text-xs">(opcional)</span>
              </label>
              <input
                id="apm-phone"
                name="phone"
                type="tel"
                inputMode="numeric"
                autoComplete="tel"
                value={phone}
                onChange={e => setPhone(formatBrazilPhoneInput(e.target.value))}
                placeholder="(00) 00000-0000"
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="apm-birth_date" className="block text-sm font-semibold text-on-surface-variant mb-1.5">
                Data de nascimento <span className="text-slate-400 font-normal text-xs">(opcional)</span>
              </label>
              <input id="apm-birth_date" name="birth_date" type="date" className={inputClass} />
            </div>
            <div>
              <label htmlFor="apm-city" className="block text-sm font-semibold text-on-surface-variant mb-1.5">
                Cidade <span className="text-slate-400 font-normal text-xs">(opcional)</span>
              </label>
              <input
                id="apm-city"
                name="address_cidade"
                type="text"
                autoComplete="address-level2"
                placeholder="São Paulo"
                className={inputClass}
              />
            </div>

            {state && 'error' in state && (
              <p className="text-xs text-red-600 font-medium">{state.error}</p>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="text-sm font-semibold text-on-surface-variant bg-surface-container-high hover:bg-surface-container-highest px-4 py-2.5 rounded-xl transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isPending}
                className="flex items-center gap-2 gradient-primary disabled:opacity-60 text-on-primary text-sm font-semibold px-4 py-2.5 rounded-xl transition-colors cursor-pointer"
              >
                {isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                Salvar
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  )
}
