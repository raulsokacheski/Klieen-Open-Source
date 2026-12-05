'use server'

import { randomBytes } from 'node:crypto'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { cookies } from 'next/headers'
import { createClient } from '@/lib/db-client/server'
import { getServerUser } from '@/lib/auth/server-user'
import { getCachedUserBusiness } from '@/lib/business/cached-user-business'
import { createAdminClient } from '@/lib/db-client/admin'
import { notifyAdminPlatformEvent } from '@/lib/notifications/admin-platform'
import { geocodeAddress } from '@/lib/geocode'
import { professionalOneLineLabel, normalizePracticeAreas } from '@/lib/professional-display'
import { normalizeLogoLayout } from '@/lib/logo-layout'
import { normalizeBrazilPhoneDigits } from '@/lib/phone/normalize-brazil-phone'
import {
  digitsOnly,
  isImmutableBrazilTaxRegistration,
  isValidCNPJDigits,
  isValidCPFDigits,
  parseLegalPersonType,
  type LegalPersonType,
} from '@/lib/validation/br-tax-id'
import { taxIdOwnershipDeclarationError } from '@/lib/validation/tax-id-ownership-declaration'
import { persistInitialLandingSettings } from '@/lib/landing-default-settings'
import { hasMinimumLocationSetupData } from '@/lib/initial-setup/location-setup'
import { parseBusinessAccountStatus } from '@/lib/business/account-status'
import {
  ACTIVE_BUSINESS_COOKIE,
  ACTIVE_BUSINESS_COOKIE_OPTIONS,
} from '@/lib/billing/prepare-plan-checkout'
import { SELECTED_PROFESSIONAL_COOKIE } from '@/lib/dashboard/selected-professional-filter'
import { resolveEffectivePlanBadge } from '@/lib/plans/resolve-user-plan'
import type { PlanSlug } from '@/lib/plans/types'

// ── Helpers ─────────────────────────────────────────────────────────────────-

function taxIdDigitsValidationError(personType: LegalPersonType, taxDigits: string): string | null {
  if (personType === 'pf') {
    if (!taxDigits) return 'CPF é obrigatório.'
    if (taxDigits.length !== 11) return 'CPF deve ter 11 dígitos.'
    if (!isValidCPFDigits(taxDigits)) return 'CPF inválido. Verifique os dígitos.'
    return null
  }
  if (!taxDigits) return 'CNPJ é obrigatório.'
  if (taxDigits.length !== 14) return 'CNPJ deve ter 14 dígitos.'
  if (!isValidCNPJDigits(taxDigits)) return 'CNPJ inválido. Verifique os dígitos.'
  return null
}

/** Slugify business name for the public booking URL */
function toSlug(name: string) {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .substring(0, 60)
}

// ── CNPJ Validation ──────────────────────────────────────────────────────────

export interface CNPJAutoFillData {
  name: string
  email: string
  phone: string
  street: string
  number: string
  complement: string
  neighborhood: string
  city: string
  state: string
  zipCode: string
}

export type CNPJValidationResult =
  | { valid: false; message: string }
  | { valid: true; message: string; data: CNPJAutoFillData }

/** Validate CNPJ against gov.br API via ReceitaWS and return auto-fill data */
export async function validateCNPJWithGov(rawCNPJ: string): Promise<CNPJValidationResult> {
  const cnpjDigits = digitsOnly(rawCNPJ)

  if (!cnpjDigits || cnpjDigits.length !== 14) {
    return { valid: false, message: 'CNPJ deve ter 14 dígitos.' }
  }

  if (!isValidCNPJDigits(cnpjDigits)) {
    return { valid: false, message: 'CNPJ inválido (dígitos verificadores incorretos).' }
  }

  try {
    const response = await fetch(`https://receitaws.com.br/v1/cnpj/${cnpjDigits}`, {
      method: 'GET',
      headers: { 'Accept': 'application/json' },
      signal: AbortSignal.timeout(8000),
    })

    if (!response.ok) {
      if (response.status === 404) {
        return { valid: false, message: 'CNPJ não encontrado na Receita Federal.' }
      }
      return { valid: false, message: 'Erro ao consultar CNPJ. Tente novamente.' }
    }

    const d = await response.json() as Record<string, unknown>

    if (d.status === 'ERROR') {
      return { valid: false, message: String(d.message || 'CNPJ inválido.') }
    }

    const situacao = String(d.situacao ?? '').toUpperCase()
    if (situacao && situacao !== 'ATIVA') {
      return { valid: false, message: `CNPJ com situação "${situacao}" na Receita Federal.` }
    }

    // Build auto-fill data from API response
    const rawCep = String(d.cep ?? '').replace(/\D/g, '')
    const autoFill: CNPJAutoFillData = {
      name: String(d.fantasia || d.nome || ''),
      email: String(d.email || '').toLowerCase(),
      phone: String(d.telefone || ''),
      street: String(d.logradouro || ''),
      number: String(d.numero || ''),
      complement: String(d.complemento || ''),
      neighborhood: String(d.bairro || ''),
      city: String(d.municipio || ''),
      state: String(d.uf || '').toUpperCase(),
      zipCode: rawCep.length === 8 ? `${rawCep.slice(0, 5)}-${rawCep.slice(5)}` : '',
    }

    return { valid: true, message: 'CNPJ válido ✓', data: autoFill }
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Erro desconhecido'
    return { valid: false, message: `Não foi possível validar o CNPJ (${msg}).` }
  }
}

// ── CEP Lookup ────────────────────────────────────────────────────────────────

export interface CEPData {
  street: string
  complement: string
  neighborhood: string
  city: string
  state: string
}

export type CEPLookupResult =
  | { found: false; message: string }
  | { found: true; data: CEPData }

/** Lookup address by CEP using ViaCEP (official Brazilian postal code API) */
export async function lookupCEP(rawCEP: string): Promise<CEPLookupResult> {
  const cepDigits = digitsOnly(rawCEP)

  if (cepDigits.length !== 8) {
    return { found: false, message: 'CEP deve ter 8 dígitos.' }
  }

  try {
    const response = await fetch(`https://viacep.com.br/ws/${cepDigits}/json/`, {
      method: 'GET',
      headers: { 'Accept': 'application/json' },
      signal: AbortSignal.timeout(5000),
    })

    if (!response.ok) {
      return { found: false, message: 'CEP não encontrado.' }
    }

    const d = await response.json() as Record<string, unknown>

    // ViaCEP returns { erro: "true" } (string) when CEP is not found
    if (d.erro) {
      return { found: false, message: 'CEP não encontrado nos Correios.' }
    }

    // Guard against empty responses
    const city = String(d.localidade || '').trim()
    const state = String(d.uf || '').trim().toUpperCase()
    if (!city || !state) {
      return { found: false, message: 'CEP sem dados cadastrais.' }
    }

    return {
      found: true,
      data: {
        street: String(d.logradouro || ''),
        complement: String(d.complemento || ''),
        neighborhood: String(d.bairro || ''),
        city,
        state,
      },
    }
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Erro desconhecido'
    return { found: false, message: `Não foi possível consultar o CEP (${msg}).` }
  }
}

// ── Action ───────────────────────────────────────────────────────────────────

export type DuplicateTaxIdFormState = {
  duplicateTaxId: true
  legalPersonType: LegalPersonType
}

export type BusinessFormState =
  | { error: string }
  | DuplicateTaxIdFormState
  | { success: true }
  | undefined

const MAX_PF_BUSINESSES_PER_CPF_PER_USER = 5

type TaxIdConflictResult =
  | { blocked: false }
  | { blocked: true; kind: 'other_account' }
  | { blocked: true; kind: 'same_account_pj' }
  | { blocked: true; kind: 'same_account_pf_limit' }

async function findTaxIdRegistrationConflict(
  taxDigits: string,
  currentUserId: string,
  legalPersonType: LegalPersonType,
  excludeBusinessId?: string,
): Promise<TaxIdConflictResult> {
  const admin = createAdminClient()

  let otherOwnerQuery = admin
    .from('businesses')
    .select('id')
    .eq('cnpj', taxDigits)
    .neq('user_id', currentUserId)
    .limit(1)

  if (excludeBusinessId) {
    otherOwnerQuery = otherOwnerQuery.neq('id', excludeBusinessId)
  }

  const { data: otherOwner } = await otherOwnerQuery.maybeSingle()
  if (otherOwner) {
    return { blocked: true, kind: 'other_account' }
  }

  if (legalPersonType === 'pj') {
    let ownPjQuery = admin
      .from('businesses')
      .select('id')
      .eq('cnpj', taxDigits)
      .eq('user_id', currentUserId)
      .eq('legal_person_type', 'pj')
      .limit(1)

    if (excludeBusinessId) {
      ownPjQuery = ownPjQuery.neq('id', excludeBusinessId)
    }

    const { data: ownPj } = await ownPjQuery.maybeSingle()
    if (ownPj) {
      return { blocked: true, kind: 'same_account_pj' }
    }
    return { blocked: false }
  }

  let ownPfCountQuery = admin
    .from('businesses')
    .select('id', { count: 'exact', head: true })
    .eq('cnpj', taxDigits)
    .eq('user_id', currentUserId)
    .eq('legal_person_type', 'pf')

  if (excludeBusinessId) {
    ownPfCountQuery = ownPfCountQuery.neq('id', excludeBusinessId)
  }

  const { count } = await ownPfCountQuery
  if ((count ?? 0) >= MAX_PF_BUSINESSES_PER_CPF_PER_USER) {
    return { blocked: true, kind: 'same_account_pf_limit' }
  }

  return { blocked: false }
}

function taxIdConflictError(conflict: Extract<TaxIdConflictResult, { blocked: true }>): string {
  switch (conflict.kind) {
    case 'same_account_pj':
      return 'Este CNPJ já está vinculado a outro negócio da sua conta.'
    case 'same_account_pf_limit':
      return `Você já atingiu o limite de ${MAX_PF_BUSINESSES_PER_CPF_PER_USER} negócios com este CPF nesta conta.`
    default:
      return 'Já existe um negócio registrado com este documento (CPF/CNPJ).'
  }
}

export async function saveBusiness(
  _prevState: BusinessFormState,
  formData: FormData
): Promise<BusinessFormState> {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) return { error: 'Sessão expirada. Faça login novamente.' }

  const name      = (formData.get('name') as string).trim()
  const cnpj      = ((formData.get('cnpj') as string | null) ?? '').trim()
  const legalPersonType = parseLegalPersonType(formData.get('legal_person_type') as string | null)
  const phone     = (formData.get('phone') as string).trim()
  const whatsapp  = (formData.get('whatsapp') as string | null) ?? ''
  const street    = ((formData.get('street') as string | null) ?? '').trim()
  const number    = ((formData.get('number') as string | null) ?? '').trim()
  const complement = (formData.get('complement') as string | null) ?? ''
  const neighborhood = ((formData.get('neighborhood') as string | null) ?? '').trim()
  const city      = (formData.get('city') as string).trim()
  const state     = (formData.get('state') as string).trim().toUpperCase()
  const zip_code  = ((formData.get('zip_code') as string | null) ?? '').trim()

  // ── Validation ──
  if (!name)         return { error: 'Nome do negócio é obrigatório.' }
  if (!phone)        return { error: 'Telefone é obrigatório.' }
  if (!street)       return { error: 'Logradouro é obrigatório.' }
  if (!number)       return { error: 'Número é obrigatório.' }
  if (!neighborhood) return { error: 'Bairro é obrigatório.' }
  if (!city)         return { error: 'Cidade é obrigatória.' }
  if (!state || state.length !== 2) return { error: 'UF inválida (use 2 letras, ex: SP).' }

  if (!legalPersonType) {
    return { error: 'Tipo de pessoa inválido. Selecione Pessoa física ou Pessoa jurídica.' }
  }

  const taxDigits = digitsOnly(cnpj)
  const taxErr = taxIdDigitsValidationError(legalPersonType, taxDigits)
  if (taxErr) return { error: taxErr }

  const declarationErr = taxIdOwnershipDeclarationError(formData)
  if (declarationErr) return { error: declarationErr }

  const taxConflict = await findTaxIdRegistrationConflict(taxDigits, user.id, legalPersonType)
  if (taxConflict.blocked) {
    if (taxConflict.kind === 'other_account') {
      return { duplicateTaxId: true, legalPersonType }
    }
    return { error: taxIdConflictError(taxConflict) }
  }

  const zipDigits = digitsOnly(zip_code)
  if (!zipDigits || zipDigits.length !== 8) return { error: 'CEP inválido.' }

  const phoneNorm = normalizeBrazilPhoneDigits(phone)
  if (!phoneNorm || phoneNorm.length < 12) return { error: 'Telefone inválido. Informe DDD e número com código do país (55) ou número local.' }
  const waNorm = whatsapp.trim() ? normalizeBrazilPhoneDigits(whatsapp) : ''
  if (whatsapp.trim() && !waNorm) return { error: 'WhatsApp inválido.' }

  // ── Geocode address ──
  const coords = await geocodeAddress({
    street,
    number,
    complement: complement.trim() || null,
    district: neighborhood,
    city,
    state,
    zip: zipDigits,
  })

  // ── Generate unique slug ──
  // Nome só com símbolos/emoji gera slug "" e quebra UNIQUE + URL pública; garantir raiz não vazia.
  let baseSlug = toSlug(name)
  if (!baseSlug) {
    baseSlug = `negocio-${randomBytes(4).toString('hex')}`
  }
  let slug = baseSlug
  {
    let counter = 2
    while (true) {
      const { data: existing } = await supabase
        .from('businesses')
        .select('id')
        .eq('slug', slug)
        .maybeSingle()
      if (!existing) break
      slug = `${baseSlug}-${counter}`
      counter++
      if (counter > 99) {
        slug = `${baseSlug}-${Date.now()}`
        break
      }
    }
  }

  const { data: newBusiness, error: dbError } = await supabase
    .from('businesses')
    .insert({
      user_id: user.id,
      name,
      legal_person_type: legalPersonType,
      cnpj: taxDigits,
      phone: phoneNorm,
      whatsapp: waNorm || null,
      email: null,
      street: street || null,
      number: number || null,
      complement: complement || null,
      neighborhood: neighborhood || null,
      city,
      state,
      zip_code: zipDigits,
      slug,
      latitude:  coords?.latitude  ?? null,
      longitude: coords?.longitude ?? null,
    })
    .select('id')
    .single()

  if (dbError) {
    if (process.env.NODE_ENV === 'development') {
      console.error('[saveBusiness] insert businesses failed:', dbError.code, dbError.message, dbError)
    }
    if (dbError.code === '42501') {
      return { error: 'Cadastro temporariamente indisponível. Tente novamente em instantes.' }
    }
    if (dbError.code === '23505') {
      const hint = `${dbError.message ?? ''} ${'details' in dbError ? String((dbError as { details?: string }).details ?? '') : ''}`
      if (/slug/i.test(hint)) {
        return {
          error:
            'Já existe um negócio com este link público (slug). Altere um pouco o nome do negócio e tente de novo.',
        }
      }
      const retryConflict = await findTaxIdRegistrationConflict(taxDigits, user.id, legalPersonType)
      if (retryConflict.blocked) {
        if (retryConflict.kind === 'other_account') {
          return { duplicateTaxId: true, legalPersonType }
        }
        return { error: taxIdConflictError(retryConflict) }
      }
      return { error: 'Não foi possível salvar os dados. Tente novamente.' }
    }
    return { error: 'Não foi possível salvar os dados. Tente novamente.' }
  }

  // Auto-create the default location from the business address
  const mainLocationRow = {
    business_id: newBusiness.id,
    name,
    phone: phoneNorm,
    address_street: street || null,
    address_number: number || null,
    address_complement: complement.trim() || null,
    address_district: neighborhood || null,
    address_zip: zipDigits || null,
    address_city: city || null,
    address_state: state || null,
    latitude: coords?.latitude ?? null,
    longitude: coords?.longitude ?? null,
    is_main: true,
    is_active: true,
  }
  await supabase.from('business_locations').insert({
    ...mainLocationRow,
    ...(hasMinimumLocationSetupData(mainLocationRow)
      ? { setup_completed_at: new Date().toISOString() }
      : {}),
  })

  const landingInit = await persistInitialLandingSettings(supabase, newBusiness.id)
  if (!landingInit) {
    console.warn('[registerBusiness] Falha ao inicializar LP vazia:', newBusiness.id)
  }

  const { applyPendingBetaPlanForUser } = await import('@/lib/beta/apply-plan')
  await applyPendingBetaPlanForUser(user.id, newBusiness.id)

  // Mark the account as a business account in the user profile
  await supabase
    .from('user_profiles')
    .upsert({ user_id: user.id, is_business_account: true }, { onConflict: 'user_id' })

  // Set this new business as the active one
  const cookieStore = await cookies()
  cookieStore.set('active_business_id', newBusiness.id, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 60 * 60 * 24 * 365,
    path: '/',
  })

  void notifyAdminPlatformEvent({
    type: 'business_created',
    entityId: newBusiness.id,
    summary: `${name} · /${slug}`,
    payload: { name, slug, city, state },
  })

  revalidatePath('/home', 'layout')
  // Fase 2: upsell em /planos?motivo=novo_negocio&businessId=...
  redirect(`/b/dashboard/configuracao-inicial?welcome=1&novo_negocio=${newBusiness.id}`)
}

// ── Read helpers ─────────────────────────────────────────────────────────────

export async function getUserBusiness() {
  return getCachedUserBusiness()
}

/** Negócio próprio por ID (somente leitura — não altera cookie). */
export async function getOwnedBusinessById(businessId: string) {
  const trimmed = businessId.trim()
  if (!trimmed) return null

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return null

  const { data } = await supabase
    .from('businesses')
    .select('*')
    .eq('id', trimmed)
    .eq('user_id', user.id)
    .maybeSingle()

  return data ?? null
}

export async function getUserBusinesses() {
  const user = await getServerUser()
  if (!user) return []

  const supabase = await createClient()

  const { data } = await supabase
    .from('businesses')
    .select(`
      id,
      name,
      slug,
      avatar_url,
      city,
      state,
      profession,
      practice_areas,
      specialty,
      account_status,
      business_subscriptions (
        expires_at,
        plan:subscription_plans (
          slug,
          name
        )
      )
    `)
    .eq('user_id', user.id)
    .order('created_at', { ascending: true })

  return (data ?? []).map((row) => {
    const { planSlug, planName } = resolveEffectivePlanBadge(row.business_subscriptions)
    const {
      business_subscriptions: _subscription,
      account_status,
      ...rest
    } = row as typeof row & {
      business_subscriptions?: unknown
      account_status?: unknown
    }

    return {
      ...rest,
      practice_areas: normalizePracticeAreas(row.practice_areas),
      specialty: professionalOneLineLabel(
        row.profession,
        normalizePracticeAreas(row.practice_areas),
        row.specialty,
      ),
      account_status: parseBusinessAccountStatus(account_status),
      planSlug: planSlug as PlanSlug,
      planName,
    }
  })
}

export type DiscoverBusiness = {
  id: string
  /** Uma chave por linha (explorar: um card por unidade = id|location_id). */
  list_key: string
  /** Unidade exibida no card; vazio se só sede. */
  location_id: string | null
  /** Nome cadastrado do negócio (sede). */
  name: string
  /** Título na descoberta: unidade ativa preferida, ou o nome do negócio. */
  display_name: string
  /** Cidade/UF mostrados no card: da unidade escolhida, ou da sede. */
  display_city: string
  display_state: string
  slug: string
  city: string
  state: string
  profession: string | null
  practice_areas: string[]
  /** Linha única derivada (compat / busca antiga). */
  specialty: string | null
  description: string | null
  avatar_url: string | null
  latitude: number | null
  longitude: number | null
}

type DiscoveryFilters = {
  query?: string
  profession?: string
  practice_area?: string
  city?: string
  state?: string
  limit?: number
  /** true (explorar): um item por unidade ativa; false (ex.: atalho de busca): um por negócio. */
  perLocation?: boolean
}

/** Remove caracteres que quebram o filtro ilike do PostgREST */
function sanitizeIlikeToken(raw: string): string | null {
  const t = raw.replace(/[%,]/g, ' ').trim()
  return t || null
}

async function businessIdsFromProfessionalsOr(
  supabase: Awaited<ReturnType<typeof createClient>>,
  orClause: string,
): Promise<string[]> {
  const { data } = await supabase
    .from('business_professionals')
    .select('business_id')
    .eq('is_active', true)
    .or(orClause)
  const ids = [...new Set((data ?? []).map((r) => r.business_id as string))]
  return ids.slice(0, 200)
}

/** Negócios cuja unidade (nome, endereço, telefone) contém o termo. */
async function businessIdsFromLocationSearch(
  supabase: Awaited<ReturnType<typeof createClient>>,
  orClause: string,
): Promise<string[]> {
  const { data } = await supabase
    .from('business_locations')
    .select('business_id')
    .eq('is_active', true)
    .or(orClause)
  const ids = [...new Set((data ?? []).map((r) => r.business_id as string))]
  return ids.slice(0, 200)
}

/** Negócios com unidade ativa cujo município/UF batem com os filtros de localização. */
async function businessIdsFromRegionLocations(
  supabase: Awaited<ReturnType<typeof createClient>>,
  cityForFilter: string,
  stateUf: string,
): Promise<string[]> {
  const c = cityForFilter
    ? (sanitizeIlikeToken(cityForFilter) ?? cityForFilter).replace(/[%*]/g, '').trim()
    : ''
  const st = (stateUf ?? '').trim().toUpperCase()
  if (!c && !st) return []
  let q = supabase.from('business_locations').select('business_id').eq('is_active', true)
  if (c) q = q.ilike('address_city', c)
  if (st) q = q.eq('address_state', st)
  const { data } = await q
  return [...new Set((data ?? []).map((r) => r.business_id as string))].slice(0, 500)
}

type DiscoverLocationRow = {
  id: string
  business_id: string
  name: string
  is_main: boolean | null
  address_city: string | null
  address_state: string | null
  latitude: number | null
  longitude: number | null
  address_street: string | null
  address_district: string | null
}

function addressMatchesDiscoverRegion(
  loc: { address_city: string | null; address_state: string | null },
  c: string,
  st: string,
): boolean {
  if (c) {
    const part = c.toLowerCase()
    const ac = (loc.address_city ?? '').toLowerCase()
    if (!ac.includes(part)) return false
  }
  if (st) {
    if ((loc.address_state ?? '').trim().toUpperCase() !== st) return false
  }
  return true
}

function sortLocsByMainThenName(locs: DiscoverLocationRow[]): DiscoverLocationRow[] {
  return [...locs].sort((a, b) => {
    const mainRank = (x: boolean | null) => (x ? 0 : 1)
    if (mainRank(!!a.is_main) !== mainRank(!!b.is_main)) {
      return mainRank(!!a.is_main) - mainRank(!!b.is_main)
    }
    return a.name.localeCompare(b.name, 'pt-BR')
  })
}

/**
 * Vários cards por unidade: subconjunto que ainda faz sentido com filtros, ou 1 (pick) como fallback.
 */
function locsToShowInDiscover(
  locs: DiscoverLocationRow[],
  ctx: { c: string; state: string; hasRegionFilter: boolean; querySafe: string | null },
  perLocation: boolean,
): DiscoverLocationRow[] {
  if (locs.length === 0) return []
  if (!perLocation) {
    const p = pickDiscoverLocation(locs, ctx)
    return p ? [p] : []
  }
  if (!ctx.hasRegionFilter && !ctx.querySafe) {
    return sortLocsByMainThenName(locs)
  }
  if (ctx.hasRegionFilter) {
    const m = locs.filter((l) => addressMatchesDiscoverRegion(l, ctx.c, ctx.state))
    if (m.length > 0) return sortLocsByMainThenName(m)
  }
  if (ctx.querySafe) {
    const q = ctx.querySafe.toLowerCase()
    const hit = (s: string | null | undefined) => (s ?? '').toLowerCase().includes(q)
    const m = locs.filter(
      (l) =>
        hit(l.name) ||
        hit(l.address_street) ||
        hit(l.address_district) ||
        hit(l.address_city) ||
        hit(l.address_state),
    )
    if (m.length > 0) return sortLocsByMainThenName(m)
  }
  const p = pickDiscoverLocation(locs, ctx)
  return p ? [p] : []
}

function applyDiscoverLocation(
  b: DiscoverBusiness,
  loc: DiscoverLocationRow,
  options: { listKey: string },
): DiscoverBusiness {
  const dCity = loc.address_city?.trim() || b.display_city
  const dState = (loc.address_state?.trim() || b.display_state).toUpperCase()
  const hasUnitCoords = loc.latitude != null && loc.longitude != null
  return {
    ...b,
    list_key: options.listKey,
    location_id: loc.id,
    display_name: loc.name,
    display_city: dCity,
    display_state: dState,
    latitude: hasUnitCoords ? loc.latitude : null,
    longitude: hasUnitCoords ? loc.longitude : null,
  }
}

function pickDiscoverLocation(
  locs: DiscoverLocationRow[],
  ctx: { c: string; state: string; hasRegionFilter: boolean; querySafe: string | null },
): DiscoverLocationRow | null {
  if (locs.length === 0) return null
  if (locs.length === 1) return locs[0]

  if (ctx.hasRegionFilter) {
    const m = locs.filter((l) => addressMatchesDiscoverRegion(l, ctx.c, ctx.state))
    if (m.length > 0) return m.find((l) => l.is_main) ?? m[0]
  }

  if (ctx.querySafe) {
    const q = ctx.querySafe.toLowerCase()
    const hit = (s: string | null | undefined) => (s ?? '').toLowerCase().includes(q)
    const m = locs.filter(
      (l) =>
        hit(l.name) ||
        hit(l.address_street) ||
        hit(l.address_district) ||
        hit(l.address_city) ||
        hit(l.address_state),
    )
    if (m.length > 0) return m.find((l) => l.is_main) ?? m[0]
  }

  return locs.find((l) => l.is_main) ?? locs[0]
}

function mapDiscoverRow(row: Record<string, unknown>): DiscoverBusiness {
  const practice_areas = normalizePracticeAreas(row.practice_areas)
  const profession = (row.profession as string | null) ?? null
  const name = row.name as string
  const city = (row.city as string | null) ?? ''
  const st = (row.state as string | null) ?? ''
  return {
    id: row.id as string,
    list_key: row.id as string,
    location_id: null,
    name,
    display_name: name,
    display_city: city,
    display_state: st,
    slug: row.slug as string,
    city,
    state: st,
    profession,
    practice_areas,
    specialty: professionalOneLineLabel(profession, practice_areas, (row.specialty as string | null) ?? null),
    description: (row.description as string | null) ?? null,
    avatar_url: (row.avatar_url as string | null) ?? null,
    latitude: (row.latitude as number | null) ?? null,
    longitude: (row.longitude as number | null) ?? null,
  }
}

async function enrichDiscoverWithUnitDisplay(
  supabase: Awaited<ReturnType<typeof createClient>>,
  rows: DiscoverBusiness[],
  ctx: { c: string; state: string; hasRegionFilter: boolean; querySafe: string | null; perLocation: boolean },
): Promise<DiscoverBusiness[]> {
  if (rows.length === 0) return rows
  const ids = rows.map((r) => r.id)
  const { data, error } = await supabase
    .from('business_locations')
    .select(
      'id, business_id, name, is_main, address_city, address_state, latitude, longitude, address_street, address_district',
    )
    .in('business_id', ids)
    .eq('is_active', true)
  if (error) return rows

  const byBiz = new Map<string, DiscoverLocationRow[]>()
  for (const raw of data ?? []) {
    const row = raw as unknown as DiscoverLocationRow
    const list = byBiz.get(row.business_id) ?? []
    list.push(row)
    byBiz.set(row.business_id, list)
  }

  const { perLocation } = ctx
  return rows.flatMap((b) => {
    const locs = byBiz.get(b.id) ?? []
    if (locs.length === 0) {
      return [{ ...b, list_key: b.id, location_id: null }]
    }
    if (!perLocation) {
      const picked = pickDiscoverLocation(locs, ctx)
      if (!picked) return [b]
      return [
        applyDiscoverLocation(b, picked, { listKey: b.id }),
      ]
    }
    const toShow = locsToShowInDiscover(locs, ctx, true)
    if (toShow.length === 0) {
      return [b]
    }
    return toShow.map((loc) => applyDiscoverLocation(b, loc, { listKey: `${b.id}|${loc.id}` }))
  })
}

export async function findDiscoverBusinesses(filters: DiscoveryFilters = {}): Promise<DiscoverBusiness[]> {
  const supabase = await createClient()

  const query = (filters.query ?? '').trim()
  const professionInput = (filters.profession ?? '').trim()
  const practiceAreaInput = (filters.practice_area ?? '').trim()
  const city = (filters.city ?? '').trim()
  const state = (filters.state ?? '').trim().toUpperCase()
  const limit = Math.min(Math.max(filters.limit ?? 30, 1), 80)
  const perLocation = filters.perLocation === true
  /** Vários negócios alvo antes de expandir em unidades, para ainda atingir o limite de cards. */
  const businessFetchLimit = perLocation ? Math.min(200, Math.max(limit * 4, 60)) : limit

  const c = city ? (sanitizeIlikeToken(city) ?? city).replace(/[%*]/g, '').trim() : ''
  const hasRegionFilter = !!(c || state)

  let db = supabase
    .from('businesses')
    .select(
      'id, name, slug, city, state, profession, practice_areas, specialty, description, avatar_url, latitude, longitude',
    )
    .eq('account_status', 'active')
    .not('slug', 'is', null)
    .order('created_at', { ascending: false })
    .limit(businessFetchLimit)

  // Sede (businesses.city/state) OU qualquer unidade ativa (business_locations) na região
  if (hasRegionFilter) {
    const locIds = await businessIdsFromRegionLocations(supabase, city, state)
    if (locIds.length > 0) {
      if (c && state) {
        db = db.or(`and(city.ilike.%${c}%,state.eq.${state}),id.in.(${locIds.join(',')})`)
      } else if (c) {
        db = db.or(`city.ilike.%${c}%,id.in.(${locIds.join(',')})`)
      } else {
        db = db.or(`state.eq.${state},id.in.(${locIds.join(',')})`)
      }
    } else {
      if (c && state) db = db.ilike('city', c).eq('state', state)
      else if (c) db = db.ilike('city', c)
      else if (state) db = db.eq('state', state)
    }
  }

  const querySafe = sanitizeIlikeToken(query)
  if (querySafe) {
    const profOr = `profession.ilike.%${querySafe}%,practice_areas_search.ilike.%${querySafe}%,specialty.ilike.%${querySafe}%`
    const profIds = await businessIdsFromProfessionalsOr(supabase, profOr)
    const locOr = [
      `name.ilike.%${querySafe}%`,
      `address_street.ilike.%${querySafe}%`,
      `address_number.ilike.%${querySafe}%`,
      `address_district.ilike.%${querySafe}%`,
      `address_city.ilike.%${querySafe}%`,
      `address_state.ilike.%${querySafe}%`,
      `address_zip.ilike.%${querySafe}%`,
      `phone.ilike.%${querySafe}%`,
    ].join(',')
    const locIds = await businessIdsFromLocationSearch(supabase, locOr)
    const orParts = [
      `name.ilike.%${querySafe}%`,
      `description.ilike.%${querySafe}%`,
      `specialty.ilike.%${querySafe}%`,
      `profession.ilike.%${querySafe}%`,
      `practice_areas_search.ilike.%${querySafe}%`,
      `city.ilike.%${querySafe}%`,
    ]
    if (profIds.length > 0) orParts.push(`id.in.(${profIds.join(',')})`)
    if (locIds.length > 0) orParts.push(`id.in.(${locIds.join(',')})`)
    db = db.or(orParts.join(','))
  }

  const professionSafe = sanitizeIlikeToken(professionInput)
  if (professionSafe) {
    const profIds = await businessIdsFromProfessionalsOr(
      supabase,
      `profession.ilike.%${professionSafe}%,specialty.ilike.%${professionSafe}%`,
    )
    const parts = [`profession.ilike.%${professionSafe}%`, `specialty.ilike.%${professionSafe}%`]
    if (profIds.length > 0) parts.push(`id.in.(${profIds.join(',')})`)
    db = db.or(parts.join(','))
  }

  const areaSafe = sanitizeIlikeToken(practiceAreaInput)
  if (areaSafe) {
    const profIds = await businessIdsFromProfessionalsOr(
      supabase,
      `practice_areas_search.ilike.%${areaSafe}%,specialty.ilike.%${areaSafe}%`,
    )
    const parts = [`practice_areas_search.ilike.%${areaSafe}%`, `specialty.ilike.%${areaSafe}%`]
    if (profIds.length > 0) parts.push(`id.in.(${profIds.join(',')})`)
    db = db.or(parts.join(','))
  }

  const { data, error } = await db
  if (error) return []

  const mapped = (data ?? []).map((row) => mapDiscoverRow(row as Record<string, unknown>))
  const expanded = await enrichDiscoverWithUnitDisplay(supabase, mapped, {
    c,
    state,
    hasRegionFilter,
    querySafe,
    perLocation,
  })
  return expanded.slice(0, limit)
}

async function activateBusinessForUser(businessId: string): Promise<boolean> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) redirect('/login')

  const { data } = await supabase
    .from('businesses')
    .select('id')
    .eq('id', businessId)
    .eq('user_id', user.id)
    .maybeSingle()

  if (!data) return false

  await setActiveBusinessCookie(businessId)
  return true
}

async function setActiveBusinessCookie(businessId: string): Promise<void> {
  const cookieStore = await cookies()
  cookieStore.set(ACTIVE_BUSINESS_COOKIE, businessId, ACTIVE_BUSINESS_COOKIE_OPTIONS)
}

/** Ativa o cookie do negócio se o usuário for dono (checkout / assinatura). */
export async function ensureOwnedBusinessActive(
  businessId: string,
): Promise<{ ok: true } | { error: string }> {
  const trimmed = businessId.trim()
  if (!trimmed) {
    return { error: 'Selecione um negócio para assinar.' }
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return { error: 'Faça login para concluir a assinatura.' }
  }

  const { data: owned } = await supabase
    .from('businesses')
    .select('id')
    .eq('id', trimmed)
    .eq('user_id', user.id)
    .maybeSingle()

  if (!owned) {
    return { error: 'Sem permissão para este negócio.' }
  }

  const cookieStore = await cookies()
  const activeId = cookieStore.get(ACTIVE_BUSINESS_COOKIE)?.value ?? null
  if (activeId !== trimmed) {
    await setActiveBusinessCookie(trimmed)
    revalidatePath('/', 'layout')
  }

  return { ok: true }
}

export async function switchBusiness(businessId: string): Promise<void> {
  if (await activateBusinessForUser(businessId)) {
    revalidatePath('/', 'layout')
    return
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return

  const { data: linked } = await supabase
    .from('business_professionals')
    .select('id')
    .eq('business_id', businessId)
    .eq('linked_user_id', user.id)
    .eq('is_active', true)
    .maybeSingle()

  if (linked) {
    await setActiveBusinessCookie(businessId)
    revalidatePath('/', 'layout')
  }
}

/** Troca o negócio ativo e abre o painel do primeiro profissional; sem profissional → configurações. */
export async function accessBusiness(businessId: string): Promise<void> {
  const activated = await activateBusinessForUser(businessId)
  if (!activated) return

  const supabase = await createClient()
  const { data: firstProfessional } = await supabase
    .from('business_professionals')
    .select('id')
    .eq('business_id', businessId)
    .eq('is_active', true)
    .is('deleted_at', null)
    .order('sort_order', { ascending: true })
    .order('name', { ascending: true })
    .limit(1)
    .maybeSingle()

  const cookieStore = await cookies()
  const selectedProfessionalId =
    firstProfessional && typeof firstProfessional.id === 'string' ? firstProfessional.id : null

  if (selectedProfessionalId) {
    cookieStore.set(SELECTED_PROFESSIONAL_COOKIE, selectedProfessionalId, {
      path: '/',
      maxAge: 60 * 60 * 24 * 365,
      sameSite: 'lax',
    })
  } else {
    cookieStore.delete(SELECTED_PROFESSIONAL_COOKIE)
  }

  revalidatePath('/', 'layout')
  redirect(selectedProfessionalId ? '/p/dashboard/home' : '/b/dashboard')
}

// ── Update public profile ─────────────────────────────────────────────────────

import {
  BUSINESS_ASSETS_BUCKET,
  removeReplacedMediaBestEffort,
} from '@/lib/storage/media-cleanup'

export type ProfileFormState = { error: string } | { success: true } | undefined

export async function updateBusinessProfile(
  _prevState: ProfileFormState,
  formData: FormData
): Promise<ProfileFormState> {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) return { error: 'Sessão expirada. Faça login novamente.' }

  const business = await getUserBusiness()
  if (!business) return { error: 'Negócio não encontrado.' }

  const name       = (formData.get('name') as string).trim()
  const phone      = (formData.get('phone') as string).trim()
  const whatsapp   = (formData.get('whatsapp') as string | null) ?? ''
  const profession = (formData.get('profession') as string | null)?.trim() ?? ''
  const practice_areas = formData
    .getAll('practice_areas')
    .map((v) => String(v).trim())
    .filter(Boolean)
  const uniqueAreas = [...new Set(practice_areas)]
  const description = (formData.get('description') as string | null) ?? ''
  const website    = (formData.get('website') as string | null) ?? ''
  const instagram  = (formData.get('instagram') as string | null) ?? ''
  const facebook   = (formData.get('facebook') as string | null) ?? ''
  const banner_url = (formData.get('banner_url') as string | null) ?? ''
  const avatar_url = (formData.get('avatar_url') as string | null) ?? ''

  if (!name) return { error: 'Nome é obrigatório.' }
  if (!phone) return { error: 'Telefone é obrigatório.' }

  const phoneNorm = normalizeBrazilPhoneDigits(phone)
  if (!phoneNorm || phoneNorm.length < 12) return { error: 'Telefone inválido. Informe DDD e número.' }
  const waNorm = whatsapp.trim() ? normalizeBrazilPhoneDigits(whatsapp) : ''
  if (whatsapp.trim() && !waNorm) return { error: 'WhatsApp inválido.' }

  // Fetch current image URLs before updating so we can clean up replaced ones.
  const { data: current } = await supabase
    .from('businesses')
    .select('avatar_url, banner_url')
    .eq('id', business.id)
    .single()

  const profilePatch: Record<string, unknown> = {
    name,
    phone: phoneNorm,
    whatsapp: waNorm || null,
    profession: profession || null,
    practice_areas: uniqueAreas,
    specialty: null,
    description: description || null,
    website: website || null,
    instagram: instagram.replace(/^@/, '') || null,
    facebook: facebook || null,
    banner_url: banner_url || null,
    avatar_url: avatar_url || null,
  }

  if (formData.has('avatar_layout')) {
    profilePatch.avatar_layout = normalizeLogoLayout(formData.get('avatar_layout'))
  }

  // E-mail de contato público: só atualiza quando o formulário inclui o campo (aba Geral).
  if (formData.has('email')) {
    const email = ((formData.get('email') as string | null) ?? '').trim()
    profilePatch.email = email || null
  }

  const { error: dbError } = await supabase
    .from('businesses')
    .update(profilePatch)
    .eq('id', business.id)
    .eq('user_id', user.id)

  if (dbError) return { error: 'Não foi possível salvar os dados. Tente novamente.' }

  // Keep main unit phone in sync with public profile
  await supabase
    .from('business_locations')
    .update({
      phone: phoneNorm,
    })
    .eq('business_id', business.id)
    .eq('is_main', true)

  if (current) {
    removeReplacedMediaBestEffort(BUSINESS_ASSETS_BUCKET, [
      { previous: current.avatar_url, next: avatar_url || null },
      { previous: current.banner_url, next: banner_url || null },
    ])
  }

  revalidatePath('/p/dashboard/config/profile')
  revalidatePath(`/${business.slug}`)
  revalidatePath(`/${business.slug}/schedule`)
  revalidatePath('/p/dashboard')
  revalidatePath('/b/dashboard/locations')
  revalidatePath('/b/dashboard/profile')
  revalidatePath('/home/explore')
  return { success: true }
}

// ── Legal / fiscal address (CNPJ + registered address) ──────────────────────

export type BusinessLegalFormState =
  | { error: string }
  | DuplicateTaxIdFormState
  | { success: true }
  | undefined

export async function updateBusinessLegalData(
  _prev: BusinessLegalFormState,
  formData: FormData,
): Promise<BusinessLegalFormState> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'Sessão expirada. Faça login novamente.' }

  const business = await getUserBusiness()
  if (!business) return { error: 'Negócio não encontrado.' }

  const cnpj = ((formData.get('cnpj') as string) ?? '').trim()
  const legalPersonTypeRaw = parseLegalPersonType(formData.get('legal_person_type') as string | null)
  const street = ((formData.get('street') as string) ?? '').trim()
  const number = ((formData.get('number') as string) ?? '').trim()
  const complement = (formData.get('complement') as string | null) ?? ''
  const neighborhood = ((formData.get('neighborhood') as string) ?? '').trim()
  const city = (formData.get('city') as string).trim()
  const state = (formData.get('state') as string).trim().toUpperCase()
  const zip_code = ((formData.get('zip_code') as string) ?? '').trim()

  if (!street) return { error: 'Logradouro é obrigatório.' }
  if (!number) return { error: 'Número é obrigatório.' }
  if (!neighborhood) return { error: 'Bairro é obrigatório.' }
  if (!city) return { error: 'Cidade é obrigatória.' }
  if (!state || state.length !== 2) return { error: 'UF inválida (use 2 letras, ex: SP).' }

  const taxLocked = isImmutableBrazilTaxRegistration(
    (business as { legal_person_type?: unknown }).legal_person_type,
    business.cnpj,
  )
  const storedDigits = digitsOnly(String(business.cnpj ?? ''))

  let legalPersonType: LegalPersonType
  let taxDigits: string

  if (taxLocked) {
    const resolvedLegalType =
      parseLegalPersonType((business as { legal_person_type?: string | null }).legal_person_type) ??
      (storedDigits.length === 11 ? 'pf' : storedDigits.length === 14 ? 'pj' : null)
    if (!resolvedLegalType) {
      return { error: 'Não foi possível validar o documento cadastrado. Contate o suporte.' }
    }
    legalPersonType = resolvedLegalType
    taxDigits = storedDigits
    const taxErrLocked = taxIdDigitsValidationError(legalPersonType, taxDigits)
    if (taxErrLocked) return { error: taxErrLocked }
  } else {
    if (!legalPersonTypeRaw) {
      return { error: 'Tipo de pessoa inválido. Selecione Pessoa física ou Pessoa jurídica.' }
    }
    legalPersonType = legalPersonTypeRaw
    taxDigits = digitsOnly(cnpj)
    const taxErr = taxIdDigitsValidationError(legalPersonType, taxDigits)
    if (taxErr) return { error: taxErr }

    const declarationErr = taxIdOwnershipDeclarationError(formData)
    if (declarationErr) return { error: declarationErr }
  }

  const zipDigits = digitsOnly(zip_code)
  if (!zipDigits || zipDigits.length !== 8) return { error: 'CEP inválido.' }

  const taxConflict = await findTaxIdRegistrationConflict(
    taxDigits,
    user.id,
    legalPersonType,
    business.id,
  )
  if (taxConflict.blocked) {
    if (taxConflict.kind === 'other_account') {
      return { duplicateTaxId: true, legalPersonType }
    }
    return { error: taxIdConflictError(taxConflict) }
  }

  const coords = await geocodeAddress({
    street,
    number,
    complement: complement.trim() || null,
    district: neighborhood,
    city,
    state,
    zip: zipDigits,
  })

  const { error: dbError } = await supabase
    .from('businesses')
    .update({
      legal_person_type: legalPersonType,
      cnpj: taxDigits,
      street,
      number,
      complement: complement || null,
      neighborhood,
      city,
      state,
      zip_code: zipDigits,
      latitude: coords?.latitude ?? null,
      longitude: coords?.longitude ?? null,
    })
    .eq('id', business.id)
    .eq('user_id', user.id)

  if (dbError) {
    if (dbError.code === '23505') {
      const retryConflict = await findTaxIdRegistrationConflict(
        taxDigits,
        user.id,
        legalPersonType,
        business.id,
      )
      if (retryConflict.blocked) {
        if (retryConflict.kind === 'other_account') {
          return { duplicateTaxId: true, legalPersonType }
        }
        return { error: taxIdConflictError(retryConflict) }
      }
    }
    return { error: 'Não foi possível salvar os dados. Tente novamente.' }
  }

  await supabase
    .from('business_locations')
    .update({
      address_street: street,
      address_number: number,
      address_district: neighborhood,
      address_zip: zipDigits,
      address_city: city,
      address_state: state,
      latitude: coords?.latitude ?? null,
      longitude: coords?.longitude ?? null,
    })
    .eq('business_id', business.id)
    .eq('is_main', true)

  revalidatePath('/b/dashboard/config/cadastro')
  revalidatePath('/b/dashboard/locations')
  revalidatePath('/home/explore')
  revalidatePath('/home', 'layout')
  return { success: true }
}

// ── Slug management ──────────────────────────────────────────────────────────

export type SlugFormState = { error: string } | { success: true; slug: string } | undefined

function isValidSlugFormat(slug: string): string | null {
  if (slug.length < 3) return 'Mínimo 3 caracteres.'
  if (slug.length > 60) return 'Máximo 60 caracteres.'
  if (!/^[a-z0-9]/.test(slug)) return 'Deve começar com letra ou número.'
  if (!/[a-z0-9]$/.test(slug)) return 'Deve terminar com letra ou número.'
  if (!/^[a-z0-9-]+$/.test(slug)) return 'Use apenas letras minúsculas, números e hifens.'
  if (/--/.test(slug)) return 'Hifens consecutivos não são permitidos.'
  return null
}

export async function checkSlugAvailability(
  slug: string
): Promise<{ available: boolean; error?: string }> {
  const trimmed = slug.trim().toLowerCase()
  if (!trimmed) return { available: false, error: 'URL obrigatório.' }

  const formatError = isValidSlugFormat(trimmed)
  if (formatError) return { available: false, error: formatError }

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { available: false, error: 'Sessão expirada.' }

  const business = await getUserBusiness()
  if (!business) return { available: false, error: 'Negócio não encontrado.' }

  if (trimmed === business.slug) return { available: true }

  const { data } = await supabase
    .from('businesses')
    .select('id')
    .eq('slug', trimmed)
    .maybeSingle()

  return { available: !data }
}

export async function updateBusinessSlug(
  _prevState: SlugFormState,
  formData: FormData
): Promise<SlugFormState> {
  const slug = ((formData.get('slug') as string) ?? '').trim().toLowerCase()

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Sessão expirada. Faça login novamente.' }

  const business = await getUserBusiness()
  if (!business) return { error: 'Negócio não encontrado.' }

  if (!slug) return { error: 'URL obrigatório.' }
  const formatError = isValidSlugFormat(slug)
  if (formatError) return { error: formatError }

  if (slug !== business.slug) {
    const { data: existing } = await supabase
      .from('businesses')
      .select('id')
      .eq('slug', slug)
      .maybeSingle()

    if (existing) return { error: 'Este URL já está em uso. Escolha um diferente.' }
  }

  const oldSlug = business.slug
  const { error: dbError } = await supabase
    .from('businesses')
    .update({ slug })
    .eq('id', business.id)
    .eq('user_id', user.id)

  if (dbError) return { error: 'Não foi possível salvar o URL. Tente novamente.' }

  revalidatePath('/b/dashboard/profile')
  revalidatePath(`/${oldSlug}`)
  revalidatePath(`/${slug}`)
  return { success: true, slug }
}

// ── Allow dependent scheduling toggle ────────────────────────────────────────

export async function setAllowDependentScheduling(enabled: boolean): Promise<{ error?: string }> {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'Sessão expirada.' }

  const business = await getUserBusiness()
  if (!business) return { error: 'Negócio não encontrado.' }

  const { error } = await supabase
    .from('businesses')
    .update({ allow_dependent_scheduling: enabled })
    .eq('id', business.id)
    .eq('user_id', user.id)

  if (error) return { error: 'Não foi possível concluir a operação. Tente novamente.' }

  revalidatePath('/p/dashboard/config/geral')
  return {}
}

// ── Block multiple active bookings toggle ─────────────────────────────────────

export async function setBlockMultipleActiveBookings(enabled: boolean): Promise<{ error?: string }> {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'Sessão expirada.' }

  const business = await getUserBusiness()
  if (!business) return { error: 'Negócio não encontrado.' }

  const { error } = await supabase
    .from('businesses')
    .update({ block_multiple_active_bookings: enabled })
    .eq('id', business.id)
    .eq('user_id', user.id)

  if (error) return { error: 'Não foi possível concluir a operação. Tente novamente.' }

  revalidatePath('/p/dashboard/config/geral')
  return {}
}

// ── Late tolerance minutes ────────────────────────────────────────────────────

export async function setLateTolerance(minutes: number): Promise<{ error?: string }> {
  const safe = Math.max(0, Math.min(120, Math.round(minutes)))

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Sessão expirada.' }

  const business = await getUserBusiness()
  if (!business) return { error: 'Negócio não encontrado.' }

  const { error } = await supabase
    .from('businesses')
    .update({ late_tolerance_minutes: safe })
    .eq('id', business.id)
    .eq('user_id', user.id)

  if (error) return { error: 'Não foi possível concluir a operação. Tente novamente.' }

  revalidatePath('/p/dashboard/config/geral')
  return {}
}

// ── Public page template ──────────────────────────────────────────────────────

export type PublicPageTemplate = 'agenda' | 'landing'

export async function setPublicPageTemplate(
  template: PublicPageTemplate,
): Promise<{ error?: string }> {
  if (template !== 'agenda' && template !== 'landing') {
    return { error: 'Template inválido.' }
  }

  const business = await getUserBusiness()
  if (!business) return { error: 'Negócio não encontrado.' }

  if (template === 'landing') {
    const { requireBusinessOwnerPlanFeature } = await import('@/lib/plans/plan-gates')
    const gate = await requireBusinessOwnerPlanFeature(business.id, 'landing_customization', 'update')
    if ('error' in gate) return { error: gate.error }
  }

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Sessão expirada.' }

  const { error } = await supabase
    .from('businesses')
    .update({ public_page_template: template })
    .eq('id', business.id)
    .eq('user_id', user.id)

  if (error) return { error: 'Não foi possível concluir a operação. Tente novamente.' }

  revalidatePath('/b/dashboard/profile')
  revalidatePath('/b/dashboard/config/publicpage')
  revalidatePath(`/${business.slug}`)
  return {}
}

// ── Delete current business ──────────────────────────────────────────────────

export async function deleteCurrentBusiness(): Promise<{ error?: string }> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Sessão expirada. Faça login novamente.' }

  const business = await getUserBusiness()
  if (!business) return { error: 'Nenhuma empresa ativa encontrada.' }

  const { error } = await supabase
    .from('businesses')
    .delete()
    .eq('id', business.id)
    .eq('user_id', user.id)

  if (error) return { error: 'Não foi possível concluir a operação. Tente novamente.' }

  // Clear the active_business_id cookie
  const cookieStore = await cookies()
  cookieStore.delete('active_business_id')

  revalidatePath('/', 'layout')
  redirect('/home')
}

// ── Delete auth account (all data) ───────────────────────────────────────────

export async function deleteAccount(): Promise<{ error?: string }> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Sessão expirada. Faça login novamente.' }

  const userId = user.id
  const userEmail = user.email

  // Sign out first so the session cookie is cleared before the user row is deleted
  await supabase.auth.signOut()

  const { clearUserProfessionalLinks } = await import('@/lib/account/clear-user-professional-links')
  await clearUserProfessionalLinks(userId, userEmail)

  // Delete the auth user via service role — cascades to businesses and all child data
  const admin = createAdminClient()
  const { error } = await admin.auth.admin.deleteUser(userId)
  if (error) return { error: 'Não foi possível concluir a operação. Tente novamente.' }

  redirect('/login')
}
