import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import {
  isPublicBookableService,
  onlyPublicBookableServices,
  PUBLIC_BOOKABLE_SERVICE_SQL,
} from './public-bookable-service'

describe('serviço visível no link', () => {
  it('exige ativo e página pública', () => {
    assert.equal(isPublicBookableService({ is_active: true, show_on_public_page: true }), true)
    assert.equal(isPublicBookableService({ is_active: true, show_on_public_page: false }), false)
    assert.equal(isPublicBookableService({ is_active: false, show_on_public_page: true }), false)
    assert.equal(isPublicBookableService(null), false)
  })

  it('aplica os mesmos filtros na query e no SQL', () => {
    const calls: Array<[string, unknown]> = []
    const query = {
      eq(column: string, value: unknown) {
        calls.push([column, value])
        return this
      },
    }
    onlyPublicBookableServices(query)
    assert.deepEqual(calls, [
      ['is_active', true],
      ['show_on_public_page', true],
    ])
    assert.equal(PUBLIC_BOOKABLE_SERVICE_SQL, 'is_active = true AND show_on_public_page = true')
  })
})
