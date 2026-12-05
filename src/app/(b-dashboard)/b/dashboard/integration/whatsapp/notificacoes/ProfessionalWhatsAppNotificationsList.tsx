'use client'

import { useState, useTransition } from 'react'
import {
  BellRing,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  Lock,
  MessageSquare,
} from 'lucide-react'
import type { ProfessionalWhatsAppNotificationRow } from '@/lib/actions/whatsapp-notifications'
import {
  setProfessionalAdvanceRemindersEnabled,
  setProfessionalAgendaPreviewEnabled,
  setProfessionalReturnRemindersEnabled,
} from '@/lib/actions/whatsapp-notifications'
import { hasProfessionalTransactionalCustomizations } from '@/lib/notifications/transactional-notification-utils'
import { isSecretariadoProfessionalType } from '@/lib/professional-type'
import { PlanProSectionBadge } from '@/components/plans/PlanProSectionBadge'
import { ProfessionalTransactionalSettingsModal } from './ProfessionalTransactionalSettingsModal'

function AudienceBadge({ audience }: { audience: 'Paciente' | 'Profissional' }) {
  return (
    <span className="mt-0.5 block text-[9px] font-bold uppercase tracking-wide text-on-surface-variant/80">
      {audience}
    </span>
  )
}

function ToggleSwitch({
  enabled,
  onChange,
  isPending,
  disabled,
  label,
}: {
  enabled: boolean
  onChange: () => void
  isPending: boolean
  disabled?: boolean
  label: string
}) {
  return (
    <button
      type="button"
      onClick={onChange}
      disabled={isPending || disabled}
      aria-checked={enabled}
      role="switch"
      aria-label={label}
      className={[
        'relative inline-flex h-7 w-14 shrink-0 items-center rounded-full transition-colors touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50',
        isPending || disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer',
        enabled ? 'bg-primary' : 'bg-surface-container-highest',
      ].join(' ')}
    >
      <span
        className={[
          'inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform duration-200',
          enabled ? 'translate-x-8' : 'translate-x-1',
        ].join(' ')}
      />
    </button>
  )
}

function ToggleCell({
  enabled,
  disabled,
  isPending,
  onChange,
  label,
  saved,
  hint,
}: {
  enabled: boolean
  disabled?: boolean
  isPending: boolean
  onChange: () => void
  label: string
  saved: boolean
  hint?: string
}) {
  return (
    <div>
      <div className="flex items-center gap-2">
        {saved ? <CheckCircle2 className="h-4 w-4 text-primary" aria-hidden /> : null}
        <ToggleSwitch
          enabled={enabled}
          disabled={disabled}
          isPending={isPending}
          onChange={onChange}
          label={label}
        />
      </div>
      {hint ? <p className="mt-1 text-[10px] text-on-surface-variant">{hint}</p> : null}
    </div>
  )
}

export function ProfessionalWhatsAppNotificationsList({
  initialRows,
  canEditTransactional = false,
  canEditAgendaPreview = true,
  canEditReturnReminders = false,
}: {
  initialRows: ProfessionalWhatsAppNotificationRow[]
  canEditTransactional?: boolean
  canEditAgendaPreview?: boolean
  canEditReturnReminders?: boolean
}) {
  const [rows, setRows] = useState(initialRows)
  const [pendingKey, setPendingKey] = useState<string | null>(null)
  const [savedKey, setSavedKey] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [transactionalModalRowId, setTransactionalModalRowId] = useState<string | null>(null)
  const [, startTransition] = useTransition()

  const eligibleRows = rows.filter((row) => !isSecretariadoProfessionalType(row.professional_type))
  const transactionalModalRow = eligibleRows.find((row) => row.id === transactionalModalRowId) ?? null

  function patchRow(id: string, patch: Partial<ProfessionalWhatsAppNotificationRow>) {
    setRows((prev) => prev.map((row) => (row.id === id ? { ...row, ...patch } : row)))
  }

  function runToggle(
    key: string,
    professionalId: string,
    patch: Partial<ProfessionalWhatsAppNotificationRow>,
    revertPatch: Partial<ProfessionalWhatsAppNotificationRow>,
    action: () => Promise<{ error?: string } | { success: true }>,
  ) {
    setPendingKey(key)
    setSavedKey(null)
    setError(null)
    patchRow(professionalId, patch)

    startTransition(async () => {
      const res = await action()
      setPendingKey(null)
      if ('error' in res && res.error) {
        patchRow(professionalId, revertPatch)
        setError(res.error)
        return
      }
      setSavedKey(key)
      setTimeout(() => setSavedKey(null), 2000)
    })
  }

  if (eligibleRows.length === 0) {
    return (
      <div className="rounded-2xl border border-outline-variant/30 bg-surface-container-low px-4 py-6 text-center text-sm text-on-surface-variant">
        Nenhum profissional de atendimento cadastrado. Cadastre profissionais em{' '}
        <span className="font-semibold text-on-surface">Profissionais</span> para configurar notificações.
      </div>
    )
  }

  return (
    <>
      <section className="rounded-2xl border border-outline-variant/35 bg-surface-container-lowest p-4 shadow-sm sm:p-5">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <BellRing className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-on-surface">Por profissional</p>
            <p className="mt-1 text-xs leading-relaxed text-on-surface-variant">
              Refine quem recebe WhatsApp automático em cada profissional. Ordem de prioridade:{' '}
              <strong className="font-semibold text-on-surface">trava geral</strong> (cadastro do profissional){' '}
              → configurações abaixo → toggles do negócio (cards acima).
            </p>
          </div>
        </div>

        {error ? (
          <p className="mt-4 text-xs text-error">{error}</p>
        ) : null}

        <div className="mt-5 overflow-x-auto">
          <table className="w-full min-w-[760px] border-separate border-spacing-0 text-left">
            <thead>
              <tr className="text-[10px] font-bold uppercase tracking-wider text-on-surface-variant">
                <th className="border-b border-outline-variant/25 px-3 py-2.5">Profissional</th>
                {canEditTransactional ? (
                  <th className="border-b border-outline-variant/25 px-3 py-2.5">
                    <span className="inline-flex items-center gap-1">
                      <MessageSquare className="h-3 w-3" aria-hidden />
                      Mensagens transacionais
                    </span>
                  </th>
                ) : null}
                <th className="border-b border-outline-variant/25 px-3 py-2.5">
                  <span className="inline-flex items-center gap-1">
                    <BellRing className="h-3 w-3" aria-hidden />
                    Lembretes automáticos
                  </span>
                  <AudienceBadge audience="Paciente" />
                </th>
                <th className="border-b border-outline-variant/25 px-3 py-2.5">
                  <span className="inline-flex items-center gap-1">
                    <CalendarClock className="h-3 w-3" aria-hidden />
                    Retornos pós-consulta
                    {!canEditReturnReminders ? <PlanProSectionBadge /> : null}
                  </span>
                  <AudienceBadge audience="Paciente" />
                </th>
                <th className="border-b border-outline-variant/25 px-3 py-2.5">
                  <span className="inline-flex items-center gap-1">
                    <CalendarDays className="h-3 w-3" aria-hidden />
                    Aviso agenda (18h)
                    {!canEditAgendaPreview ? <PlanProSectionBadge /> : null}
                  </span>
                  <AudienceBadge audience="Profissional" />
                </th>
              </tr>
            </thead>
            <tbody>
              {eligibleRows.map((row) => {
                const locked = !row.booking_notifications_enabled
                const customized = hasProfessionalTransactionalCustomizations(row.transactional)
                const advanceKey = `${row.id}:advance`
                const returnKey = `${row.id}:return`
                const agendaKey = `${row.id}:agenda`
                const lockedHint = locked ? 'Bloqueado pela trava geral' : undefined

                return (
                  <tr key={row.id} className="text-sm text-on-surface">
                    <td className="border-b border-outline-variant/15 px-3 py-3 align-middle">
                      <div className="min-w-0">
                        <p className="font-semibold">{row.name}</p>
                        {row.specialty ? (
                          <p className="mt-0.5 truncate text-xs text-on-surface-variant">{row.specialty}</p>
                        ) : null}
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {!row.is_active ? (
                            <span className="rounded-full bg-surface-container-high px-1.5 py-0.5 text-[9px] font-bold uppercase text-on-surface-variant">
                              Inativo
                            </span>
                          ) : null}
                          {locked ? (
                            <span className="inline-flex items-center gap-0.5 rounded-full bg-error/12 px-1.5 py-0.5 text-[9px] font-bold uppercase text-error">
                              <Lock className="h-2.5 w-2.5" aria-hidden />
                              Trava geral
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </td>

                    {canEditTransactional ? (
                      <td className="border-b border-outline-variant/15 px-3 py-3 align-middle">
                        <button
                          type="button"
                          disabled={locked}
                          onClick={() => setTransactionalModalRowId(row.id)}
                          className={[
                            'cursor-pointer rounded-xl border px-3 py-2 text-left text-xs font-semibold transition touch-manipulation',
                            locked
                              ? 'cursor-not-allowed border-outline-variant/25 bg-surface-container-low text-on-surface-variant opacity-60'
                              : 'border-outline-variant/35 bg-surface-container-lowest text-on-surface hover:border-primary/40 hover:text-primary',
                          ].join(' ')}
                        >
                          <span className="inline-flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                            <MessageSquare className="h-3.5 w-3.5 shrink-0" aria-hidden />
                            <span>Configurar</span>
                            {customized ? (
                              <span className="font-bold text-warning">· Editado</span>
                            ) : null}
                          </span>
                          {locked ? (
                            <span className="mt-1 block text-[10px] font-normal text-on-surface-variant">
                              Bloqueado pela trava geral
                            </span>
                          ) : customized ? (
                            <span className="mt-1 block text-[10px] font-normal text-warning">
                              Este profissional tem ajustes próprios
                            </span>
                          ) : null}
                        </button>
                      </td>
                    ) : null}

                    <td className="border-b border-outline-variant/15 px-3 py-3 align-middle">
                      <ToggleCell
                        enabled={row.advance_reminders_enabled}
                        disabled={locked}
                        isPending={pendingKey === advanceKey}
                        saved={savedKey === advanceKey}
                        hint={lockedHint}
                        label={`Lembretes automáticos para ${row.name}`}
                        onChange={() =>
                          runToggle(
                            advanceKey,
                            row.id,
                            { advance_reminders_enabled: !row.advance_reminders_enabled },
                            { advance_reminders_enabled: row.advance_reminders_enabled },
                            () => setProfessionalAdvanceRemindersEnabled(row.id, !row.advance_reminders_enabled),
                          )
                        }
                      />
                    </td>
                    <td className="border-b border-outline-variant/15 px-3 py-3 align-middle">
                      <ToggleCell
                        enabled={row.return_reminders_enabled}
                        disabled={locked || !canEditReturnReminders}
                        isPending={pendingKey === returnKey}
                        saved={savedKey === returnKey}
                        hint={
                          locked
                            ? lockedHint
                            : !canEditReturnReminders
                              ? 'Recurso Pro'
                              : undefined
                        }
                        label={`Retornos pós-consulta para ${row.name}`}
                        onChange={() =>
                          runToggle(
                            returnKey,
                            row.id,
                            { return_reminders_enabled: !row.return_reminders_enabled },
                            { return_reminders_enabled: row.return_reminders_enabled },
                            () => setProfessionalReturnRemindersEnabled(row.id, !row.return_reminders_enabled),
                          )
                        }
                      />
                    </td>
                    <td className="border-b border-outline-variant/15 px-3 py-3 align-middle">
                      <ToggleCell
                        enabled={row.agenda_preview_enabled}
                        disabled={locked || !canEditAgendaPreview}
                        isPending={pendingKey === agendaKey}
                        saved={savedKey === agendaKey}
                        hint={
                          locked
                            ? lockedHint
                            : !canEditAgendaPreview
                              ? 'Recurso Pro'
                              : undefined
                        }
                        label={`Aviso de agenda para ${row.name}`}
                        onChange={() =>
                          runToggle(
                            agendaKey,
                            row.id,
                            { agenda_preview_enabled: !row.agenda_preview_enabled },
                            { agenda_preview_enabled: row.agenda_preview_enabled },
                            () => setProfessionalAgendaPreviewEnabled(row.id, !row.agenda_preview_enabled),
                          )
                        }
                      />
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>

      {transactionalModalRow ? (
        <ProfessionalTransactionalSettingsModal
          open
          professionalId={transactionalModalRow.id}
          professionalName={transactionalModalRow.name}
          initial={transactionalModalRow.transactional}
          disabled={!transactionalModalRow.booking_notifications_enabled}
          onClose={() => setTransactionalModalRowId(null)}
          onSaved={(transactional) => patchRow(transactionalModalRow.id, { transactional })}
        />
      ) : null}
    </>
  )
}
