import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  buildWhatsAppMapsUrlFromCid,
  buildWhatsAppMapsUrlFromCoords,
  buildWhatsAppMapsUrlFromQuery,
  resolveWhatsAppMapsOrAddress,
  resolveWhatsAppMapsShareUrl,
} from './whatsapp-share-url.ts'

describe('resolveWhatsAppMapsShareUrl', () => {
  it('usa short URL maps.app.goo.gl', () => {
    const url = 'https://maps.app.goo.gl/abc123'
    assert.equal(resolveWhatsAppMapsShareUrl({ googleMapsUrl: url }), url)
  })

  it('com link longo, usa o pino do link e ignora coords do endereço', () => {
    const url =
      'https://www.google.com/maps/place/Foo/@-23.55052,-46.633308,17z/data=!3m1!4b1!4m6!3m5!1s0x94ce'
    assert.equal(
      resolveWhatsAppMapsShareUrl({
        googleMapsUrl: url,
        latitude: -23.55,
        longitude: -46.63,
      }),
      buildWhatsAppMapsUrlFromCoords(-23.55052, -46.633308),
    )
  })

  it('link longo com @coords sem cadastro → URL limpa das coords parseadas', () => {
    const url =
      'https://www.google.com/maps/place/Foo/@-23.55052,-46.633308,17z/data=!3m1!4b1'
    assert.equal(
      resolveWhatsAppMapsShareUrl({ googleMapsUrl: url }),
      buildWhatsAppMapsUrlFromCoords(-23.55052, -46.633308),
    )
  })

  it('iframe com estabelecimento abre o lugar do código, não o centro da câmera', () => {
    const embed =
      'https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3657.1!2d-46.633308!3d-23.55052!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x1%3A0x2a!2s%C3%93tica%20Exemplo!5e0'
    assert.equal(
      resolveWhatsAppMapsShareUrl({
        googleMapsUrl: embed,
        latitude: -23.5,
        longitude: -46.6,
      }),
      buildWhatsAppMapsUrlFromCid('42'),
    )
  })

  it('iframe embed sem estabelecimento usa o centro do mapa, não as coords do endereço', () => {
    const embed =
      'https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3657.1!2d-46.63!3d-23.55'
    assert.equal(
      resolveWhatsAppMapsShareUrl({
        googleMapsUrl: embed,
        latitude: -24.32,
        longitude: -50.62,
      }),
      buildWhatsAppMapsUrlFromCoords(-23.55, -46.63),
    )
  })

  it('nunca devolve output=embed', () => {
    const url =
      'https://www.google.com/maps?q=-23.55052,-46.633308&z=18&output=embed&hl=pt-BR'
    assert.equal(
      resolveWhatsAppMapsShareUrl({ googleMapsUrl: url }),
      buildWhatsAppMapsUrlFromQuery('-23.55052,-46.633308'),
    )
  })

  it('place GPS com tracking sem @coords → busca limpa pelo path', () => {
    const url =
      'https://www.google.com/maps/place/R.+das+Flores,+100+-+Cidade+-+PR/data=!4m2!3m1!1s0x94?utm_source=mstt_1&entry=gps&g_ep=CAES'
    assert.equal(
      resolveWhatsAppMapsShareUrl({ googleMapsUrl: url }),
      buildWhatsAppMapsUrlFromQuery('R. das Flores, 100 - Cidade - PR'),
    )
  })

  it('sem google_maps_url não monta link pelas coords do endereço', () => {
    assert.equal(
      resolveWhatsAppMapsShareUrl({ latitude: -23.55, longitude: -46.63 }),
      null,
    )
  })

  it('retorna null sem maps nem coords', () => {
    assert.equal(resolveWhatsAppMapsShareUrl({}), null)
  })

  it('iframe sem coords → null', () => {
    assert.equal(
      resolveWhatsAppMapsShareUrl({
        googleMapsUrl: 'https://www.google.com/maps/embed?pb=!1m18',
      }),
      null,
    )
  })
})

describe('resolveWhatsAppMapsOrAddress', () => {
  it('junta endereço + maps quando ambos existem', () => {
    const url = 'https://maps.app.goo.gl/xyz'
    assert.equal(
      resolveWhatsAppMapsOrAddress({
        googleMapsUrl: url,
        addressFormatted: 'Rua A, 1 — Centro',
      }),
      'Rua A, 1 — Centro\nhttps://maps.app.goo.gl/xyz',
    )
  })

  it('usa só maps quando não há endereço', () => {
    const url = 'https://maps.app.goo.gl/xyz'
    assert.equal(resolveWhatsAppMapsOrAddress({ googleMapsUrl: url }), url)
  })

  it('usa endereço quando maps indisponível', () => {
    assert.equal(
      resolveWhatsAppMapsOrAddress({
        addressFormatted: 'Rua das Flores, 123 — Centro',
      }),
      'Rua das Flores, 123 — Centro',
    )
  })
})
