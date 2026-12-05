'use client'

import { useState, type ComponentProps } from 'react'
import { Loader2 } from 'lucide-react'
import { formatBrazilPhoneInput } from '@/lib/phone/format-brazil-phone-input'
import { normalizePatientNameInput } from '@/lib/patients/normalize-patient-name'

const inputClass =
  'w-full px-4 py-3 rounded-xl border border-outline-variant bg-surface-container-high text-on-surface placeholder-outline focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition text-sm'

function Field({
  label,
  id,
  hint,
  children,
}: {
  label: string
  id: string
  hint?: string
  children: React.ReactNode
}) {
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-semibold text-on-surface-variant mb-1.5">
        {label}
        {hint && <span className="text-slate-400 font-normal ml-1 text-xs">({hint})</span>}
      </label>
      {children}
    </div>
  )
}

type ServiceLike = { id: string; name: string; duration_min: number } | null
type ProfLike = { id: string; name: string } | null
type LocLike = { id: string; name: string } | null

export interface GuestBookingContactFormProps {
  businessId: string
  businessName: string
  formAction: NonNullable<ComponentProps<'form'>['action']>
  isPending: boolean
  selectedDate: string
  selectedTime: string | null
  selectedService: ServiceLike
  selectedLocation: LocLike
  selectedProfessional: ProfLike
  convenio: string
  onConvenioChange: (value: string) => void
  notes: string
  onNotesChange: (value: string) => void
}

export function GuestBookingContactForm({
  businessId,
  businessName,
  formAction,
  isPending,
  selectedDate,
  selectedTime,
  selectedService,
  selectedLocation,
  selectedProfessional,
  convenio,
  onConvenioChange,
  notes,
  onNotesChange,
}: GuestBookingContactFormProps) {
  const [patientName, setPatientName] = useState('')
  const [patientPhone, setPatientPhone] = useState('')
  const [patientEmail, setPatientEmail] = useState('')
  const [patientBirthDate, setPatientBirthDate] = useState('')
  const [patientCity, setPatientCity] = useState('')

  return (
    <form action={formAction} className="space-y-5">
      <input type="hidden" name="business_id" value={businessId} />
      <input type="hidden" name="preferred_date" value={selectedDate} />
      <input type="hidden" name="preferred_time" value={selectedTime ?? ''} />
      <input type="hidden" name="service_id" value={selectedService?.id ?? ''} />
      <input type="hidden" name="service_name" value={selectedService?.name ?? ''} />
      <input type="hidden" name="service_duration_min" value={selectedService?.duration_min ?? 30} />
      <input type="hidden" name="location_id" value={selectedLocation?.id ?? ''} />
      <input type="hidden" name="location_name" value={selectedLocation?.name ?? ''} />
      <input type="hidden" name="professional_id" value={selectedProfessional?.id ?? ''} />
      <input type="hidden" name="professional_name" value={selectedProfessional?.name ?? ''} />

      <Field label="Nome completo" id="guest-patient_name">
        <input
          id="guest-patient_name"
          name="patient_name"
          type="text"
          required
          autoComplete="name"
          value={patientName}
          onChange={e => setPatientName(normalizePatientNameInput(e.target.value))}
          placeholder="Seu nome completo"
          className={`${inputClass} uppercase`}
        />
      </Field>

      <Field label="Telefone / WhatsApp" id="guest-patient_phone">
        <input
          id="guest-patient_phone"
          name="patient_phone"
          type="tel"
          required
          autoComplete="tel"
          inputMode="numeric"
          value={patientPhone}
          onChange={e => setPatientPhone(formatBrazilPhoneInput(e.target.value))}
          placeholder="(00) 00000-0000"
          className={inputClass}
        />
      </Field>

      <Field label="E-mail" id="guest-patient_email" hint="opcional">
        <input
          id="guest-patient_email"
          name="patient_email"
          type="email"
          autoComplete="email"
          value={patientEmail}
          onChange={e => setPatientEmail(e.target.value)}
          placeholder="voce@email.com"
          className={inputClass}
        />
      </Field>

      <Field label="Data de nascimento" id="guest-patient_birth_date" hint="opcional">
        <input
          id="guest-patient_birth_date"
          name="patient_birth_date"
          type="date"
          value={patientBirthDate}
          onChange={e => setPatientBirthDate(e.target.value)}
          className={inputClass}
        />
      </Field>

      <Field label="Cidade" id="guest-patient_city" hint="opcional">
        <input
          id="guest-patient_city"
          name="patient_city"
          type="text"
          autoComplete="address-level2"
          value={patientCity}
          onChange={e => setPatientCity(e.target.value)}
          placeholder="São Paulo"
          className={inputClass}
        />
      </Field>

      <Field label="Convênio" id="guest-patient_convenio" hint="opcional">
        <input
          id="guest-patient_convenio"
          name="patient_convenio"
          type="text"
          autoComplete="off"
          value={convenio}
          onChange={e => onConvenioChange(e.target.value)}
          placeholder="Ex.: Unimed, particular..."
          maxLength={200}
          className={inputClass}
        />
        <p
          className={`text-xs mt-1 text-right ${convenio.length >= 200 ? 'text-red-500 font-semibold' : 'text-slate-400'}`}
        >
          {convenio.length}/200
        </p>
      </Field>

      <Field label="Mensagem" id="guest-notes" hint="opcional">
        <textarea
          id="guest-notes"
          name="notes"
          rows={3}
          placeholder="Ex: Primeira consulta, tenho dificuldade para enxergar de longe..."
          className={inputClass + ' resize-none'}
          maxLength={200}
          value={notes}
          onChange={e => onNotesChange(e.target.value)}
        />
        <p
          className={`text-xs mt-1 text-right ${notes.length >= 200 ? 'text-red-500 font-semibold' : 'text-slate-400'}`}
        >
          {notes.length}/200
        </p>
      </Field>

      <p className="text-xs text-center text-on-surface-variant/70 px-2">
        Ao solicitar o agendamento, você concorda em compartilhar seus dados pessoais (nome, telefone, e-mail, data
        de nascimento, cidade e convênio quando informados) com{' '}
        <span className="font-semibold text-on-surface-variant">{businessName}</span> para fins de contato e
        atendimento.
      </p>

      <button
        type="submit"
        disabled={isPending}
        className="w-full flex items-center justify-center gap-2 gradient-primary hover:brightness-110 disabled:opacity-60 disabled:cursor-not-allowed text-on-primary font-bold py-4 rounded-2xl transition-all text-base mt-1"
      >
        {isPending && <Loader2 className="w-5 h-5 animate-spin" />}
        {isPending ? 'Enviando...' : 'Solicitar agendamento'}
      </button>
    </form>
  )
}
