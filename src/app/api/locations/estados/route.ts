import { NextResponse } from 'next/server'

const IBGE_ESTADOS =
  'https://servicodados.ibge.gov.br/api/v1/localidades/estados?orderBy=nome'

type IbgeEstado = { id: number; sigla: string; nome: string }

/**
 * Lista UFs (IBGE) — dados públicos, cache 24h.
 */
export async function GET() {
  try {
    const res = await fetch(IBGE_ESTADOS, {
      next: { revalidate: 86_400 },
      signal: AbortSignal.timeout(10_000),
    })
    if (!res.ok) {
      return NextResponse.json({ error: 'Não foi possível carregar estados.' }, { status: 502 })
    }
    const data = (await res.json()) as IbgeEstado[]
    if (!Array.isArray(data)) {
      return NextResponse.json({ error: 'Resposta inválida do IBGE.' }, { status: 502 })
    }
    const estados = data.map((e) => ({
      id: e.id,
      sigla: String(e.sigla ?? '').toUpperCase(),
      nome: String(e.nome ?? '').trim(),
    })).filter((e) => e.sigla && e.nome)
    return NextResponse.json(estados, {
      headers: { 'Cache-Control': 'public, s-maxage=86400' },
    })
  } catch {
    return NextResponse.json({ error: 'Não foi possível carregar estados.' }, { status: 502 })
  }
}
