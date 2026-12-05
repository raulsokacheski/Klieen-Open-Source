import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { buildRowExpr, parseSelectList, type ForeignKey } from './pg-postgrest'

const fks: ForeignKey[] = [
  {
    fromTable: 'business_professionals',
    fromCol: 'business_id',
    toTable: 'businesses',
    toCol: 'id',
    fromUnique: false,
  },
  {
    fromTable: 'business_subscriptions',
    fromCol: 'plan_id',
    toTable: 'subscription_plans',
    toCol: 'id',
    fromUnique: false,
  },
  {
    fromTable: 'business_subscriptions',
    fromCol: 'business_id',
    toTable: 'businesses',
    toCol: 'id',
    fromUnique: true,
  },
]

describe('buildRowExpr', () => {
  it('trata tabela:coluna_fk como vínculo, não como nome de tabela', () => {
    const fields = parseSelectList('businesses:business_id(id, name)')
    const built = buildRowExpr('business_professionals', 't', fields, fks)
    assert.match(built.expr, /public\."businesses"/)
    assert.match(built.expr, /'businesses'/)
    assert.doesNotMatch(built.expr, /public\."business_id"/)
  })

  it('trata apelido:tabela como hoje', () => {
    const fields = parseSelectList('plan:subscription_plans(slug, name)')
    const built = buildRowExpr('business_subscriptions', 't', fields, fks)
    assert.match(built.expr, /public\."subscription_plans"/)
    assert.match(built.expr, /'plan'/)
  })
})
