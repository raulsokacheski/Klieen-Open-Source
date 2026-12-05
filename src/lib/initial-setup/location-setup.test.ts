import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  hasMinimumLocationSetupData,
  isLocationSetupComplete,
  type LocationSetupRow,
} from './location-setup.ts'

const completeRow: LocationSetupRow = {
  name: 'Clínica Exemplo',
  phone: '5511999999999',
  address_street: 'Rua A',
  address_number: '100',
  address_city: 'São Paulo',
  address_state: 'SP',
  latitude: -23.55,
  longitude: -46.63,
  setup_completed_at: null,
}

describe('hasMinimumLocationSetupData', () => {
  it('returns true when required fields and coordinates are present', () => {
    assert.equal(hasMinimumLocationSetupData(completeRow), true)
  })

  it('returns true when google_maps_url is present instead of coordinates', () => {
    assert.equal(
      hasMinimumLocationSetupData({
        ...completeRow,
        latitude: null,
        longitude: null,
        google_maps_url: 'https://maps.google.com/example',
      }),
      true,
    )
  })

  it('returns false when required address fields are missing', () => {
    assert.equal(
      hasMinimumLocationSetupData({
        ...completeRow,
        address_city: '',
      }),
      false,
    )
  })
})

describe('isLocationSetupComplete', () => {
  it('returns true when setup_completed_at is set', () => {
    assert.equal(
      isLocationSetupComplete({
        ...completeRow,
        setup_completed_at: '2026-01-01T00:00:00.000Z',
      }),
      true,
    )
  })

  it('returns true when minimum data exists without setup_completed_at', () => {
    assert.equal(isLocationSetupComplete(completeRow), true)
  })

  it('returns false for empty row', () => {
    assert.equal(isLocationSetupComplete(null), false)
    assert.equal(isLocationSetupComplete({}), false)
  })
})
