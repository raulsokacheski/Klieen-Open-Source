import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { postgresPanelRedirect } from './postgres-panel-redirect'

describe('postgresPanelRedirect', () => {
  it('abre o painel real', () => {
    assert.equal(postgresPanelRedirect('/p/dashboard'), null)
    assert.equal(postgresPanelRedirect('/p/dashboard/home'), null)
    assert.equal(postgresPanelRedirect('/b/dashboard'), null)
  })

  it('leva o ensaio antigo para a home do painel', () => {
    assert.equal(postgresPanelRedirect('/painel'), '/p/dashboard/home')
    assert.equal(postgresPanelRedirect('/painel/ficha/11111111-1111-4111-8111-111111111111'), '/p/dashboard/home')
    assert.equal(postgresPanelRedirect('/c/clinica-exemplo'), null)
  })
})
