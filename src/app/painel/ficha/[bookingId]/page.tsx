import Link from 'next/link'
import { redirect } from 'next/navigation'

import { saveLocalAttendanceNote, readLocalAttendanceNote } from '@/lib/actions/local-attendance-note'
import { readLocalClinicalFicha, saveLocalClinicalFicha } from '@/lib/actions/local-clinical-ficha'
import { listLocalRecordFiles, saveLocalRecordFile } from '@/lib/actions/local-record-file'
import { getServerUser } from '@/lib/auth/server-user'

export const metadata = { title: 'Ficha — KLIEEN' }

function formatDate(value: string): string {
  const [year, month, day] = value.slice(0, 10).split('-')
  if (!year || !month || !day) return value
  return `${day}/${month}/${year}`
}

export default async function FichaLocalPage({
  params,
  searchParams,
}: {
  params: Promise<{ bookingId: string }>
  searchParams: Promise<{ erro?: string; ok?: string }>
}) {
  const user = await getServerUser()
  if (!user) redirect('/login')

  const { bookingId } = await params
  const { erro, ok } = await searchParams
  const [note, files, ficha] = await Promise.all([
    readLocalAttendanceNote(bookingId),
    listLocalRecordFiles(bookingId),
    readLocalClinicalFicha(bookingId),
  ])
  if (!note) redirect('/painel?erro=Consulta+não+encontrada')

  return (
    <main className="h-full overflow-y-auto overflow-x-hidden bg-[#f7f9fe] text-[#191c1f]">
      <div className="mx-auto w-full max-w-lg px-4 py-10 pb-24">
        <Link href="/painel" className="cursor-pointer text-sm font-semibold text-[#005061]">
          Voltar à agenda
        </Link>
        <header className="mt-4 mb-6">
          <h1 className="text-2xl font-extrabold tracking-tight">{note.patient_name}</h1>
          <p className="mt-2 text-sm text-[#40484f]">
            {formatDate(note.preferred_date)} · {note.preferred_time}
            {note.professional_name ? ` · ${note.professional_name}` : ''}
            {note.service_name ? ` · ${note.service_name}` : ''}
          </p>
        </header>

        {erro ? (
          <p className="mb-4 rounded-xl border border-[#ba1a1a]/20 bg-[#ffdad6] px-3 py-2 text-sm text-[#93000a]">
            {erro}
          </p>
        ) : null}
        {ok === '1' ? (
          <p className="mb-4 rounded-xl bg-[#d6f0f5] px-3 py-2 text-sm font-semibold text-[#005061]">Ficha salva.</p>
        ) : null}
        {ok === 'arquivo' ? (
          <p className="mb-4 rounded-xl bg-[#d6f0f5] px-3 py-2 text-sm font-semibold text-[#005061]">Arquivo salvo.</p>
        ) : null}
        {ok === 'ficha' ? (
          <p className="mb-4 rounded-xl bg-[#d6f0f5] px-3 py-2 text-sm font-semibold text-[#005061]">Ficha clínica salva.</p>
        ) : null}

        {ficha?.can_save ? (
          <form action={saveLocalClinicalFicha} className="mb-4 rounded-xl bg-white p-5 shadow-[0px_4px_20px_rgba(0,80,97,0.06)]">
            <input type="hidden" name="booking_id" value={ficha.booking_id} />
            <h2 className="font-extrabold tracking-tight">Ficha clínica</h2>
            <label className="mt-4 block text-sm font-semibold text-[#40484f]" htmlFor="queixa">
              Queixa
            </label>
            <textarea
              id="queixa"
              name="queixa"
              maxLength={2000}
              rows={3}
              defaultValue={ficha.payload.queixa}
              className="mt-2 w-full rounded-lg bg-[#e6e8ed] px-4 py-3 text-sm"
            />
            <label className="mt-4 block text-sm font-semibold text-[#40484f]" htmlFor="refracao">
              Refração
            </label>
            <textarea
              id="refracao"
              name="refracao"
              maxLength={2000}
              rows={3}
              defaultValue={ficha.payload.refracao}
              className="mt-2 w-full rounded-lg bg-[#e6e8ed] px-4 py-3 text-sm"
            />
            <label className="mt-4 block text-sm font-semibold text-[#40484f]" htmlFor="conduta">
              Conduta
            </label>
            <textarea
              id="conduta"
              name="conduta"
              maxLength={2000}
              rows={3}
              defaultValue={ficha.payload.conduta}
              className="mt-2 w-full rounded-lg bg-[#e6e8ed] px-4 py-3 text-sm"
            />
            <button type="submit" className="cursor-pointer mt-4 min-h-12 w-full rounded-lg bg-[#005061] font-semibold text-white">
              Salvar ficha clínica
            </button>
          </form>
        ) : null}
        {ficha && !ficha.can_save ? (
          <p className="mb-4 text-sm text-[#40484f]">
            Este horário precisa de profissional e paciente para gravar a ficha clínica.
          </p>
        ) : null}
        {ficha && ficha.history.length > 0 ? (
          <section className="mb-4 rounded-xl bg-white p-5 shadow-[0px_4px_20px_rgba(0,80,97,0.06)]">
            <h2 className="font-extrabold tracking-tight">Fichas anteriores</h2>
            <ul className="mt-3 space-y-2">
              {ficha.history.map((item) => (
                <li key={item.booking_id} className="text-sm">
                  <Link href={`/painel/ficha/${item.booking_id}`} className="cursor-pointer font-semibold text-[#005061]">
                    {formatDate(item.preferred_date)}
                  </Link>
                  {item.queixa ? <p className="text-[#40484f]">{item.queixa.length > 80 ? `${item.queixa.slice(0, 80)}…` : item.queixa}</p> : null}
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <form action={saveLocalAttendanceNote} className="rounded-xl bg-white p-5 shadow-[0px_4px_20px_rgba(0,80,97,0.06)]">
          <input type="hidden" name="booking_id" value={note.booking_id} />
          <label className="block text-sm font-semibold text-[#40484f]" htmlFor="content">
            Ficha do atendimento
          </label>
          <textarea
            id="content"
            name="content"
            required
            maxLength={4000}
            rows={8}
            defaultValue={note.content ?? ''}
            placeholder="O que foi visto neste atendimento"
            className="mt-2 w-full rounded-lg bg-[#e6e8ed] px-4 py-3 text-sm"
          />
          <button type="submit" className="cursor-pointer mt-4 min-h-12 w-full rounded-lg bg-[#005061] font-semibold text-white">
            Salvar ficha
          </button>
        </form>

        <section className="mt-4 rounded-xl bg-white p-5 shadow-[0px_4px_20px_rgba(0,80,97,0.06)]">
          <h2 className="font-extrabold tracking-tight">Arquivos</h2>
          {files.length === 0 ? (
            <p className="mt-2 text-sm text-[#40484f]">Nenhum arquivo nesta ficha.</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {files.map((file) => (
                <li key={file.id}>
                  <a href={`/painel/arquivo/${file.id}`} className="cursor-pointer text-sm font-semibold text-[#005061]">
                    {file.file_name}
                  </a>
                </li>
              ))}
            </ul>
          )}
          <form action={saveLocalRecordFile} className="mt-4 space-y-3">
            <input type="hidden" name="booking_id" value={note.booking_id} />
            <input
              name="record_file"
              type="file"
              required
              accept="image/jpeg,image/png,image/webp,application/pdf"
              className="block w-full cursor-pointer text-sm"
            />
            <button type="submit" className="cursor-pointer min-h-12 w-full rounded-lg bg-[#005061] font-semibold text-white">
              Enviar arquivo
            </button>
          </form>
        </section>
      </div>
    </main>
  )
}
