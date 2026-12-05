import Link from 'next/link'

import { cancelLocalBooking, checkInLocalBooking, createLocalBooking, endLocalSession, startLocalSession, type LocalBooking } from '@/lib/actions/local-booking'
import { pauseLocalSession, resumeLocalSession } from '@/lib/actions/local-session-pause'
import { localBookingState } from '@/lib/booking/local-booking-state'
import type { LocalProfessional } from '@/lib/actions/local-professional'
import type { LocalService } from '@/lib/actions/local-service'

type Props = {
  businessName: string
  bookings: LocalBooking[]
  professionals: LocalProfessional[]
  services: LocalService[]
}

function formatDate(value: string): string {
  const [year, month, day] = value.slice(0, 10).split('-')
  if (!year || !month || !day) return value
  return `${day}/${month}/${year}`
}

export function LocalAgenda({ businessName, bookings, professionals, services }: Props) {
  const canSchedule = professionals.length > 0 && services.length > 0

  return (
    <section className="mb-8 rounded-xl bg-white p-5 shadow-[0px_4px_20px_rgba(0,80,97,0.06)]">
      <h2 className="font-extrabold tracking-tight">Agenda de {businessName}</h2>
      {bookings.length === 0 ? (
        <p className="mt-2 text-sm text-[#40484f]">Nenhum horário neste consultório.</p>
      ) : (
        <ul className="mt-3 space-y-3">
          {bookings.map((booking) => {
            const state = localBookingState(booking)
            const waiting = state === 'pending' || state === 'scheduled'
            return (
              <li key={booking.id} className="rounded-lg bg-[#f7f9fe] px-3 py-3 text-sm">
                <p className="font-semibold">{booking.patient_name}</p>
                <p className="text-[#707880]">
                  {formatDate(booking.preferred_date)} · {booking.preferred_time}
                  {booking.professional_name ? ` · ${booking.professional_name}` : ''}
                  {booking.service_name ? ` · ${booking.service_name}` : ''}
                </p>
                {state === 'open' ? (
                  <div className="mt-2">
                    <p className="font-semibold text-[#005061]">Em atendimento</p>
                    <form action={pauseLocalSession} className="mt-2">
                      <input type="hidden" name="booking_id" value={booking.id} />
                      <button type="submit" className="cursor-pointer text-sm font-semibold text-[#005061]">
                        Pausar
                      </button>
                    </form>
                    <form action={endLocalSession} className="mt-2">
                      <input type="hidden" name="booking_id" value={booking.id} />
                      <button type="submit" className="cursor-pointer text-sm font-semibold text-[#93000a]">
                        Encerrar
                      </button>
                    </form>
                  </div>
                ) : null}
                {state === 'paused' ? (
                  <div className="mt-2">
                    <p className="font-semibold text-[#005061]">Pausado</p>
                    <form action={resumeLocalSession} className="mt-2">
                      <input type="hidden" name="booking_id" value={booking.id} />
                      <button type="submit" className="cursor-pointer text-sm font-semibold text-[#005061]">
                        Retomar
                      </button>
                    </form>
                    <form action={endLocalSession} className="mt-2">
                      <input type="hidden" name="booking_id" value={booking.id} />
                      <button type="submit" className="cursor-pointer text-sm font-semibold text-[#93000a]">
                        Encerrar
                      </button>
                    </form>
                  </div>
                ) : null}
                {state === 'done' ? <p className="mt-2 font-semibold text-[#707880]">Encerrado</p> : null}
                {state === 'pending' ? <p className="mt-2 font-semibold text-[#005061]">Pedido</p> : null}
                {waiting && !booking.checked_in_at ? (
                  <form action={checkInLocalBooking} className="mt-2">
                    <input type="hidden" name="booking_id" value={booking.id} />
                    <button type="submit" className="cursor-pointer text-sm font-semibold text-[#005061]">
                      Check-in
                    </button>
                  </form>
                ) : null}
                {waiting ? (
                  <form action={cancelLocalBooking} className="mt-2">
                    <input type="hidden" name="booking_id" value={booking.id} />
                    <button type="submit" className="cursor-pointer text-sm font-semibold text-[#93000a]">
                      Cancelar
                    </button>
                  </form>
                ) : null}
                <Link href={`/painel/ficha/${booking.id}`} className="cursor-pointer mt-2 inline-block font-semibold text-[#005061]">
                  Abrir ficha
                </Link>
                {booking.note_content ? (
                  <p className="mt-1 text-[#40484f]">
                    {booking.note_content.length > 80 ? `${booking.note_content.slice(0, 80)}…` : booking.note_content}
                  </p>
                ) : null}
                {waiting && booking.checked_in_at ? (
                  <form action={startLocalSession} className="mt-2">
                    <input type="hidden" name="booking_id" value={booking.id} />
                    <button type="submit" className="cursor-pointer text-sm font-semibold text-[#005061]">
                      Iniciar atendimento
                    </button>
                  </form>
                ) : null}
              </li>
            )
          })}
        </ul>
      )}

      {canSchedule ? (
        <form action={createLocalBooking} className="mt-4 space-y-3">
          <input
            name="patient_name"
            type="text"
            required
            minLength={2}
            maxLength={80}
            placeholder="Nome do paciente"
            className="w-full rounded-lg bg-[#e6e8ed] px-4 py-3 text-sm"
          />
          <input
            name="patient_phone"
            type="tel"
            required
            inputMode="numeric"
            placeholder="(43) 99999-9999"
            className="w-full rounded-lg bg-[#e6e8ed] px-4 py-3 text-sm"
          />
          <input name="preferred_date" type="date" required className="w-full rounded-lg bg-[#e6e8ed] px-4 py-3 text-sm" />
          <input
            name="preferred_time"
            type="time"
            required
            step={900}
            className="w-full rounded-lg bg-[#e6e8ed] px-4 py-3 text-sm"
          />
          <select name="professional_id" required className="w-full cursor-pointer rounded-lg bg-[#e6e8ed] px-4 py-3 text-sm">
            {professionals.map((professional) => (
              <option key={professional.id} value={professional.id}>
                {professional.name}
              </option>
            ))}
          </select>
          <select name="service_id" required className="w-full cursor-pointer rounded-lg bg-[#e6e8ed] px-4 py-3 text-sm">
            {services.map((service) => (
              <option key={service.id} value={service.id}>
                {service.name} · {service.duration_min} min
              </option>
            ))}
          </select>
          <button type="submit" className="cursor-pointer min-h-12 w-full rounded-lg bg-[#005061] font-semibold text-white">
            Agendar
          </button>
        </form>
      ) : (
        <p className="mt-4 text-sm text-[#40484f]">Cadastre um profissional e um serviço antes de agendar.</p>
      )}
    </section>
  )
}
