import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { whatsAppTextHasMapsLink } from './maps-link-preview.ts'

describe('whatsAppTextHasMapsLink', () => {
  it('reconhece o link cid do Maps', () => {
    assert.equal(
      whatsAppTextHasMapsLink(
        'Avenida Antonio Cunha, 2\nhttps://www.google.com/maps?cid=9954366980144893419',
      ),
      true,
    )
  })

  it('reconhece short link', () => {
    assert.equal(whatsAppTextHasMapsLink('Veja: https://maps.app.goo.gl/abc'), true)
  })

  it('ignora texto sem Maps', () => {
    assert.equal(whatsAppTextHasMapsLink('Consulta amanhã às 08:00'), false)
  })
})
