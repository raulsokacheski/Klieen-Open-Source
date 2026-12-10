import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { formatServicePriceCents } from '@/lib/booking/service-price-display'
import {
  buildPublicScheduleShareContext,
  formatPublicScheduleShareDescription,
  formatPublicScheduleShareTitle,
} from '@/lib/booking/public-schedule-share'

describe('public schedule share preview', () => {
  const base = buildPublicScheduleShareContext({
    business: { name: 'Clínica Visão', avatar_url: 'https://cdn.example/logo.png' },
    schedulePrefill: {
      professionalId: 'p1',
      locationId: 'l1',
      serviceId: 's1',
      preferredDate: '2026-06-25',
      lockPreferredDate: true,
    },
    professionals: [
      {
        id: 'p1',
        name: 'Dra. Ana Lima',
        avatar_url: 'https://cdn.example/ana.jpg',
        specialty: 'Optometrista',
      },
    ],
    locations: [
      {
        id: 'l1',
        name: 'Unidade Centro',
        address_city: 'Curitiba',
        address_state: 'PR',
      },
    ],
    services: [{ id: 's1', name: 'Exame de Vista' }],
  })

  it('monta título com nome do profissional', () => {
    assert.equal(
      formatPublicScheduleShareTitle(base),
      'Agendar com Dra. Ana Lima — Clínica Visão',
    )
  })

  it('monta descrição com serviço, unidade e data fixa', () => {
    const description = formatPublicScheduleShareDescription(base)
    assert.match(description, /Clínica Visão/)
    assert.match(description, /Exame de Vista/)
    assert.match(description, /Unidade Centro/)
    assert.match(description, /Data fixa:/)
  })

  it('usa formato quadrado da logo quando o campo não vem preenchido', () => {
    assert.equal(base.businessAvatarLayout, 'square')
  })

  it('propaga formato retangular da logo do negócio', () => {
    const ctx = buildPublicScheduleShareContext({
      business: {
        name: 'Clínica Visão',
        avatar_url: 'https://cdn.example/logo.png',
        avatar_layout: 'horizontal',
      },
      schedulePrefill: {},
      professionals: [],
      locations: [],
      services: [],
    })
    assert.equal(ctx.businessAvatarLayout, 'horizontal')
    assert.equal(ctx.businessAvatarUrl, 'https://cdn.example/logo.png')
  })

  it('inclui por apenas na descrição quando o serviço de campanha tem preço', () => {
    const ctx = buildPublicScheduleShareContext({
      business: { name: 'Clínica Visão', avatar_url: null },
      schedulePrefill: { serviceId: 's1' },
      professionals: [],
      locations: [],
      services: [{ id: 's1', name: 'Exame Vista', price_cents: 8000, is_campaign_only: true }],
    })
    const description = formatPublicScheduleShareDescription(ctx)
    assert.ok(description.includes('Exame Vista'))
    assert.ok(description.includes(`Por apenas ${formatServicePriceCents(8000)}`))
  })

  it('omite o preço da descrição quando o link pede preco=0', () => {
    const ctx = buildPublicScheduleShareContext({
      business: { name: 'Clínica Visão', avatar_url: null },
      schedulePrefill: { serviceId: 's1', showServicePrice: false },
      professionals: [],
      locations: [],
      services: [{ id: 's1', name: 'Exame Vista', price_cents: 8000, is_campaign_only: true }],
    })
    const description = formatPublicScheduleShareDescription(ctx)
    assert.equal(ctx.showServicePrice, false)
    assert.doesNotMatch(description, /Por apenas/)
    assert.doesNotMatch(description, /R\$/)
  })
})
