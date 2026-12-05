'use client'

import {
  X, CheckCircle2, Printer, FileText, Download, Mail, Clock,
  CalendarDays, UserCircle2, } from 'lucide-react'
import type { BookingRequest } from '@/lib/actions/booking-request'

interface Props {
  request: BookingRequest
  onClose: () => void
}

const PLACEHOLDER_ACTIONS = [
  { icon: Printer,    label: 'Imprimir resumo',        sublabel: 'Em breve' },
  { icon: FileText,   label: 'Gerar relatório',         sublabel: 'Em breve' },
  { icon: Download,   label: 'Exportar PDF',            sublabel: 'Em breve' },
  { icon: Mail,       label: 'Enviar por e-mail',       sublabel: 'Em breve' },
]

export function SessionSummaryModal({ request, onClose }: Props) {
  const dateLabel = request.preferred_date
    ? new Date(request.preferred_date + 'T00:00:00').toLocaleDateString('pt-BR', {
        weekday: 'long', day: '2-digit', month: 'long', year: 'numeric',
      })
    : '—'

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-md overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-slate-400" />
            <span className="font-semibold text-slate-700 dark:text-slate-200">Sessão concluída</span>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Session info */}
        <div className="px-5 py-4 space-y-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <UserCircle2 className="w-8 h-8 text-slate-300 dark:text-slate-600 flex-shrink-0" />
            <div>
              <p className="font-medium text-slate-800 dark:text-slate-100">{request.patient_name}</p>
              <p className="text-sm text-slate-500 dark:text-slate-400">{request.patient_phone}</p>
            </div>
            <span className="ml-auto inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700">
              <CheckCircle2 className="w-3 h-3" />
              Concluído
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2 text-sm">
            <div className="flex flex-col gap-0.5">
              <span className="text-slate-400 dark:text-slate-500 flex items-center gap-1"><CalendarDays className="w-3.5 h-3.5" /> Data</span>
              <span className="font-medium text-slate-700 dark:text-slate-200 capitalize">{dateLabel}</span>
            </div>
            <div className="flex flex-col gap-0.5">
              <span className="text-slate-400 dark:text-slate-500 flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> Horário</span>
              <span className="font-medium text-slate-700 dark:text-slate-200">{request.preferred_time ?? '—'}</span>
            </div>
            <div className="flex flex-col gap-0.5">
              <span className="text-slate-400 dark:text-slate-500 flex items-center gap-1"> Serviço</span>
              <span className="font-medium text-slate-700 dark:text-slate-200 truncate">{request.service_name ?? '—'}</span>
            </div>
          </div>
        </div>

        {/* Placeholder actions */}
        <div className="px-5 py-4">
          <p className="text-xs font-medium text-slate-400 dark:text-slate-500 uppercase tracking-wide mb-3">Ações</p>
          <div className="grid grid-cols-2 gap-2">
            {PLACEHOLDER_ACTIONS.map(({ icon: Icon, label, sublabel }) => (
              <button
                key={label}
                disabled
                title="Em breve"
                className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-left opacity-60 cursor-not-allowed"
              >
                <Icon className="w-4 h-4 text-slate-400 dark:text-slate-500 flex-shrink-0" />
                <div>
                  <p className="text-sm font-medium text-slate-600 dark:text-slate-300 leading-tight">{label}</p>
                  <p className="text-xs text-slate-400 dark:text-slate-500">{sublabel}</p>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 bg-slate-50 dark:bg-slate-800/40 border-t border-slate-100 dark:border-slate-800">
          <button
            onClick={onClose}
            className="w-full py-2 rounded-lg text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  )
}
