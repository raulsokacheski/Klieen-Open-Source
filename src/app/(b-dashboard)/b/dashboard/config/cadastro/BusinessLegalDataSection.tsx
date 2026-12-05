'use client'

import { useActionState, useRef, useState, type ChangeEvent } from 'react'
import { updateBusinessLegalData, lookupCEP, validateCNPJWithGov, type BusinessLegalFormState } from '@/lib/actions/business'
import { isValidCPFDigits } from '@/lib/validation/br-tax-id'
import { BrazilStateCityFields } from '@/components/BrazilStateCityFields'
import { TaxIdOwnershipDeclaration } from '@/components/business/TaxIdOwnershipDeclaration'
import { TaxIdDuplicateReviewPanel } from '@/components/business/TaxIdDuplicateReviewPanel'
import { FileText, Loader2, CheckCircle2, Lock, XCircle } from 'lucide-react'

const inputClass =
  'w-full min-h-11 px-3 py-2.5 rounded-xl border-0 bg-surface-container-high text-on-surface placeholder-outline focus:outline-none focus:ring-2 focus:ring-primary focus:bg-surface-container-lowest transition-all text-sm touch-manipulation'

const labelClass = 'mb-1.5 block text-xs font-semibold text-on-surface-variant uppercase tracking-wide'
const helpClass = 'mt-1 text-xs text-on-surface-variant dark:text-on-surface-variant'
const errClass = 'text-xs text-error'

function d(v: string) {
  return v.replace(/\D/g, '')
}

function formatCnpjInput(value: string) {
  const c = d(value).slice(0, 14)
  if (c.length <= 2) return c
  if (c.length <= 5) return `${c.slice(0, 2)}.${c.slice(2)}`
  if (c.length <= 8) return `${c.slice(0, 2)}.${c.slice(2, 5)}.${c.slice(5)}`
  if (c.length <= 12) return `${c.slice(0, 2)}.${c.slice(2, 5)}.${c.slice(5, 8)}/${c.slice(8)}`
  return `${c.slice(0, 2)}.${c.slice(2, 5)}.${c.slice(5, 8)}/${c.slice(8, 12)}-${c.slice(12)}`
}

function formatCpfInput(value: string) {
  const c = d(value).slice(0, 11)
  if (c.length <= 3) return c
  if (c.length <= 6) return `${c.slice(0, 3)}.${c.slice(3)}`
  if (c.length <= 9) return `${c.slice(0, 3)}.${c.slice(3, 6)}.${c.slice(6)}`
  return `${c.slice(0, 3)}.${c.slice(3, 6)}.${c.slice(6, 9)}-${c.slice(9)}`
}

function formatCepInput(value: string) {
  const c = d(value).slice(0, 8)
  if (c.length <= 5) return c
  return `${c.slice(0, 5)}-${c.slice(5)}`
}

type PersonKind = 'pj' | 'pf'

type Initial = {
  legal_person_type?: 'pf' | 'pj' | null
  cnpj: string | null
  street: string | null
  number: string | null
  complement: string | null
  neighborhood: string | null
  city: string | null
  state: string | null
  zip_code: string | null
}

function inferPersonKind(initial: Initial): PersonKind {
  if (initial.legal_person_type === 'pf') return 'pf'
  if (initial.legal_person_type === 'pj') return 'pj'
  const raw = (initial.cnpj ?? '').replace(/\D/g, '')
  if (raw.length === 11) return 'pf'
  return 'pj'
}

function initialTaxFormatted(initial: Initial): string {
  const raw = (initial.cnpj ?? '').replace(/\D/g, '')
  if (!raw) return ''
  const kind = inferPersonKind(initial)
  return kind === 'pf' ? formatCpfInput(raw) : formatCnpjInput(raw)
}

type Props = { initial: Initial; taxIdLocked: boolean; businessName: string }

type AsyncDocStatus = 'idle' | 'loading' | 'valid' | 'invalid'

export function BusinessLegalDataSection({ initial, taxIdLocked, businessName }: Props) {
  const [personKind, setPersonKind] = useState<PersonKind>(() => inferPersonKind(initial))
  const [cnpj, setCnpj] = useState(() => initialTaxFormatted(initial))
  const [docStatus, setDocStatus] = useState<AsyncDocStatus>('idle')
  const [docMsg, setDocMsg] = useState('')
  const docTimerRef = useRef<NodeJS.Timeout | null>(null)

  const [zip, setZip] = useState(() => {
    const z = initial.zip_code?.replace(/\D/g, '') ?? ''
    return z.length === 8 ? formatCepInput(z) : z
  })
  const [street, setStreet] = useState(initial.street ?? '')
  const [number, setNumber] = useState(initial.number ?? '')
  const [complement, setComplement] = useState(initial.complement ?? '')
  const [neighborhood, setNeighborhood] = useState(initial.neighborhood ?? '')
  const [city, setCity] = useState(initial.city ?? '')
  const [stateUf, setStateUf] = useState((initial.state ?? '').toUpperCase().slice(0, 2))
  const [cepBusy, setCepBusy] = useState(false)
  const [cepMsg, setCepMsg] = useState<string | null>(null)

  const [state, formAction, pending] = useActionState<BusinessLegalFormState, FormData>(
    updateBusinessLegalData,
    undefined,
  )

  function changePersonKind(kind: PersonKind) {
    if (kind === personKind) return
    setPersonKind(kind)
    setCnpj('')
    setDocStatus('idle')
    setDocMsg('')
    if (docTimerRef.current) {
      clearTimeout(docTimerRef.current)
      docTimerRef.current = null
    }
  }

  async function runCPFLocalCheck(raw: string) {
    if (raw.length !== 11) {
      setDocStatus('invalid')
      setDocMsg('CPF deve ter 11 dígitos.')
      return
    }
    if (isValidCPFDigits(raw)) {
      setDocStatus('valid')
      setDocMsg('CPF válido ✓')
    } else {
      setDocStatus('invalid')
      setDocMsg('CPF inválido (dígitos verificadores incorretos).')
    }
  }

  async function runCNPJLookup(raw: string) {
    if (raw.length !== 14) {
      setDocStatus('invalid')
      setDocMsg('CNPJ deve ter 14 dígitos.')
      return
    }
    setDocStatus('loading')
    setDocMsg('Consultando Receita Federal...')
    const result = await validateCNPJWithGov(raw)
    if (result.valid) {
      setDocStatus('valid')
      setDocMsg(result.message)
      if (result.data.street) setStreet(result.data.street)
      if (result.data.number) setNumber(result.data.number)
      if (result.data.complement) setComplement(result.data.complement)
      if (result.data.neighborhood) setNeighborhood(result.data.neighborhood)
      if (result.data.city) setCity(result.data.city)
      if (result.data.state) setStateUf(result.data.state)
      if (result.data.zipCode) {
        setZip(result.data.zipCode)
        setCepMsg(null)
      }
    } else {
      setDocStatus('invalid')
      setDocMsg(result.message)
    }
  }

  function handleTaxIdChange(value: string) {
    if (personKind === 'pj') {
      const formatted = formatCnpjInput(value)
      setCnpj(formatted)
      if (docTimerRef.current) clearTimeout(docTimerRef.current)
      const raw = d(formatted)
      if (raw.length < 14) {
        setDocStatus('idle')
        setDocMsg('')
        return
      }
      docTimerRef.current = setTimeout(() => void runCNPJLookup(raw), 800)
      return
    }

    const formatted = formatCpfInput(value)
    setCnpj(formatted)
    if (docTimerRef.current) clearTimeout(docTimerRef.current)
    const raw = d(formatted)
    if (raw.length < 11) {
      setDocStatus('idle')
      setDocMsg('')
      return
    }
    docTimerRef.current = setTimeout(() => void runCPFLocalCheck(raw), 400)
  }

  async function handleCepBlur() {
    const raw = d(zip)
    if (raw.length !== 8) {
      setCepMsg(null)
      return
    }
    setCepBusy(true)
    setCepMsg(null)
    const r = await lookupCEP(raw)
    if (r.found) {
      setStreet(r.data.street)
      if (r.data.complement) setComplement(r.data.complement)
      setNeighborhood(r.data.neighborhood)
      setCity(r.data.city)
      setStateUf(r.data.state)
      setCepMsg('Endereço preenchido a partir do CEP.')
    } else {
      setCepMsg(r.message)
    }
    setCepBusy(false)
  }

  return (
    <div className="rounded-3xl border border-outline-variant/50 bg-surface-container-lowest overflow-hidden shadow-[0_8px_20px_rgba(0,80,97,0.07)]">
      <div className="px-4 py-4 sm:px-6 border-b border-outline-variant/30 bg-surface-container-low/50 flex flex-col gap-3 sm:flex-row sm:items-center">
        <span className="flex items-center justify-center w-9 h-9 rounded-xl bg-tertiary/15 text-tertiary shrink-0 self-start sm:self-auto">
          <FileText className="w-4 h-4" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-bold text-on-surface leading-snug">
            Dados cadastrais (CPF/CNPJ e endereço)
          </h2>
          <p className="text-xs text-on-surface-variant mt-0.5 leading-relaxed">
            Nome e vitrine pública continuam em &quot;Página pública&quot;; aqui estão o documento do cadastro e o
            endereço legal. Telefone e demais contatos podem ser alterados em &quot;Página pública&quot; ou perfil.
          </p>
        </div>
      </div>

      <form action={formAction} className="p-4 sm:p-6 space-y-4">
        {!taxIdLocked ? <input type="hidden" name="legal_person_type" value={personKind} /> : null}
        {taxIdLocked && (
          <div className="rounded-xl border border-outline-variant/40 bg-surface-container-high/60 px-3 py-2.5 flex gap-2.5 text-sm text-on-surface">
            <Lock className="w-4 h-4 shrink-0 text-outline mt-0.5" aria-hidden />
            <p className="min-w-0 leading-relaxed">
              <span className="font-semibold text-on-surface">Documento fiscal bloqueado.</span>{' '}
              CPF/CNPJ e tipo de cadastro (pessoa física ou jurídica) não podem ser alterados após concluídos. Você pode
              atualizar apenas o endereço neste formulário.
            </p>
          </div>
        )}
        {state && 'duplicateTaxId' in state && state.duplicateTaxId && (
          <TaxIdDuplicateReviewPanel
            legalPersonType={state.legalPersonType}
            taxId={cnpj}
            businessName={businessName}
            context="legal_update"
          />
        )}
        {state && 'error' in state && (
          <div className="rounded-xl border border-error/30 bg-error-container/20 text-error text-sm px-3 py-2">
            {state.error}
          </div>
        )}
        {state && 'success' in state && state.success && (
          <div className="flex items-center gap-2 text-sm text-primary">
            <CheckCircle2 className="w-4 h-4" />
            Dados cadastrais salvos.
          </div>
        )}

        <div>
          <p className="mb-1.5 block text-xs font-semibold text-on-surface-variant">
            Tipo de cadastro
          </p>
          {taxIdLocked ? (
            <div className="min-h-11 flex items-center px-3 py-2.5 rounded-xl border border-outline-variant/40 bg-surface-container-high/80 text-sm text-on-surface">
              {personKind === 'pj' ? 'Pessoa jurídica (CNPJ)' : 'Pessoa física (CPF)'}
            </div>
          ) : (
            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap p-1 rounded-xl bg-surface-container-high border border-outline-variant/30">
              <button
                type="button"
                onClick={() => changePersonKind('pj')}
                className={`w-full sm:flex-1 sm:min-w-[140px] min-h-11 rounded-lg py-2.5 px-3 text-sm font-medium transition-colors touch-manipulation cursor-pointer ${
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
                className={`w-full sm:flex-1 sm:min-w-[140px] min-h-11 rounded-lg py-2.5 px-3 text-sm font-medium transition-colors touch-manipulation cursor-pointer ${
                  personKind === 'pf'
                    ? 'bg-primary text-on-primary shadow-sm'
                    : 'text-on-surface-variant hover:bg-surface-container-lowest/80'
                }`}
              >
                Pessoa física (CPF)
              </button>
            </div>
          )}
        </div>

        <div>
          <label className={labelClass} htmlFor="legal_cnpj">
            {personKind === 'pj' ? 'CNPJ' : 'CPF'}
          </label>
          {taxIdLocked ? (
            <div
              id="legal_cnpj"
              className={`${legalDocAsyncInputBaseClass} flex items-center gap-2 border-green-500/40 bg-surface-container-high/90`}
            >
              <span className="min-w-0 flex-1 tracking-wide">{cnpj || '—'}</span>
              <CheckCircle2 className="w-4 h-4 shrink-0 text-green-600" aria-hidden />
            </div>
          ) : (
            <LegalDocAsyncInput
              id="legal_cnpj"
              name="cnpj"
              placeholder={personKind === 'pj' ? '00.000.000/0000-00' : '000.000.000-00'}
              maxLength={personKind === 'pj' ? 18 : 14}
              value={cnpj}
              onChange={(e) => handleTaxIdChange(e.target.value)}
              status={docStatus}
              message={docMsg}
              onRetry={(raw) =>
                personKind === 'pj' ? void runCNPJLookup(raw) : void runCPFLocalCheck(raw)
              }
              minDigits={personKind === 'pj' ? 14 : 11}
              required
            />
          )}
        </div>

        <div>
          <label className={labelClass} htmlFor="legal_cep">
            CEP
          </label>
          <div className="flex items-center gap-2 min-w-0">
            <input
              id="legal_cep"
              name="zip_code"
              type="text"
              inputMode="numeric"
              className={`${inputClass} min-w-0 flex-1`}
              value={zip}
              onChange={(e) => setZip(formatCepInput(e.target.value))}
              onBlur={() => void handleCepBlur()}
            />
            {cepBusy && (
              <Loader2 className="w-4 h-4 shrink-0 animate-spin text-outline" aria-hidden />
            )}
          </div>
          {cepMsg && <p className={helpClass}>{cepMsg}</p>}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2">
            <label className={labelClass} htmlFor="legal_street">
              Logradouro
            </label>
            <input
              id="legal_street"
              name="street"
              type="text"
              required
              className={inputClass}
              value={street}
              onChange={(e) => setStreet(e.target.value)}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="legal_num">
              Número
            </label>
            <input
              id="legal_num"
              name="number"
              type="text"
              required
              className={inputClass}
              value={number}
              onChange={(e) => setNumber(e.target.value)}
            />
          </div>
        </div>

        <div>
          <label className={labelClass} htmlFor="legal_complemento">
            Complemento
          </label>
          <input
            id="legal_complemento"
            name="complement"
            type="text"
            className={inputClass}
            value={complement}
            onChange={(e) => setComplement(e.target.value)}
          />
        </div>

        <div>
          <label className={labelClass} htmlFor="legal_bairro">
            Bairro
          </label>
          <input
            id="legal_bairro"
            name="neighborhood"
            type="text"
            required
            className={inputClass}
            value={neighborhood}
            onChange={(e) => setNeighborhood(e.target.value)}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <BrazilStateCityFields
            listboxId="legal-municipio-listbox"
            nameState="state"
            nameCity="city"
            stateUf={stateUf}
            city={city}
            onStateUfChange={setStateUf}
            onCityChange={setCity}
            fieldClass={inputClass}
            labelClass={labelClass}
            errorTextClass={errClass}
            showDica
            suggestionListClass="absolute z-50 w-full top-full left-0 mt-1 max-h-48 overflow-y-auto rounded-xl border border-outline-variant/40 bg-surface-container-lowest shadow-ambient"
            suggestionItemClass="w-full text-left px-3 py-2 text-sm"
            suggestionItemHighlightClass="bg-primary/10"
            loaderIconClass="w-3 h-3 animate-spin"
          />
        </div>

        {!taxIdLocked ? <TaxIdOwnershipDeclaration personKind={personKind} id="legal_tax_declaration" /> : null}

        <button
          type="submit"
          disabled={pending}
          className="inline-flex w-full sm:w-auto min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-on-primary transition-opacity hover:opacity-90 disabled:opacity-60 touch-manipulation cursor-pointer"
        >
          {pending ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
          Salvar dados cadastrais
        </button>
      </form>
    </div>
  )
}

const legalDocAsyncInputBaseClass =
  'w-full min-h-11 px-3 py-2.5 rounded-xl border border-outline-variant bg-surface-container-high text-on-surface placeholder-outline focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition text-sm touch-manipulation'

function LegalDocAsyncInput({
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
  onChange: (e: ChangeEvent<HTMLInputElement>) => void
  status: AsyncDocStatus
  message: string
  onRetry?: (rawDigits: string) => void
  required?: boolean
  minDigits?: number
}) {
  const rawDigits = value.replace(/\D/g, '')
  const showVerify =
    Boolean(onRetry) &&
    Boolean(minDigits ? rawDigits.length === minDigits : rawDigits.length > 0) &&
    status !== 'loading'

  return (
    <div className="space-y-1.5">
      <div className="relative">
        <input
          id={id}
          name={name}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          placeholder={placeholder}
          maxLength={maxLength}
          value={value}
          onChange={onChange}
          required={required}
          className={`${legalDocAsyncInputBaseClass} pr-3 sm:pr-9 ${showVerify ? 'sm:pr-24' : ''} ${
            status === 'valid' ? 'border-green-500 focus:ring-green-500' : ''
          } ${status === 'invalid' ? 'border-red-400 focus:ring-red-400' : ''}`}
        />
        {/* Desktop: ícones e “Verificar” sobre o campo */}
        <div className="hidden sm:flex absolute right-2 top-1/2 -translate-y-1/2 items-center gap-1.5">
          {status === 'loading' && <Loader2 className="w-4 h-4 animate-spin text-primary" />}
          {status === 'valid' && <CheckCircle2 className="w-4 h-4 text-green-500" />}
          {status === 'invalid' && <XCircle className="w-4 h-4 text-red-400" />}
          {showVerify && onRetry && (
            <button
              type="button"
              onClick={() => onRetry(rawDigits)}
              className="text-xs font-semibold text-primary bg-primary/10 hover:bg-primary/20 px-2 py-1.5 min-h-9 rounded-lg transition-colors touch-manipulation cursor-pointer"
            >
              Verificar
            </button>
          )}
        </div>
      </div>
      {/* Mobile: status e ação fora do campo para não comprimir o CPF/CNPJ */}
      <div className="flex sm:hidden flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-h-9">
          {status === 'loading' && <Loader2 className="w-4 h-4 animate-spin text-primary" />}
          {status === 'valid' && <CheckCircle2 className="w-4 h-4 text-green-500" />}
          {status === 'invalid' && <XCircle className="w-4 h-4 text-red-400" />}
        </div>
        {showVerify && onRetry && (
          <button
            type="button"
            onClick={() => onRetry(rawDigits)}
            className="text-xs font-semibold text-primary bg-primary/10 hover:bg-primary/20 px-3 py-2 min-h-11 rounded-xl transition-colors touch-manipulation cursor-pointer shrink-0"
          >
            Verificar
          </button>
        )}
      </div>
      {(message || (status === 'invalid' && onRetry)) && (
        <div
          className={`flex flex-wrap items-center gap-x-2 gap-y-1 text-xs px-1 ${
            status === 'valid'
              ? 'text-green-600'
              : status === 'invalid'
                ? 'text-red-500'
                : 'text-blue-600'
          }`}
        >
          {message && <span className="min-w-0 flex-1">{message}</span>}
          {status === 'invalid' && onRetry && (
            <button
              type="button"
              onClick={() => onRetry(rawDigits)}
              className="ml-auto sm:ml-auto shrink-0 text-xs font-medium text-primary hover:underline touch-manipulation cursor-pointer min-h-11 sm:min-h-0 py-1 sm:py-0"
            >
              Tentar de novo
            </button>
          )}
        </div>
      )}
    </div>
  )
}
