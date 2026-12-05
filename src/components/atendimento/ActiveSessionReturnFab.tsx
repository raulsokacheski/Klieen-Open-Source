'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Radio } from 'lucide-react'
import type { ActiveSession } from '@/lib/actions/booking-request'

type Props = {
  session: ActiveSession
}

/**
 * Atalho para retornar ao atendimento em andamento (mobile + desktop).
 * Fica à direita, acima do FAB `+` na agenda; some na própria tela de atendimento.
 */
export function ActiveSessionReturnFab({ session }: Props) {
  const pathname = usePathname()

  if (pathname.startsWith('/p/atendimento')) return null

  const onAgenda = pathname.startsWith('/p/dashboard/agenda')
  /** Na agenda: acima do AgendaQuickActionsFab. Nas demais telas: canto inferior direito. */
  const positionClass = onAgenda
    ? [
        'right-4 bottom-[calc(5.5rem+4.5rem+env(safe-area-inset-bottom,0px))]',
        // Desktop: acima do + em md:bottom-6 (h-14 ≈ 3.5rem + gap)
        'md:right-6 md:bottom-[calc(1.5rem+3.5rem+0.75rem)]',
      ].join(' ')
    : [
        'right-4 bottom-[calc(1rem+4.5rem+env(safe-area-inset-bottom,0px))]',
        'md:right-6 md:bottom-6',
      ].join(' ')

  const firstName = session.patient_name.split(' ')[0] || session.patient_name

  return (
    <Link
      href={`/p/atendimento/${session.id}`}
      title={`Voltar ao atendimento de ${session.patient_name}`}
      aria-label={`Voltar ao atendimento de ${session.patient_name}`}
      className={[
        'fixed z-[45] inline-flex h-14 w-14 items-center justify-center rounded-full',
        'bg-secondary text-on-secondary shadow-[0_16px_40px_rgba(0,80,97,0.22)]',
        'transition-all hover:brightness-110 cursor-pointer',
        positionClass,
      ].join(' ')}
    >
      <span className="relative flex shrink-0">
        <span className="absolute inline-flex h-full w-full rounded-full bg-on-secondary/40 opacity-75 animate-ping" />
        <Radio className="relative h-6 w-6" aria-hidden />
      </span>
      <span className="sr-only">Em atendimento: {firstName}</span>
    </Link>
  )
}
