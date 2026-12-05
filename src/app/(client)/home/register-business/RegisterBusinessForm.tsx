'use client'

import { useActionState, useState, useRef } from 'react'
import {
  saveBusiness,
  type BusinessFormState,
  validateCNPJWithGov,
  lookupCEP,
} from '@/lib/actions/business'
import { isValidCPFDigits } from '@/lib/validation/br-tax-id'
import { TaxIdOwnershipDeclaration } from '@/components/business/TaxIdOwnershipDeclaration'
import { TaxIdDuplicateReviewPanel } from '@/components/business/TaxIdDuplicateReviewPanel'
import { Loader2, Building2, MapPin, Phone, CheckCircle2, XCircle } from 'lucide-react'

type PersonKind = 'pj' | 'pf'

interface PrefillData {
  name?: string | null
  phone?: string | null
  zip_code?: string | null
  street?: string | null
  number?: string | null
  complement?: string | null
  neighborhood?: string | null
  city?: string | null
  state?: string | null
}

function formatBrazilPhone(value: string) {
  let d = value.replace(/\D/g, '')
  if (d.startsWith('55') && d.length > 11) d = d.slice(2)
  d = d.slice(0, 11)
  if (d.length <= 2) return d.length ? `(${d}` : ''
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`
}

function formatCNPJ(value: string) {
  const d = value.replace(/\D/g, '').slice(0, 14)
  if (d.length <= 2) return d
  if (d.length <= 5) return `${d.slice(0, 2)}.${d.slice(2)}`
  if (d.length <= 8) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5)}`
  if (d.length <= 12) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8)}`
  return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`
}

function formatCPF(value: string) {
  const d = value.replace(/\D/g, '').slice(0, 11)
  if (d.length <= 3) return d
  if (d.length <= 6) return `${d.slice(0, 3)}.${d.slice(3)}`
  if (d.length <= 9) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}`
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`
}

function formatCEP(value: string) {
  const d = value.replace(/\D/g, '').slice(0, 8)
  if (d.length <= 5) return d
  return `${d.slice(0, 5)}-${d.slice(5)}`
}

const BR_STATES = [
  'AC','AL','AP','AM','BA','CE','DF','ES','GO','MA',
  'MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN',
  'RS','RO','RR','SC','SP','SE','TO',
]

type AsyncStatus = 'idle' | 'loading' | 'valid' | 'invalid'

export function RegisterBusinessForm({
  prefill,
  isOnboarding = false,
}: {
  prefill?: PrefillData | null
  isOnboarding?: boolean
}) {
  const [state, formAction, isPending] = useActionState<BusinessFormState, FormData>(
    saveBusiness,
    undefined
  )

  // ── Form field state ──
  const [personKind, setPersonKind] = useState<PersonKind>('pj')
  const [bizName, setBizName] = useState(prefill?.name ?? '')
  const [cnpj, setCnpj] = useState('')
  const [phone, setPhone] = useState(prefill?.phone ? formatBrazilPhone(prefill.phone) : '')
  const [whatsapp, setWhatsapp] = useState('')
  const [street, setStreet] = useState(prefill?.street ?? '')
  const [number, setNumber] = useState(prefill?.number ?? '')
  const [complement, setComplement] = useState(prefill?.complement ?? '')
  const [neighborhood, setNeighborhood] = useState(prefill?.neighborhood ?? '')
  const [zipCode, setZipCode] = useState(
    prefill?.zip_code ? formatCEP(prefill.zip_code) : ''
  )
  const [bizCity, setBizCity] = useState(prefill?.city ?? '')
  const [bizState, setBizState] = useState(prefill?.state ?? '')

  // ── Validation status ──
  const [cnpjStatus, setCnpjStatus] = useState<AsyncStatus>('idle')
  const [cnpjMsg, setCnpjMsg] = useState('')
  const [cepStatus, setCepStatus] = useState<AsyncStatus>('idle')
  const [cepMsg, setCepMsg] = useState('')

  const cnpjTimer = useRef<NodeJS.Timeout | null>(null)
  const cepTimer = useRef<NodeJS.Timeout | null>(null)

  // ── CNPJ lookup (shared by debounce + retry) ──
  const runCPFLocalCheck = async (raw: string) => {
    if (raw.length !== 11) {
      setCnpjStatus('invalid')
      setCnpjMsg('CPF deve ter 11 dígitos.')
      return
    }
    if (isValidCPFDigits(raw)) {
      setCnpjStatus('valid')
      setCnpjMsg('CPF válido ✓')
    } else {
      setCnpjStatus('invalid')
      setCnpjMsg('CPF inválido (dígitos verificadores incorretos).')
    }
  }

  const runCNPJLookup = async (raw: string) => {
    if (raw.length !== 14) {
      setCnpjStatus('invalid')
      setCnpjMsg('CNPJ deve ter 14 dígitos.')
      return
    }
    setCnpjStatus('loading')
    setCnpjMsg('Consultando Receita Federal...')
    const result = await validateCNPJWithGov(raw)
    if (result.valid) {
      setCnpjStatus('valid')
      setCnpjMsg(result.message)
      if (result.data.name)         setBizName(result.data.name)
      if (result.data.phone)        setPhone(formatBrazilPhone(result.data.phone))
      if (result.data.street)       setStreet(result.data.street)
      if (result.data.number)       setNumber(result.data.number)
      if (result.data.complement)   setComplement(result.data.complement)
      if (result.data.neighborhood) setNeighborhood(result.data.neighborhood)
      if (result.data.city)         setBizCity(result.data.city)
      if (result.data.state)        setBizState(result.data.state)
      if (result.data.zipCode) {
        setZipCode(result.data.zipCode)
        setCepStatus('valid')
        setCepMsg('')
      }
    } else {
      setCnpjStatus('invalid')
      setCnpjMsg(result.message)
    }
  }

  // ── CEP lookup (shared by debounce + retry) ──
  const runCEPLookup = async (raw: string) => {
    if (raw.length !== 8) {
      setCepStatus('invalid')
      setCepMsg('CEP deve ter 8 dígitos.')
      return
    }
    setCepStatus('loading')
    setCepMsg('Buscando endereço...')
    const result = await lookupCEP(raw)
    if (result.found) {
      setCepStatus('valid')
      setCepMsg('Endereço encontrado ✓')
      if (result.data.street)       setStreet(result.data.street)
      if (result.data.complement)   setComplement(result.data.complement)
      if (result.data.neighborhood) setNeighborhood(result.data.neighborhood)
      if (result.data.city)         setBizCity(result.data.city)
      if (result.data.state)        setBizState(result.data.state)
    } else {
      setCepStatus('invalid')
      setCepMsg(result.message)
    }
  }

  /** CNPJ ou CPF conforme tipo de pessoa */
  const handleTaxIdChange = (value: string) => {
    if (personKind === 'pj') {
      const formatted = formatCNPJ(value)
      setCnpj(formatted)
      if (cnpjTimer.current) clearTimeout(cnpjTimer.current)
      const raw = formatted.replace(/\D/g, '')
      if (raw.length < 14) {
        setCnpjStatus('idle')
        setCnpjMsg('')
        return
      }
      cnpjTimer.current = setTimeout(() => runCNPJLookup(raw), 800)
      return
    }

    const formatted = formatCPF(value)
    setCnpj(formatted)
    if (cnpjTimer.current) clearTimeout(cnpjTimer.current)
    const raw = formatted.replace(/\D/g, '')
    if (raw.length < 11) {
      setCnpjStatus('idle')
      setCnpjMsg('')
      return
    }
    cnpjTimer.current = setTimeout(() => void runCPFLocalCheck(raw), 400)
  }

  function changePersonKind(kind: PersonKind) {
    if (kind === personKind) return
    setPersonKind(kind)
    setCnpj('')
    setCnpjStatus('idle')
    setCnpjMsg('')
    if (cnpjTimer.current) {
      clearTimeout(cnpjTimer.current)
      cnpjTimer.current = null
    }
  }

  // ── CEP: lookup + auto-fill address on complete input ──
  const handleCEPChange = (value: string) => {
    const formatted = formatCEP(value)
    setZipCode(formatted)

    if (cepTimer.current) clearTimeout(cepTimer.current)

    const raw = formatted.replace(/\D/g, '')
    if (raw.length < 8) {
      setCepStatus('idle')
      setCepMsg('')
      return
    }

    cepTimer.current = setTimeout(() => runCEPLookup(raw), 600)
  }

  return (
    <div className="max-w-2xl mx-auto pb-6">
      <div className="mb-6">
        <h1 className="text-xl font-bold text-on-surface">
          {isOnboarding ? 'Complete o cadastro do seu negócio' : 'Cadastrar meu negócio'}
        </h1>
        <p className="text-on-surface-variant text-sm mt-1">
          {isOnboarding
            ? 'Escolha Pessoa física (CPF) ou Pessoa jurídica (CNPJ) e preencha os dados da clínica para acessar o painel.'
            : 'Preencha os dados da sua clínica ou consultório para acessar o painel profissional.'}
        </p>
      </div>

      {state && 'duplicateTaxId' in state && state.duplicateTaxId && (
        <TaxIdDuplicateReviewPanel
          legalPersonType={state.legalPersonType}
          taxId={cnpj}
          businessName={bizName}
          context="register"
        />
      )}

      {state && 'error' in state && (
        <div className="mb-5 p-3 rounded-xl bg-error-container/30 border border-error-container text-error text-sm">
          {state.error}
        </div>
      )}

      <form action={formAction} className="space-y-6">
        <input type="hidden" name="legal_person_type" value={personKind} />
        {/* ── Dados do negócio ── */}
        <section className="bg-surface-container-lowest rounded-2xl border border-outline-variant/40 shadow-ambient p-5 space-y-4">
          <div className="flex items-center gap-2 mb-1">
            <Building2 className="w-4 h-4 text-primary" />
            <h2 className="text-sm font-bold text-on-surface">Dados do negócio</h2>
          </div>

          <div>
            <p className="block text-sm font-medium text-on-surface-variant mb-2">Tipo de cadastro</p>
            <div className="flex flex-wrap gap-2 p-1 rounded-xl bg-surface-container-high border border-outline-variant/40">
              <button
                type="button"
                onClick={() => changePersonKind('pj')}
                className={`flex-1 min-w-[140px] rounded-lg py-2.5 px-3 text-sm font-medium transition-colors cursor-pointer ${
                  personKind === 'pj'
                    ? 'bg-primary text-on-primary shadow-sm'
                    : 'text-on-surface-variant hover:bg-surface-container-lowest/80'
                }`}
              >
                Pessoa jurídica (CNPJ)
              </button>
              <button
                type="button"
                onClick={() => changePersonKind('pf')}
                className={`flex-1 min-w-[140px] rounded-lg py-2.5 px-3 text-sm font-medium transition-colors cursor-pointer ${
                  personKind === 'pf'
                    ? 'bg-primary text-on-primary shadow-sm'
                    : 'text-on-surface-variant hover:bg-surface-container-lowest/80'
                }`}
              >
                Pessoa física (CPF)
              </button>
            </div>
          </div>

          <Field
            label={personKind === 'pj' ? 'CNPJ *' : 'CPF *'}
            id="cnpj"
            hint={personKind === 'pj' ? 'Preenchimento automático pela Receita Federal' : 'Validação dos dígitos verificadores'}
          >
            <AsyncInput
              id="cnpj"
              name="cnpj"
              placeholder={personKind === 'pj' ? '00.000.000/0000-00' : '000.000.000-00'}
              maxLength={personKind === 'pj' ? 18 : 14}
              value={cnpj}
              onChange={e => handleTaxIdChange(e.target.value)}
              status={cnpjStatus}
              message={cnpjMsg}
              onRetry={raw =>
                personKind === 'pj' ? runCNPJLookup(raw) : void runCPFLocalCheck(raw)
              }
              required
              minDigits={personKind === 'pj' ? 14 : 11}
            />
          </Field>

          <Field label="Nome da clínica / consultório *" id="name">
            <input
              id="name"
              name="name"
              type="text"
              required
              placeholder="Ex: Clínica VisionCare"
              value={bizName}
              onChange={e => setBizName(e.target.value)}
              className={inputClass}
            />
          </Field>

        </section>

        {/* ── Contato ── */}
        <section className="bg-surface-container-lowest rounded-2xl border border-outline-variant/40 shadow-ambient p-5 space-y-4">
          <div className="flex items-center gap-2 mb-1">
            <Phone className="w-4 h-4 text-primary" />
            <h2 className="text-sm font-bold text-on-surface">Contato</h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Telefone *" id="phone">
              <input
                id="phone"
                name="phone"
                type="tel"
                required
                placeholder="(11) 3000-0000"
                value={phone}
                onChange={e => setPhone(formatBrazilPhone(e.target.value))}
                className={inputClass}
              />
            </Field>

            <Field label="WhatsApp" id="whatsapp">
              <input
                id="whatsapp"
                name="whatsapp"
                type="tel"
                placeholder="(11) 99999-9999"
                value={whatsapp}
                onChange={e => setWhatsapp(formatBrazilPhone(e.target.value))}
                className={inputClass}
              />
            </Field>
          </div>
        </section>

        {/* ── Endereço ── */}
        <section className="bg-surface-container-lowest rounded-2xl border border-outline-variant/40 shadow-ambient p-5 space-y-4">
          <div className="flex items-center gap-2 mb-1">
            <MapPin className="w-4 h-4 text-primary" />
            <h2 className="text-sm font-bold text-on-surface">Endereço</h2>
          </div>

          {/* CEP first — drives auto-fill */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-1">
              <Field label="CEP *" id="zip_code" hint="Auto-preenchimento">
                <AsyncInput
                  id="zip_code"
                  name="zip_code"
                  placeholder="00000-000"
                  maxLength={9}
                  value={zipCode}
                  onChange={e => handleCEPChange(e.target.value)}
                  status={cepStatus}
                  message={cepMsg}
                  onRetry={(raw) => runCEPLookup(raw)}
                  required
                  minDigits={8}
                />
              </Field>
            </div>

            <div className="sm:col-span-2">
              <Field label="Logradouro *" id="street">
                <input
                  id="street"
                  name="street"
                  type="text"
                  required
                  placeholder="Rua, Avenida..."
                  value={street}
                  onChange={e => setStreet(e.target.value)}
                  className={inputClass}
                />
              </Field>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Field label="Número *" id="number">
              <input
                id="number"
                name="number"
                type="text"
                required
                placeholder="123"
                value={number}
                onChange={e => setNumber(e.target.value)}
                className={inputClass}
              />
            </Field>
            <div className="sm:col-span-2">
              <Field label="Complemento" id="complement">
                <input
                  id="complement"
                  name="complement"
                  type="text"
                  placeholder="Sala 5, Apto..."
                  value={complement}
                  onChange={e => setComplement(e.target.value)}
                  className={inputClass}
                />
              </Field>
            </div>
          </div>

          <Field label="Bairro *" id="neighborhood">
            <input
              id="neighborhood"
              name="neighborhood"
              type="text"
              required
              placeholder="Centro"
              value={neighborhood}
              onChange={e => setNeighborhood(e.target.value)}
              className={inputClass}
            />
          </Field>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <Field label="Cidade *" id="city">
                <input
                  id="city"
                  name="city"
                  type="text"
                  required
                  placeholder="São Paulo"
                  value={bizCity}
                  onChange={e => setBizCity(e.target.value)}
                  className={inputClass}
                />
              </Field>
            </div>
            <Field label="UF *" id="state">
              <select
                id="state"
                name="state"
                required
                value={bizState}
                onChange={e => setBizState(e.target.value)}
                className={inputClass}
              >
                <option value="" disabled>UF</option>
                {BR_STATES.map(s => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </Field>
          </div>
        </section>

        <TaxIdOwnershipDeclaration personKind={personKind} />

        <button
          type="submit"
          disabled={isPending}
          className="gradient-primary flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold text-on-primary shadow-lg shadow-primary/10 transition-all hover:brightness-105 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isPending && <Loader2 className="w-4 h-4 animate-spin" />}
          {isPending ? 'Salvando...' : 'Cadastrar negócio e ir para o painel'}
        </button>
      </form>
    </div>
  )
}

// ── Helpers ───────────────────────────────────────────────────────────────────

const inputClass =
  'w-full px-3 py-2.5 rounded-xl border border-outline-variant bg-surface-container-high text-on-surface placeholder-outline focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition text-sm'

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
      <label htmlFor={id} className="block text-sm font-medium text-on-surface-variant mb-1.5">
        {label}
        {hint && <span className="text-outline font-normal ml-1">({hint})</span>}
      </label>
      {children}
    </div>
  )
}

/** Reusable input with async status indicator (spinner / check / x), feedback message, and optional retry button */
function AsyncInput({
  id,
  name,
  placeholder,
  maxLength,
  value,
  onChange,
  status,
  message,
  onRetry,
  required,
  minDigits,
}: {
  id: string
  name: string
  placeholder?: string
  maxLength?: number
  value: string
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void
  status: 'idle' | 'loading' | 'valid' | 'invalid'
  message: string
  onRetry?: (rawDigits: string) => void
  required?: boolean
  minDigits?: number
}) {
  const rawDigits = value.replace(/\D/g, '')
  const showVerify = onRetry && (minDigits ? rawDigits.length === minDigits : rawDigits.length > 0) && status !== 'loading'

  return (
    <div className="space-y-1.5">
      <div className="relative">
        <input
          id={id}
          name={name}
          type="text"
          placeholder={placeholder}
          maxLength={maxLength}
          value={value}
          onChange={onChange}
          required={required}
          className={`${inputClass} ${showVerify ? 'pr-24' : 'pr-9'} ${
            status === 'valid' ? 'border-green-500 focus:ring-green-500' : ''
          } ${
            status === 'invalid' ? 'border-red-400 focus:ring-red-400' : ''
          }`}
        />
        <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
          {status === 'loading' && <Loader2 className="w-4 h-4 animate-spin text-primary" />}
          {status === 'valid' && <CheckCircle2 className="w-4 h-4 text-green-500" />}
          {status === 'invalid' && <XCircle className="w-4 h-4 text-red-400" />}
          {showVerify && (
            <button
              type="button"
              onClick={() => onRetry!(rawDigits)}
              className="text-xs font-semibold text-primary bg-primary/10 hover:bg-primary/20 px-2 py-1 rounded-lg transition-colors cursor-pointer"
            >
              Verificar
            </button>
          )}
        </div>
      </div>
      {(message || (status === 'invalid' && onRetry)) && (
        <div className={`flex items-center gap-2 text-xs px-1 ${
          status === 'valid' ? 'text-green-600' :
          status === 'invalid' ? 'text-red-500' :
          'text-blue-600'
        }`}>
          {message && <span>{message}</span>}
          {status === 'invalid' && (
            <button
              type="button"
              onClick={() => onRetry!(rawDigits)}
              className="ml-auto shrink-0 text-xs font-medium text-primary hover:underline cursor-pointer"
            >
              Tentar de novo
            </button>
          )}
        </div>
      )}
    </div>
  )
}
