import { AlertCircle } from 'lucide-react'

type Props = {
  failed?: boolean
  className?: string
  compact?: boolean
}

/** Aviso quando a confirmação WhatsApp (`booking_accepted`) não chegou ao paciente. */
export function BookingConfirmationWhatsAppAlert({ failed, className = '', compact = false }: Props) {
  if (!failed) return null

  return (
    <p
      className={[
        'flex items-start gap-1.5 text-error leading-snug',
        compact ? 'text-[10px]' : 'text-[11px]',
        className,
      ].join(' ')}
      role="status"
    >
      <AlertCircle className={compact ? 'mt-px h-3 w-3 shrink-0' : 'mt-0.5 h-3.5 w-3.5 shrink-0'} aria-hidden />
      <span>Confirmação WhatsApp não enviada ao paciente.</span>
    </p>
  )
}
