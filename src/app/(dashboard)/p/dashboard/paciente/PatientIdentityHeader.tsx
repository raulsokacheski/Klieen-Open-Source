'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { Link2, Play, Users2 } from 'lucide-react'
import type { ActiveSession } from '@/lib/actions/booking-request'
import { startSession } from '@/lib/actions/booking-request'
import { publishAttendanceLiveEvent } from '@/lib/booking/attendance-live-broadcast'
import {
  WalkInSessionLauncher,
  type WalkInFormOptions,
} from '@/components/walk-in/WalkInSessionLauncher'
import { EditPatientPanel } from '@/app/(dashboard)/p/dashboard/patients/EditPatientPanel'
import { StartAttendanceConfirm, type StartAttendanceBookingRef } from '@/components/atendimento/StartAttendanceConfirm'
import { formatCPF } from '@/lib/validation/br-format'
import type { ClientRecord } from '@/app/(dashboard)/p/dashboard/patients/patient-client-types'
import { formatPhone } from './patient-workspace-status'

type PatientIdentityHeaderProps = {
  client: ClientRecord
  readOnly: boolean
  patientsBasePath: string
  continueSessionId: string | null
  startBooking?: StartAttendanceBookingRef | null
  walkInFormOptions: WalkInFormOptions
  activeSession: ActiveSession | null
  isTempProfessional: boolean
  onUnifyClick: () => void
}

function initialsFromName(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase()
}

const secondaryBtnClass =
  'inline-flex h-11 w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-outline-variant/50 bg-surface px-3 text-xs font-semibold text-on-surface transition-colors hover:bg-surface-container sm:h-10 sm:w-auto'

const primaryBtnClass =
  'h-12 w-full justify-center font-bold shadow-sm shadow-primary/20 active:scale-[0.99] sm:h-10 sm:w-auto sm:shadow-none'

export function PatientIdentityHeader({
  client,
  readOnly,
  patientsBasePath,
  continueSessionId,
  startBooking = null,
  walkInFormOptions,
  activeSession,
  isTempProfessional,
  onUnifyClick,
}: PatientIdentityHeaderProps) {
  const router = useRouter()
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [startError, setStartError] = useState<string | null>(null)
  const [isStarting, startStartTransition] = useTransition()
  const initials = initialsFromName(client.name)
  const phoneLabel = formatPhone(client.phone)
  const cpfLabel =
    client.hasCpf && client.cpfDigits ? formatCPF(client.cpfDigits) : null
  const showUnify = Boolean(client.businessPatientId)

  return (
    <section className="rounded-2xl border border-outline-variant/40 bg-surface-container-lowest p-4 shadow-sm sm:p-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between sm:gap-5">
        <div className="flex min-w-0 items-start gap-3 sm:items-center">
          <div
            className="flex h-12 w-12 shrink-0 select-none items-center justify-center rounded-full bg-primary text-sm font-bold tracking-wide text-on-primary sm:h-11 sm:w-11"
            aria-hidden
          >
            {initials}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <h1
                className="max-w-full text-base font-bold leading-snug tracking-tight text-on-surface break-words [overflow-wrap:anywhere] sm:text-lg sm:leading-tight"
                title={client.name}
              >
                {client.name}
              </h1>
              {client.isManual ? (
                <span className="rounded-md bg-surface-container-high px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-on-surface-variant">
                  Manual
                </span>
              ) : null}
              {client.isDependent ? (
                <span className="inline-flex items-center gap-1 rounded-md bg-surface-container-high px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-on-surface-variant">
                  <Users2 className="h-3 w-3" aria-hidden />
                  {client.dependentLabel ?? 'Dependente'}
                </span>
              ) : null}
            </div>
            <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm leading-snug text-on-surface-variant">
              {phoneLabel ? <span className="tabular-nums">{phoneLabel}</span> : null}
              {phoneLabel && cpfLabel ? (
                <span className="text-outline/60" aria-hidden>
                  ·
                </span>
              ) : null}
              {cpfLabel ? <span className="tabular-nums">{cpfLabel}</span> : null}
            </p>
          </div>
        </div>

        {!readOnly ? (
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:items-end">
            <div
              className={`grid w-full gap-2 sm:flex sm:w-auto sm:justify-end ${
                showUnify ? 'grid-cols-2' : 'grid-cols-1'
              }`}
            >
              <EditPatientPanel
                patientName={client.name}
                patientPhone={client.phone}
                cpfDigits={client.cpfDigits}
                city={client.city}
                businessPatientId={client.businessPatientId}
                manualPatientId={client.manualId}
                patientsBasePath={patientsBasePath}
                triggerClassName={secondaryBtnClass}
              />
              {showUnify ? (
                <button
                  type="button"
                  onClick={onUnifyClick}
                  className={secondaryBtnClass}
                >
                  <Link2 className="h-3.5 w-3.5 shrink-0" aria-hidden />
                  Unificar
                </button>
              ) : null}
            </div>

            {continueSessionId ? (
              <Link
                href={`/p/atendimento/${continueSessionId}`}
                className={`inline-flex items-center gap-2 rounded-xl bg-primary px-4 text-sm text-on-primary transition-colors hover:bg-primary/90 ${primaryBtnClass}`}
              >
                <Play className="h-4 w-4 fill-on-primary" aria-hidden />
                Continuar atendimento
              </Link>
            ) : startBooking ? (
              <button
                type="button"
                onClick={() => {
                  setStartError(null)
                  setConfirmOpen(true)
                }}
                className={`inline-flex cursor-pointer items-center gap-2 rounded-xl bg-primary px-4 text-sm text-on-primary transition-colors hover:bg-primary/90 ${primaryBtnClass}`}
              >
                <Play className="h-4 w-4 fill-on-primary" aria-hidden />
                Iniciar atendimento
              </button>
            ) : (
              <WalkInSessionLauncher
                variant="inline"
                allowWalkIn={!isTempProfessional}
                formOptions={walkInFormOptions}
                activeSession={activeSession}
                initialPatientName={client.name}
                initialPatientPhone={client.phone}
                className={primaryBtnClass}
              />
            )}
          </div>
        ) : null}
      </div>
      {confirmOpen && startBooking ? (
        <StartAttendanceConfirm
          patientName={client.name}
          booking={startBooking}
          isPending={isStarting}
          error={startError}
          onConfirm={() => {
            const bookingId = startBooking.id
            startStartTransition(async () => {
              const res = await startSession(bookingId)
              if (res.error) {
                setStartError(res.error)
                return
              }
              publishAttendanceLiveEvent({ type: 'started', bookingId })
              setConfirmOpen(false)
              router.push(`/p/atendimento/${bookingId}`)
            })
          }}
          onCancel={() => {
            if (isStarting) return
            setConfirmOpen(false)
            setStartError(null)
          }}
        />
      ) : null}
    </section>
  )
}
