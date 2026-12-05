import { redirect } from 'next/navigation'
import Link from 'next/link'
import Image from 'next/image'
import { CheckCircle2, ChevronRight, Sparkles, XCircle } from 'lucide-react'
import {
  loadGestaoHubProfessionals,
  loadGestaoHubSecretaries,
  resolveGestaoPageCapabilities,
} from '@/lib/secretariado/gestao-page'
import { gestaoSecretariadoProfilePath } from '@/lib/secretariado/gestao-routes'
import { redirectLinkedSecretariadoFallback } from '@/lib/dashboard/secretariado-path-guard'

export const metadata = { title: 'Gestão do profissional — KLIEEN' }

export default async function AgendaEServicosProntuarioPage() {
  const caps = await resolveGestaoPageCapabilities()
  if (!caps) {
    return await redirectLinkedSecretariadoFallback()
  }

  const [{ professionals, hasActiveProntuarioSchemas }, secretaries] = await Promise.all([
    loadGestaoHubProfessionals(caps),
    caps.isSecretariado ? Promise.resolve([]) : loadGestaoHubSecretaries(caps.businessId),
  ])

  const templateLabel: Record<string, string> = {
    recepcao: 'Recepção',
    master: 'Master',
    admin: 'Admin',
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6 sm:space-y-8 pb-2">
      <div className="rounded-2xl border border-primary/20 bg-gradient-to-br from-primary/[0.08] to-surface-container-lowest px-4 py-6 shadow-[0_12px_36px_rgba(0,80,97,0.08)] sm:rounded-[1.75rem] sm:px-8 sm:py-9">
        <div className="inline-flex items-center gap-2 rounded-full bg-primary/12 px-3 py-1 text-[10px] font-bold uppercase tracking-wide text-primary sm:text-[11px]">
          <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden />
          {caps.isSecretariado ? 'Gestão assistida' : 'Gestão operacional'}
        </div>
        <h1 className="mt-3 text-xl font-extrabold tracking-tight text-on-surface sm:mt-4 sm:text-3xl">
          {caps.hubTitle}
        </h1>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-on-surface-variant">
          {caps.hubDescription}
        </p>
      </div>

      {!caps.isSecretariado && (
        <div className="space-y-3">
          <div className="flex items-start gap-3 px-0.5 sm:px-1">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-secondary/15 text-sm font-extrabold text-secondary">
              1
            </span>
            <div>
              <h2 className="text-sm font-bold text-on-surface sm:text-base">Secretariado</h2>
              <p className="mt-1 text-xs leading-relaxed text-on-surface-variant sm:text-sm">
                Configure <strong className="font-semibold text-on-surface">unidades</strong> e{' '}
                <strong className="font-semibold text-on-surface">permissões</strong> de cada secretário. O cadastro
                (nome, convite) fica em Equipe.
              </p>
            </div>
          </div>
          <ul className="space-y-2 sm:space-y-2.5">
            {secretaries.map((s) => {
              const initials = s.name
                .split(/\s+/)
                .filter(Boolean)
                .slice(0, 2)
                .map((x: string) => x[0])
                .join('')
                .toUpperCase()
              const unitsOk = s.agenda_location_ids.length > 0

              return (
                <li key={s.id}>
                  <Link
                    href={gestaoSecretariadoProfilePath(s.id)}
                    className={`group flex min-h-[4.5rem] cursor-pointer gap-3 rounded-2xl border border-secondary/25 bg-secondary/[0.04] p-3 transition-all active:scale-[0.99] sm:min-h-0 sm:items-center sm:gap-4 sm:p-4 hover:border-secondary/45 hover:bg-secondary/[0.07] hover:shadow-md ${
                      !s.is_active ? 'opacity-70' : ''
                    }`}
                  >
                    <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-gradient-to-br from-secondary/25 to-secondary/5 ring-1 ring-secondary/20 sm:h-14 sm:w-14 sm:rounded-2xl">
                      {s.avatar_url ? (
                        <Image
                          src={s.avatar_url}
                          alt=""
                          width={56}
                          height={56}
                          className="h-full w-full object-cover"
                          unoptimized
                        />
                      ) : (
                        <span className="flex h-full w-full items-center justify-center text-xs font-bold text-secondary sm:text-sm">
                          {initials}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="break-words font-bold leading-snug text-on-surface transition-colors group-hover:text-secondary">
                        {s.name}
                      </p>
                      <p className="mt-1 text-xs text-on-surface-variant">
                        Perfil: {templateLabel[s.secretariado_template] ?? s.secretariado_template}
                        {s.linked_user_email ? ` · ${s.linked_user_email}` : ''}
                      </p>
                      <p className="mt-1 text-[11px] text-on-surface-variant/90">
                        Passo 1 · unidades · Passo 2 · permissões
                      </p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        <StatusChip
                          ok={unitsOk}
                          okLabel="Unidades OK"
                          failLabel="Sem unidades"
                          okLong="Unidades configuradas"
                          failLong="Defina unidades da agenda"
                        />
                      </div>
                    </div>
                    <ChevronRight className="h-5 w-5 shrink-0 self-center text-outline transition-transform group-hover:translate-x-0.5 group-hover:text-secondary" />
                  </Link>
                </li>
              )
            })}
          </ul>
          {secretaries.length === 0 && (
            <p className="rounded-2xl border border-dashed border-outline-variant/50 bg-surface-container-low px-4 py-5 text-center text-sm leading-relaxed text-on-surface-variant">
              Nenhum secretário cadastrado.{' '}
              <Link
                href="/b/dashboard/professionals"
                className="font-semibold text-primary underline-offset-2 hover:underline cursor-pointer"
              >
                Convide em Profissionais
              </Link>
            </p>
          )}
        </div>
      )}

      <div className="space-y-3">
        <div className="flex items-start gap-3 px-0.5 sm:px-1">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/12 text-sm font-extrabold text-primary">
            {caps.isSecretariado ? '1' : '2'}
          </span>
          <div>
            <h2 className="text-sm font-bold text-on-surface sm:text-base">
              {caps.isSecretariado ? 'Profissionais assistidos' : 'Profissionais'}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-on-surface-variant sm:text-sm">
              {caps.isSecretariado
                ? 'Horários, serviços e atendimentos temporários dos profissionais das suas unidades.'
                : 'Grades, serviços e prontuário de cada profissional da equipe.'}
            </p>
          </div>
        </div>
        <ul className="space-y-2 sm:space-y-2.5">
          {professionals.map((p) => {
            const initials = p.name
              .split(/\s+/)
              .filter(Boolean)
              .slice(0, 2)
              .map((x: string) => x[0])
              .join('')
              .toUpperCase()

            return (
              <li key={p.id}>
                <Link
                  href={`/b/dashboard/professionals/${p.id}/manage`}
                  className={`group flex min-h-[4.5rem] cursor-pointer gap-3 rounded-2xl border border-outline-variant/45 bg-surface-container-lowest p-3 transition-all active:scale-[0.99] sm:min-h-0 sm:items-center sm:gap-4 sm:p-4 hover:border-primary/35 hover:bg-primary/[0.04] hover:shadow-md ${
                    !p.is_active ? 'opacity-70' : ''
                  }`}
                >
                  <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-gradient-to-br from-primary/20 to-primary/5 ring-1 ring-outline-variant/30 sm:h-14 sm:w-14 sm:rounded-2xl">
                    {p.avatar_url ? (
                      <Image
                        src={p.avatar_url}
                        alt=""
                        width={56}
                        height={56}
                        className="h-full w-full object-cover"
                        unoptimized
                      />
                    ) : (
                      <span className="flex h-full w-full items-center justify-center text-xs font-bold text-primary sm:text-sm">
                        {initials}
                      </span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="break-words font-bold leading-snug text-on-surface transition-colors group-hover:text-primary">
                        {p.name}
                        {!p.is_active && (
                          <span className="ml-1.5 block text-xs font-semibold text-on-surface-variant sm:ml-2 sm:inline">
                            (inativo)
                          </span>
                        )}
                      </p>
                      <ChevronRight
                        className="mt-0.5 h-5 w-5 shrink-0 text-outline transition-transform group-hover:translate-x-0.5 group-hover:text-primary sm:mt-0 sm:hidden"
                        aria-hidden
                      />
                    </div>
                    <div className="mt-2.5 grid grid-cols-1 gap-1.5 sm:mt-2 sm:flex sm:flex-wrap sm:gap-x-3 sm:gap-y-1">
                      <StatusChip ok={p.scheduleOk} okLabel="Horários OK" failLabel="Horários pendentes" okLong="Horários configurados" failLong="Horários não configurados" />
                      <StatusChip ok={p.servicesOk} okLabel="Serviços OK" failLabel="Serviços pendentes" okLong="Serviços configurados" failLong="Serviços não configurados" />
                      {caps.canManageProntuario ? (
                        <StatusChip
                          ok={hasActiveProntuarioSchemas}
                          okLabel="Prontuário OK"
                          failLabel="Prontuário pendente"
                          okLong="Prontuário configurado"
                          failLong="Prontuário não configurado"
                        />
                      ) : null}
                    </div>
                  </div>
                  <ChevronRight
                    className="hidden h-5 w-5 shrink-0 self-center text-outline transition-transform group-hover:translate-x-0.5 group-hover:text-primary sm:block"
                    aria-hidden
                  />
                </Link>
              </li>
            )
          })}
        </ul>

        {professionals.length === 0 && (
          <p className="rounded-2xl border border-outline-variant/40 bg-surface-container-low px-4 py-6 text-center text-sm leading-relaxed text-on-surface-variant">
            {caps.isSecretariado ? (
              <>
                Nenhum profissional assistido no seu escopo. Verifique as unidades liberadas ou fale com o responsável
                pelo negócio.{' '}
                <Link
                  href="/p/dashboard/agenda"
                  className="font-semibold text-primary underline-offset-2 hover:underline cursor-pointer"
                >
                  Ir para a agenda
                </Link>
              </>
            ) : (
              <>
                Nenhum profissional cadastrado.{' '}
                <Link
                  href="/b/dashboard/professionals"
                  className="font-semibold text-primary underline-offset-2 hover:underline cursor-pointer"
                >
                  Cadastre em Profissionais
                </Link>
              </>
            )}
          </p>
        )}
      </div>
    </div>
  )
}

function StatusChip({
  ok,
  okLabel,
  failLabel,
  okLong,
  failLong,
}: {
  ok: boolean
  okLabel: string
  failLabel: string
  okLong: string
  failLong: string
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-lg bg-surface-container/80 px-2 py-1.5 text-[10px] font-semibold uppercase tracking-wide sm:bg-transparent sm:px-0 sm:py-0 sm:text-[11px] ${
        ok ? 'text-primary' : 'text-error'
      }`}
    >
      {ok ? (
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden />
      ) : (
        <XCircle className="h-3.5 w-3.5 shrink-0" aria-hidden />
      )}
      <span className="min-w-0 sm:whitespace-nowrap">
        <span className="sm:hidden">{ok ? okLabel : failLabel}</span>
        <span className="hidden sm:inline">{ok ? okLong : failLong}</span>
      </span>
    </span>
  )
}
