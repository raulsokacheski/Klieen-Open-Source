import { createClient } from '@/lib/db-client/server'
import { findDiscoverBusinesses, getUserBusiness } from '@/lib/actions/business'
import { Search } from 'lucide-react'
import { ExploreResultsClient } from './ExploreResultsClient'
import { ExploreProfessionFilter, ExplorePracticeAreaFilter } from './ExploreCredentialsFields'
import { ExploreLocationFields } from './ExploreLocationFields'

type Props = {
  searchParams: Promise<{
    q?: string
    profession?: string
    practice_area?: string
    city?: string
    state?: string
  }>
}

export default async function ExploreBusinessesPage({ searchParams }: Props) {
  const sp = await searchParams
  const firstParam = (v: string | string[] | undefined) => {
    if (v == null) return ''
    return Array.isArray(v) ? (v[0] ?? '') : v
  }
  const q = (firstParam(sp.q) ?? '').trim()
  const profession = (firstParam(sp.profession) ?? '').trim()
  const practiceArea = (firstParam(sp.practice_area) ?? '').trim()
  const stateFromUrl = sp.state
  const cityFromUrl = sp.city
  const hasStateInUrl = stateFromUrl !== undefined && stateFromUrl !== null
  const hasCityInUrl = cityFromUrl !== undefined && cityFromUrl !== null
  const stateParamRaw = firstParam(stateFromUrl).trim()
  const cityParamRaw = firstParam(cityFromUrl).trim()

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  let userLocation: { city: string | null; state: string | null } = { city: null, state: null }

  if (user) {
    const { data: profile } = await supabase
      .from('user_profiles')
      .select('address_cidade, address_estado')
      .eq('user_id', user.id)
      .maybeSingle()

    userLocation = {
      city: profile?.address_cidade ?? null,
      state: profile?.address_estado ?? null,
    }
  }

  // Prefer the active business address for default city/UF (owners were filtered out when profile ≠ business city)
  const ownedBusiness = user ? await getUserBusiness() : null
  const businessCity = ownedBusiness?.city?.trim() || null
  const businessState = ownedBusiness?.state?.trim() || null

  let stateForSearch = ''
  if (!hasStateInUrl) {
    stateForSearch = (stateParamRaw || businessState || userLocation.state || '').toUpperCase()
  } else {
    const u = stateParamRaw.toUpperCase()
    stateForSearch = u === '' || u === '_ALL' ? '' : u
  }

  const stateIsAllUf = hasStateInUrl && (stateParamRaw === '' || stateParamRaw.toUpperCase() === '_ALL')

  let cityForSearch = ''
  if (!hasCityInUrl) {
    // "Todos os estados" (state na URL, mas vazio / _all) sem `city` na query: não puxar município
    // do perfil, senão a busca vira "só essa cidade" (ex. um único resultado numa cidade).
    if (stateIsAllUf) {
      cityForSearch = ''
    } else {
      cityForSearch = (cityParamRaw || businessCity || userLocation.city || '').trim()
    }
  } else {
    const c = cityParamRaw
    const cl = c.toLowerCase()
    cityForSearch = c === '' || cl === '_all' ? '' : c.trim()
  }

  if (stateIsAllUf) {
    cityForSearch = ''
  }

  const businesses = await findDiscoverBusinesses({
    query: q,
    profession,
    practice_area: practiceArea,
    city: cityForSearch,
    state: stateForSearch,
    limit: 48,
    perLocation: true,
  })

  /** Exibição do select (nunca vazio: «todos» = _all). */
  const formStateUf = stateForSearch || '_all'
  const formCity = cityForSearch || '_all'

  return (
    <div className="space-y-4 pb-6 sm:space-y-6 sm:pb-8">
      <section className="rounded-2xl border border-outline-variant/50 bg-gradient-to-r from-primary/20 via-surface-container-low to-surface-container-lowest px-4 py-5 shadow-[0_10px_26px_rgba(0,80,97,0.08)] sm:rounded-3xl sm:px-6 sm:py-6 md:px-8 md:py-7">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-on-surface-variant">
              Explore clínicas
            </p>
            <h1 className="mt-1 text-xl font-extrabold tracking-tight text-on-surface sm:text-2xl md:text-3xl">
              Encontre negócios próximos para agendar
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-on-surface-variant md:text-[15px]">
              Busque por nome da clínica ou de uma unidade, descrição, profissão, área de atuação, estado e cidade
              (com sugestões do IBGE) e abra a agenda pública em um clique.
            </p>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-outline-variant/40 bg-surface-container-lowest p-3.5 shadow-ambient sm:p-4 md:p-5">
        <form
          className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-12 xl:gap-4"
          method="get"
        >
          <label className="block xl:col-span-5">
            <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-on-surface-variant">
              Clínica, unidade ou descrição
            </span>
            <div className="flex min-h-11 items-center gap-2 rounded-xl border border-outline-variant/50 bg-surface-container-low px-3 py-2.5">
              <Search className="h-4 w-4 shrink-0 text-outline" />
              <input
                type="text"
                name="q"
                defaultValue={q}
                placeholder="Nome da clínica, unidade, bairro ou descrição"
                className="min-w-0 flex-1 bg-transparent text-sm text-on-surface placeholder:text-outline focus:outline-none"
              />
            </div>
          </label>

          <div className="block xl:col-span-3">
            <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-on-surface-variant">
              Profissão
            </span>
            <ExploreProfessionFilter key={profession} value={profession} />
          </div>

          <div className="block xl:col-span-4">
            <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-on-surface-variant">
              Área de atuação
            </span>
            <ExplorePracticeAreaFilter key={practiceArea} value={practiceArea} />
          </div>

          <ExploreLocationFields
            key={`${hasStateInUrl}|${formStateUf}|${hasCityInUrl}|${formCity}`}
            defaultState={formStateUf}
            defaultCity={formCity}
            className="grid grid-cols-1 gap-3 md:col-span-2 md:grid-cols-2 xl:col-span-9"
          />

          <button
            type="submit"
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-on-primary transition-opacity hover:opacity-90 md:col-span-2 xl:col-span-3 xl:self-end"
          >
            <Search className="h-4 w-4" />
            Buscar
          </button>
        </form>
      </section>

      <ExploreResultsClient
        businesses={businesses}
        userLocation={userLocation}
        searchContext={{
          city: cityForSearch,
          state: stateForSearch,
        }}
      />
    </div>
  )
}
