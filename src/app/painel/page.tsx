import Link from 'next/link'
import { redirect } from 'next/navigation'

import { readLocalLiveRevision } from '@/lib/actions/local-attendance-live'
import { listActiveBusinessBookings } from '@/lib/actions/local-booking'
import { listActiveBusinessPatients } from '@/lib/actions/local-patient'
import { readActiveWeeklyHours } from '@/lib/actions/local-schedule'
import { readLocalToday } from '@/lib/actions/local-today'
import { createLocalBusiness, listMyBusinesses, readActiveBusinessId, selectLocalBusiness } from '@/lib/actions/local-business'
import { createLocalProfessional, listActiveBusinessProfessionals } from '@/lib/actions/local-professional'
import { createLocalService, listActiveBusinessServices } from '@/lib/actions/local-service'
import { serviceDurationChoices } from '@/lib/booking/service-duration'
import { getServerUser } from '@/lib/auth/server-user'
import { LocalAgenda } from '@/app/painel/LocalAgenda'
import { LocalHours } from '@/app/painel/LocalHours'
import { LocalLiveRefresh } from '@/app/painel/LocalLiveRefresh'
import { LocalPatients } from '@/app/painel/LocalPatients'
import { LocalToday } from '@/app/painel/LocalToday'

export const metadata = { title: 'Painel local — KLIEEN' }

export default async function PainelLocalPage({
  searchParams,
}: {
  searchParams: Promise<{ erro?: string }>
}) {
  const user = await getServerUser()
  if (!user) redirect('/login')

  const { erro } = await searchParams
  const [businesses, activeId, professionals, services, bookings, patients, hours, today, liveRevision] = await Promise.all([
    listMyBusinesses(),
    readActiveBusinessId(),
    listActiveBusinessProfessionals(),
    listActiveBusinessServices(),
    listActiveBusinessBookings(),
    listActiveBusinessPatients(),
    readActiveWeeklyHours(),
    readLocalToday(),
    readLocalLiveRevision(),
  ])
  const name = user.user_metadata?.full_name
  const activeBusiness = businesses.find((business) => business.id === activeId) ?? null

  return (
    <main className="h-full overflow-y-auto overflow-x-hidden bg-[#f7f9fe] text-[#191c1f]">
      <div className="mx-auto w-full max-w-lg px-4 py-10 pb-24">
        <header className="mb-8">
          <h1 className="text-2xl font-extrabold tracking-tight">Consultórios</h1>
          <p className="mt-2 text-sm text-[#40484f]">
            {name ? `${name} · ` : ''}
            {user.email}. Os dados desta tela estão no Postgres local.
          </p>
        </header>

        {erro ? (
          <p className="mb-4 rounded-xl border border-[#ba1a1a]/20 bg-[#ffdad6] px-3 py-2 text-sm text-[#93000a]">
            {erro}
          </p>
        ) : null}

        {businesses.length === 0 ? (
          <p className="mb-6 text-sm text-[#40484f]">Nenhum consultório ainda. Crie o primeiro para seguir.</p>
        ) : (
          <ul className="mb-8 space-y-3">
            {businesses.map((business) => {
              const active = business.id === activeId
              return (
                <li key={business.id} className="rounded-xl bg-white p-4 shadow-[0px_4px_20px_rgba(0,80,97,0.06)]">
                  <p className="font-semibold">{business.name}</p>
                  <p className="text-sm text-[#707880]">/{business.slug}</p>
                  <Link href={`/c/${business.slug}`} className="cursor-pointer mt-2 inline-block text-sm font-semibold text-[#005061]">
                    Página pública
                  </Link>
                  {active ? (
                    <p className="mt-2 text-sm font-semibold text-[#005061]">Consultório ativo</p>
                  ) : (
                    <form action={selectLocalBusiness} className="mt-3">
                      <input type="hidden" name="business_id" value={business.id} />
                      <button type="submit" className="cursor-pointer text-sm font-semibold text-[#005061]">
                        Usar este
                      </button>
                    </form>
                  )}
                </li>
              )
            })}
          </ul>
        )}

        {activeBusiness && liveRevision ? <LocalLiveRefresh revision={liveRevision} /> : null}

        {activeBusiness ? <LocalToday businessName={activeBusiness.name} today={today} /> : null}

        {activeBusiness ? (
          <section className="mb-8 rounded-xl bg-white p-5 shadow-[0px_4px_20px_rgba(0,80,97,0.06)]">
            <h2 className="font-extrabold tracking-tight">Profissionais de {activeBusiness.name}</h2>
            {professionals.length === 0 ? (
              <p className="mt-2 text-sm text-[#40484f]">Nenhum profissional neste consultório.</p>
            ) : (
              <ul className="mt-3 space-y-2">
                {professionals.map((professional) => (
                  <li key={professional.id} className="text-sm">
                    <span className="font-semibold">{professional.name}</span>
                    {professional.specialty ? (
                      <span className="text-[#707880]"> · {professional.specialty}</span>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
            <form action={createLocalProfessional} className="mt-4 space-y-3">
              <input
                name="professional_name"
                type="text"
                required
                minLength={2}
                maxLength={80}
                placeholder="Nome do profissional"
                className="w-full rounded-lg bg-[#e6e8ed] px-4 py-3 text-sm"
              />
              <input
                name="specialty"
                type="text"
                maxLength={80}
                placeholder="Especialidade (opcional)"
                className="w-full rounded-lg bg-[#e6e8ed] px-4 py-3 text-sm"
              />
              <button type="submit" className="cursor-pointer min-h-12 w-full rounded-lg bg-[#005061] font-semibold text-white">
                Adicionar profissional
              </button>
            </form>
          </section>
        ) : null}

        {activeBusiness ? (
          <section className="mb-8 rounded-xl bg-white p-5 shadow-[0px_4px_20px_rgba(0,80,97,0.06)]">
            <h2 className="font-extrabold tracking-tight">Serviços de {activeBusiness.name}</h2>
            {services.length === 0 ? (
              <p className="mt-2 text-sm text-[#40484f]">Nenhum serviço neste consultório.</p>
            ) : (
              <ul className="mt-3 space-y-2">
                {services.map((service) => (
                  <li key={service.id} className="text-sm">
                    <span className="font-semibold">{service.name}</span>
                    <span className="text-[#707880]"> · {service.duration_min} min</span>
                  </li>
                ))}
              </ul>
            )}
            <form action={createLocalService} className="mt-4 space-y-3">
              <input
                name="service_name"
                type="text"
                required
                minLength={2}
                maxLength={80}
                placeholder="Nome do serviço"
                className="w-full rounded-lg bg-[#e6e8ed] px-4 py-3 text-sm"
              />
              <select name="duration_min" defaultValue="30" className="w-full cursor-pointer rounded-lg bg-[#e6e8ed] px-4 py-3 text-sm">
                {serviceDurationChoices(120).map((minutes) => (
                  <option key={minutes} value={minutes}>
                    {minutes} min
                  </option>
                ))}
              </select>
              <button type="submit" className="cursor-pointer min-h-12 w-full rounded-lg bg-[#005061] font-semibold text-white">
                Adicionar serviço
              </button>
            </form>
          </section>
        ) : null}

        {activeBusiness ? (
          <LocalAgenda
            businessName={activeBusiness.name}
            bookings={bookings}
            professionals={professionals}
            services={services}
          />
        ) : null}

        {activeBusiness ? (
          <LocalPatients businessName={activeBusiness.name} patients={patients} />
        ) : null}

        {activeBusiness ? (
          <LocalHours
            businessName={activeBusiness.name}
            hours={hours}
            hasProfessional={professionals.length > 0}
          />
        ) : null}

        <form action={createLocalBusiness} className="rounded-xl bg-white p-5 shadow-[0px_4px_20px_rgba(0,80,97,0.06)]">
          <label className="block text-sm font-semibold text-[#40484f]" htmlFor="name">
            Novo consultório
          </label>
          <input
            id="name"
            name="name"
            type="text"
            required
            minLength={2}
            maxLength={80}
            placeholder="Nome do consultório"
            className="mt-2 w-full rounded-lg bg-[#e6e8ed] px-4 py-3 text-sm"
          />
          <button type="submit" className="cursor-pointer mt-4 min-h-12 w-full rounded-lg bg-[#005061] font-semibold text-white">
            Criar
          </button>
        </form>
      </div>
    </main>
  )
}
