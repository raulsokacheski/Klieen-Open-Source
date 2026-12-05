import { maskCardExpiryInput } from '@/lib/billing/card-expiry'

export type Step = 1 | 2 | 3

export type DadosForm = {
  nome: string
  cpf: string
  telefone: string
}

export type EnderecoForm = {
  cep: string
  rua: string
  numero: string
  complemento: string
  bairro: string
  cidade: string
  estado: string
}

export type PagamentoForm = {
  method: 'PIX' | 'CREDIT_CARD'
  cardNumber: string
  cardName: string
  cardExpiry: string
  cardCvv: string
}

export function paymentMethodLabel(method: 'PIX' | 'CREDIT_CARD'): string {
  return method === 'PIX' ? 'Pix' : 'cartão de crédito'
}

export function maskCardNumber(raw: string) {
  const d = raw.replace(/\D/g, '').slice(0, 16)
  return d.replace(/(.{4})/g, '$1 ').trim()
}

export function maskCardExpiry(raw: string) {
  return maskCardExpiryInput(raw)
}

export function formatEnderecoResumo(endereco: EnderecoForm): string {
  const parts = [
    [endereco.rua, endereco.numero].filter(Boolean).join(', '),
    endereco.complemento.trim(),
    endereco.bairro.trim(),
    [endereco.cidade, endereco.estado].filter(Boolean).join(' — '),
    endereco.cep.trim(),
  ].filter(Boolean)
  return parts.join(' · ')
}

function cardDisplayNumber(n: string) {
  const d = n.replace(/\D/g, '').padEnd(16, '•')
  return `${d.slice(0, 4)} ${d.slice(4, 8)} ${d.slice(8, 12)} ${d.slice(12)}`
}

function detectCardBrand(n: string) {
  const d = n.replace(/\D/g, '')
  if (/^4/.test(d)) return 'VISA'
  if (/^5[1-5]|^2[2-7]/.test(d)) return 'MASTERCARD'
  if (/^3[47]/.test(d)) return 'AMEX'
  return null
}

export function CreditCardVisual({
  number,
  name,
  expiry,
  cvv,
  flipped,
}: {
  number: string
  name: string
  expiry: string
  cvv: string
  flipped: boolean
}) {
  const brand = detectCardBrand(number)
  return (
    <div style={{ width: '100%', maxWidth: 320, height: 190, perspective: 1000, margin: '0 auto 24px' }}>
      <div
        style={{
          width: '100%',
          height: '100%',
          position: 'relative',
          transformStyle: 'preserve-3d',
          transition: 'transform 0.7s cubic-bezier(0.4,0,0.2,1)',
          transform: flipped ? 'rotateY(180deg)' : 'rotateY(0deg)',
        }}
      >
        <div
          style={{
            position: 'absolute',
            inset: 0,
            borderRadius: 16,
            padding: '18px 20px',
            background: 'linear-gradient(135deg, #005061 0%, #18697d 60%, #3f665c 100%)',
            color: '#fff',
            backfaceVisibility: 'hidden',
            boxShadow: '0 16px 40px rgba(0,80,97,0.35)',
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
            <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: 2, opacity: 0.6 }}>KLIEEN</span>
            {brand ? <span style={{ fontSize: 11, fontWeight: 800 }}>{brand}</span> : null}
          </div>
          <div style={{ fontSize: 15, letterSpacing: 2.5, fontFamily: '"Courier New", monospace', marginBottom: 10 }}>
            {cardDisplayNumber(number)}
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 'auto' }}>
            <div style={{ fontSize: 11, textTransform: 'uppercase', fontFamily: '"Courier New", monospace' }}>
              {name || 'NOME NO CARTÃO'}
            </div>
            <div style={{ fontSize: 11, fontFamily: '"Courier New", monospace' }}>{expiry || 'MM/AA'}</div>
          </div>
        </div>
        <div
          style={{
            position: 'absolute',
            inset: 0,
            borderRadius: 16,
            background: '#011a20',
            backfaceVisibility: 'hidden',
            transform: 'rotateY(180deg)',
          }}
        >
          <div style={{ height: 36, background: '#1a1a1a', marginTop: 26 }} />
          <div
            style={{
              margin: '14px 20px',
              height: 32,
              background: '#fff',
              borderRadius: 4,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'flex-end',
              paddingRight: 10,
            }}
          >
            <span style={{ color: '#191c1f', fontWeight: 700, fontFamily: '"Courier New", monospace' }}>
              {cvv || '•••'}
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}
