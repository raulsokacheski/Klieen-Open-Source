import { NextResponse, type NextRequest } from 'next/server'

import { loadReportContext } from '@/lib/reports/report-context'
import { REPORT_SOURCE_LABELS, type ReportSource } from '@/lib/reports/report-filters'
import { REPORT_EXPORT_LIMIT, loadReportDetails } from '@/lib/reports/report-queries'

export const dynamic = 'force-dynamic'

const STATUS_LABEL: Record<string, string> = {
  pending: 'Pendente',
  contacted: 'Contatado',
  scheduled: 'Agendado',
  done: 'Concluído',
  cancelled: 'Cancelado',
  late: 'Não compareceu',
}

/** Escapa célula CSV (separador ;) e neutraliza injeção de fórmula no Excel/Sheets. */
function cell(v: string | number | null | undefined): string {
  if (v == null) return ''
  let s = String(v)
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`
  if (/[;"\n\r]/.test(s)) s = `"${s.replace(/"/g, '""')}"`
  return s
}

function brDate(iso: string | null): string {
  if (!iso) return ''
  const [y, m, d] = iso.slice(0, 10).split('-')
  return `${d}/${m}/${y}`
}

function brMoney(cents: number | null): string {
  if (cents == null) return ''
  return (cents / 100).toFixed(2).replace('.', ',')
}

/** GET /api/reports/export — CSV dos agendamentos do relatório (mesmos filtros e escopo da página). */
export async function GET(req: NextRequest) {
  const sp: Record<string, string> = {}
  req.nextUrl.searchParams.forEach((value, key) => {
    if (!(key in sp)) sp[key] = value.slice(0, 64)
  })

  let result
  try {
    result = await loadReportContext(sp)
  } catch {
    return NextResponse.json({ error: 'Não foi possível gerar o relatório.' }, { status: 500 })
  }
  if (!result.ok) {
    const status = result.reason === 'no_scope' ? 401 : 403
    return NextResponse.json({ error: 'Sem acesso aos relatórios.' }, { status })
  }

  const { scope, filters } = result.ctx
  let rows
  try {
    rows = await loadReportDetails(scope, filters, { from: filters.from, to: filters.to }, REPORT_EXPORT_LIMIT)
  } catch {
    return NextResponse.json({ error: 'Não foi possível gerar o relatório.' }, { status: 500 })
  }

  const header = [
    'Data',
    'Hora',
    'Paciente',
    'Telefone',
    'Serviço',
    'Profissional',
    'Unidade',
    'Status',
    'Origem',
    'Convênio',
    ...(scope.showRevenue ? ['Cobrança', 'Valor (R$)'] : []),
    'Criado em',
  ]

  const lines = [header.map(cell).join(';')]
  for (const r of rows) {
    lines.push(
      [
        brDate(r.date),
        r.time ?? '',
        r.patientName,
        r.patientPhone,
        r.service,
        r.professional,
        r.location,
        STATUS_LABEL[r.status] ?? r.status,
        REPORT_SOURCE_LABELS[(r.source ?? 'legacy') as ReportSource] ?? '',
        r.convenio ?? 'Particular',
        ...(scope.showRevenue
          ? [
              r.status !== 'done'
                ? ''
                : r.billingCharged === true
                  ? 'Cobrado'
                  : r.billingCharged === false
                    ? 'Sem cobrança'
                    : 'Sem registro',
              r.billingCharged ? brMoney(r.amountCents) : '',
            ]
          : []),
        r.createdAt ? `${brDate(r.createdAt)} ${r.createdAt.slice(11, 16)}` : '',
      ]
        .map(cell)
        .join(';'),
    )
  }

  const body = `﻿${lines.join('\r\n')}\r\n`
  const filename = `relatorio-agendamentos-${filters.from}-a-${filters.to}.csv`
  return new NextResponse(body, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}
