'use client'

import Image from 'next/image'
import type { ReactNode } from 'react'

const SAMPLE_TEMPLATE_VARS: Record<string, string> = {
  business_name: 'Clinica Visao Center',
  patient_name: 'Maria Silva',
  patient_phone: '(11) 98888-7777',
  patient_email: 'maria.silva@email.com',
  patient_birth_date: '12/03/1992',
  patient_convenio: 'Unimed',
  professional_name: 'Dra. Ana Costa',
  professional_phone: '(11) 97777-6666',
  professional_email: 'ana.costa@clinicavisao.com',
  service_name: 'Consulta Optometrica',
  service_duration_min: '45',
  service_price_brl: 'R$ 180,00',
  service_price_cents: '18000',
  preferred_date: '30 de maio (sábado)',
  preferred_time: '14:30',
  location_name: 'Unidade Centro',
  location_maps_or_address:
    'Rua Exemplo, 100 — Centro, Curitiba - PR\nhttps://maps.app.goo.gl/exemplo',
  location_maps_url: 'https://maps.app.goo.gl/exemplo',
  location_address_formatted: 'Rua das Flores, 123 - Centro',
  previous_preferred_date: '29 de maio (sexta-feira)',
  previous_preferred_time: '10:00',
  new_preferred_date: '30 de maio (sábado)',
  new_preferred_time: '14:30',
  delivery_error: 'Numero sem WhatsApp ativo',
  booking_request_id: 'BK-2026-000123',
  summary_pt: 'Pedido recebido e em analise',
  notes: 'Cliente prefere atendimento a tarde',
  status: 'pending',
  target_date: '2026-06-23',
  target_date_label: '23 de junho (segunda-feira)',
  appointment_count: '20',
  appointment_count_label: '20 atendimentos',
  time_ranges_label: '9h às 12h e 13h às 18h',
  period_label: '6 meses',
  due_date: '19 de dezembro (sábado)',
  interval_months: '6',
  public_booking_url: 'https://agenda.exemplo.com/minha-clinica',
}

function renderTemplatePreview(template: string): string {
  return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, varName: string) => {
    return SAMPLE_TEMPLATE_VARS[varName] ?? `{{${varName}}}`
  })
}

function renderInlineWhatsAppFormatting(text: string): ReactNode[] {
  const tokens = text.split(/(\*[^*\n]+\*|_[^_\n]+_|~[^~\n]+~|```[^`\n]+```)/g).filter(Boolean)
  return tokens.map((token, index) => {
    if (/^\*[^*\n]+\*$/.test(token)) {
      return <strong key={`b-${index}`}>{token.slice(1, -1)}</strong>
    }
    if (/^_[^_\n]+_$/.test(token)) {
      return <em key={`i-${index}`}>{token.slice(1, -1)}</em>
    }
    if (/^~[^~\n]+~$/.test(token)) {
      return <span key={`s-${index}`} className="line-through">{token.slice(1, -1)}</span>
    }
    if (/^```[^`\n]+```$/.test(token)) {
      return (
        <code key={`c-${index}`} className="rounded bg-black/10 px-1 py-0.5 font-mono text-[12px]">
          {token.slice(3, -3)}
        </code>
      )
    }
    return <span key={`t-${index}`}>{token}</span>
  })
}

function renderWhatsAppMessage(text: string): ReactNode {
  const lines = text.split('\n')
  return lines.map((line, lineIndex) => (
    <span key={`l-${lineIndex}`}>
      {renderInlineWhatsAppFormatting(line)}
      {lineIndex < lines.length - 1 ? <br /> : null}
    </span>
  ))
}

export function BookingTemplateWhatsAppPreview({ template }: { template: string }) {
  const previewText = renderTemplatePreview(template)

  return (
    <aside className="rounded-2xl border border-outline-variant/35 bg-surface-container-low p-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-on-surface-variant">Preview da mensagem</p>

      <div className="mt-2 overflow-hidden rounded-2xl border border-outline-variant/30 bg-[#e5ddd5]">
        <div className="flex items-center gap-2 border-b border-black/10 bg-[#075e54] px-3 py-2 text-white">
          <div className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-full bg-white">
            <Image
              src="/brand/icon-klieen.svg"
              alt="Klieen"
              width={26}
              height={26}
              className="h-6 w-6"
            />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">Klieen</p>
            <p className="text-[11px] text-white/80">online</p>
          </div>
        </div>

        <div className="space-y-2 p-3">
          <div className="ml-auto max-w-[92%] rounded-xl rounded-tr-sm bg-[#dcf8c6] px-3 py-2 text-[13px] leading-relaxed text-[#111b21] shadow-sm">
            <p className="break-words">{renderWhatsAppMessage(previewText)}</p>
            <p className="mt-1 text-right text-[10px] text-black/45">09:13</p>
          </div>
        </div>
      </div>
    </aside>
  )
}
