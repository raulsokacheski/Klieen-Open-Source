import Link from 'next/link'

import type { LocalPatient } from '@/lib/actions/local-patient'

type Props = {
  businessName: string
  patients: LocalPatient[]
}

function formatDate(value: string): string {
  const [year, month, day] = value.slice(0, 10).split('-')
  if (!year || !month || !day) return value
  return `${day}/${month}/${year}`
}

export function LocalPatients({ businessName, patients }: Props) {
  return (
    <section className="mb-8 rounded-xl bg-white p-5 shadow-[0px_4px_20px_rgba(0,80,97,0.06)]">
      <h2 className="font-extrabold tracking-tight">Pacientes de {businessName}</h2>
      {patients.length === 0 ? (
        <p className="mt-2 text-sm text-[#40484f]">Nenhum paciente neste consultório.</p>
      ) : (
        <ul className="mt-3 space-y-4">
          {patients.map((patient) => (
            <li key={patient.id} className="rounded-lg bg-[#f7f9fe] px-3 py-3 text-sm">
              <p className="font-semibold">{patient.canonical_name}</p>
              <p className="text-[#707880]">{patient.canonical_phone}</p>
              {patient.visits.length === 0 ? (
                <p className="mt-2 text-[#40484f]">Nenhum horário ligado a este paciente.</p>
              ) : (
                <ul className="mt-2 space-y-2">
                  {patient.visits.map((visit) => (
                    <li key={visit.booking_id}>
                      <p className="text-[#40484f]">
                        {formatDate(visit.preferred_date)} · {visit.preferred_time}
                        {visit.service_name ? ` · ${visit.service_name}` : ''}
                      </p>
                      {visit.note_content ? (
                        <p className="text-[#191c1f]">
                          {visit.note_content.length > 80 ? `${visit.note_content.slice(0, 80)}…` : visit.note_content}
                        </p>
                      ) : (
                        <p className="text-[#707880]">Sem ficha</p>
                      )}
                      <Link
                        href={`/painel/ficha/${visit.booking_id}`}
                        className="cursor-pointer font-semibold text-[#005061]"
                      >
                        Abrir ficha
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
