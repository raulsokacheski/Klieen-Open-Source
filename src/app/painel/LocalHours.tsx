import { saveLocalWeeklyHours, type LocalWeeklyHours } from '@/lib/actions/local-schedule'

const DAYS = [
  { id: 1, label: 'Seg' },
  { id: 2, label: 'Ter' },
  { id: 3, label: 'Qua' },
  { id: 4, label: 'Qui' },
  { id: 5, label: 'Sex' },
  { id: 6, label: 'Sáb' },
  { id: 0, label: 'Dom' },
]

type Props = {
  businessName: string
  hours: LocalWeeklyHours
  hasProfessional: boolean
}

export function LocalHours({ businessName, hours, hasProfessional }: Props) {
  return (
    <section className="mb-8 rounded-xl bg-white p-5 shadow-[0px_4px_20px_rgba(0,80,97,0.06)]">
      <h2 className="font-extrabold tracking-tight">Grade de {businessName}</h2>
      <p className="mt-2 text-sm text-[#40484f]">
        {hours.saved
          ? 'Esta grade vale para os profissionais ativos e limita a página pública.'
          : 'Sem grade salva, a página pública oferece segunda a sexta, das 08:00 às 18:00.'}
      </p>
      {hasProfessional ? (
        <form action={saveLocalWeeklyHours} className="mt-4 space-y-3">
          <div className="flex flex-wrap gap-3">
            {DAYS.map((day) => (
              <label key={day.id} className="flex cursor-pointer items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  name="day"
                  value={day.id}
                  defaultChecked={hours.days.includes(day.id)}
                  className="cursor-pointer"
                />
                {day.label}
              </label>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <input
              name="start_time"
              type="time"
              required
              step={900}
              defaultValue={hours.start}
              className="w-full rounded-lg bg-[#e6e8ed] px-4 py-3 text-sm"
            />
            <input
              name="end_time"
              type="time"
              required
              step={900}
              defaultValue={hours.end}
              className="w-full rounded-lg bg-[#e6e8ed] px-4 py-3 text-sm"
            />
          </div>
          <button type="submit" className="cursor-pointer min-h-12 w-full rounded-lg bg-[#005061] font-semibold text-white">
            Salvar grade
          </button>
        </form>
      ) : (
        <p className="mt-4 text-sm text-[#40484f]">Cadastre um profissional antes de salvar a grade.</p>
      )}
    </section>
  )
}
