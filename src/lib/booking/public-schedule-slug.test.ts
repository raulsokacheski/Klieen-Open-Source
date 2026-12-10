import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  buildScheduleSlugRegistry,
  resolvePublicSchedulePrefillTokens,
  slugifyScheduleToken,
} from '@/lib/booking/public-schedule-slug'
import { buildPublicSchedulePath, parsePublicScheduleSearchParams } from '@/lib/booking/public-schedule-url'

describe('public schedule friendly slugs', () => {
  it('slugifyScheduleToken normaliza acentos e espaços', () => {
    assert.equal(slugifyScheduleToken('Dr. João Silva'), 'dr-joao-silva')
  })

  it('resolve slugs de volta para ids', () => {
    const registry = buildScheduleSlugRegistry({
      professionals: [
        { id: 'p1', name: 'Maria Santos' },
        { id: 'p2', name: 'Maria Santos' },
      ],
      locations: [{ id: 'l1', name: 'Centro' }],
      services: [{ id: 's1', name: 'Consulta' }],
    })

    assert.equal(registry.professionals.idToSlug.p1, 'maria-santos')
    assert.equal(registry.professionals.idToSlug.p2, 'maria-santos-2')

    const resolved = resolvePublicSchedulePrefillTokens(
      {
        professionalId: 'maria-santos-2',
        locationId: 'centro',
        serviceId: 'consulta',
        preferredDate: '2026-06-23',
      },
      registry,
    )

    assert.deepEqual(resolved, {
      professionalId: 'p2',
      locationId: 'l1',
      serviceId: 's1',
      preferredDate: '2026-06-23',
      lockPreferredDate: null,
      showServicePrice: null,
    })
  })

  it('buildPublicSchedulePath usa slugs quando registry informado', () => {
    const registry = buildScheduleSlugRegistry({
      professionals: [{ id: 'p1', name: 'Ana Lima' }],
      locations: [{ id: 'l1', name: 'Matriz' }],
      services: [{ id: 's1', name: 'Exame' }],
    })

    const path = buildPublicSchedulePath(
      'minha-clinica',
      {
        professionalId: 'p1',
        locationId: 'l1',
        serviceId: 's1',
        preferredDate: '2026-06-23',
      },
      registry,
    )

    assert.equal(
      path,
      '/minha-clinica/schedule?profissional=ana-lima&unidade=matriz&servico=exame&data=2026-06-23',
    )
  })

  it('buildPublicSchedulePath inclui data_fixa quando a data está bloqueada', () => {
    const path = buildPublicSchedulePath('minha-clinica', {
      professionalId: 'p1',
      preferredDate: '2026-06-23',
      lockPreferredDate: true,
    })

    assert.equal(path, '/minha-clinica/schedule?profissional=p1&data=2026-06-23&data_fixa=1')
  })

  it('omite preco na URL quando o valor deve aparecer', () => {
    const path = buildPublicSchedulePath('minha-clinica', {
      serviceId: 's1',
      showServicePrice: true,
    })
    assert.equal(path, '/minha-clinica/schedule?servico=s1')
  })

  it('grava preco=0 quando o link esconde o valor', () => {
    const path = buildPublicSchedulePath('minha-clinica', {
      serviceId: 's1',
      showServicePrice: false,
    })
    assert.equal(path, '/minha-clinica/schedule?servico=s1&preco=0')
  })

  it('lê preco=0 da query', () => {
    const parsed = parsePublicScheduleSearchParams({ servico: 'exame', preco: '0' })
    assert.equal(parsed.serviceId, 'exame')
    assert.equal(parsed.showServicePrice, false)
  })

  it('slug de serviço de campanha deve usar o mesmo registry da página pública (homônimos)', () => {
    const allActiveServices = [
      { id: 'svc-15', name: 'Consulta de Rotina' },
      { id: 'svc-30', name: 'Consulta de Rotina' },
      { id: 'svc-exam', name: 'Exame de Vista' },
    ]

    const publicRegistry = buildScheduleSlugRegistry({ services: allActiveServices })

    // Subset (só vinculados ao prof. do painel + campanha) gerava slug errado no link.
    const panelSubsetRegistry = buildScheduleSlugRegistry({
      services: [
        { id: 'svc-exam', name: 'Exame de Vista' },
        { id: 'svc-30', name: 'Consulta de Rotina' },
      ],
    })

    const wrongCampaignSlug = panelSubsetRegistry.services.idToSlug['svc-30']
    assert.equal(wrongCampaignSlug, 'consulta-de-rotina')
    assert.equal(publicRegistry.services.slugToId[wrongCampaignSlug], 'svc-15')

    const correctCampaignSlug = publicRegistry.services.idToSlug['svc-30']
    assert.equal(correctCampaignSlug, 'consulta-de-rotina-2')
    assert.equal(publicRegistry.services.slugToId[correctCampaignSlug], 'svc-30')
  })
})
