import { Bell } from 'lucide-react'

export const metadata = { title: 'Configurações — Notificações' }

const notifications = [
  {
    id: 'new_request',
    label: 'Nova solicitação de agendamento',
    desc: 'Receba um e-mail sempre que um paciente enviar uma solicitação.',
  },
  {
    id: 'request_confirmed',
    label: 'Agendamento confirmado',
    desc: 'Notificação quando um agendamento for movido para "Agendado".',
  },
  {
    id: 'request_cancelled',
    label: 'Agendamento cancelado',
    desc: 'Notificação quando um paciente cancelar um agendamento.',
  },
  {
    id: 'daily_summary',
    label: 'Resumo diário',
    desc: 'Receba um resumo dos agendamentos do dia todas as manhãs.',
  },
]

export default function NotificacoesPage() {
  return (
    <div className="bg-surface-container-lowest dark:bg-surface-container-lowest rounded-2xl shadow-ambient space-y-6 overflow-hidden">
      {/* Header */}
      <div className="px-6 pt-6 flex items-center gap-3">
        <span className="flex items-center justify-center w-9 h-9 rounded-xl bg-primary-fixed/20 text-primary">
          <Bell className="w-5 h-5" />
        </span>
        <div>
          <h2 className="text-base font-bold text-on-surface">Notificações</h2>
          <p className="text-xs text-on-surface-variant">Controle quais e-mails e alertas você recebe</p>
        </div>
      </div>

      {/* Toggle rows */}
      {notifications.map((n) => (
        <div key={n.id} className="px-6 flex items-center justify-between gap-6">
          <div>
            <p className="text-sm font-semibold text-on-surface">{n.label}</p>
            <p className="text-xs text-on-surface-variant mt-0.5">{n.desc}</p>
          </div>
          {/* Decorative toggle — not wired yet */}
          <button
            type="button"
            disabled
            className="relative inline-flex h-5 w-9 shrink-0 rounded-full bg-surface-container-high border-2 border-transparent cursor-not-allowed opacity-50"
            aria-label={n.label}
          >
            <span className="inline-block h-4 w-4 transform rounded-full bg-white shadow translate-x-0 transition-transform" />
          </button>
        </div>
      ))}

      <div className="px-6 py-4 bg-surface-container-low/60 dark:bg-surface-container-low/60">
        <p className="text-xs text-outline">
          As preferências de notificação serão configuráveis em breve.
        </p>
      </div>
    </div>
  )
}
