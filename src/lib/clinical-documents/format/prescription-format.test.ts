import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import {
  ADD_DIOPTER_MAX,
  ADD_DIOPTER_MIN,
  diopterWheelOptions,
  formatAxisDisplay,
  formatDiopterFocusedDisplay,
  formatPhoneMask,
  formatSphericalDisplay,
  normalizeAdd,
  normalizeAxis,
  normalizeCylindrical,
  normalizeSpherical,
  sanitizeAxisWhileTyping,
  sanitizeDiopterWhileTyping,
  stepDiopterValue,
  toggleDiopterSign,
  toggleUncertainMark,
} from '@/lib/clinical-documents/format/prescription-format'

describe('formatPhoneMask', () => {
  it('formata celular local com 11 dígitos', () => {
    assert.equal(formatPhoneMask('11999887766'), '(11) 99988-7766')
  })

  it('remove DDI 55 antes de formatar', () => {
    assert.equal(formatPhoneMask('5511999887766'), '(11) 99988-7766')
    assert.equal(formatPhoneMask('551133334444'), '(11) 3333-4444')
  })
})

describe('notas clínicas em células de grau', () => {
  it('mantém ? e texto curto quando allowClinicalNotes', () => {
    assert.equal(normalizeSpherical('?', true), '?')
    assert.equal(normalizeSpherical('NI', true), 'NI')
    assert.equal(normalizeCylindrical('?', true), '?')
    assert.equal(normalizeAdd('?', true), '?')
    assert.equal(normalizeAxis('?', true), '?')
    assert.equal(normalizeSpherical('-2.00', true), '-2.00')
    assert.equal(normalizeAxis('90', true), '90')
  })

  it('mantém grau com ? (ex.: -1,00?) quando allowClinicalNotes', () => {
    assert.equal(normalizeSpherical('-1,00?', true), '-1.00?')
    assert.equal(normalizeSpherical('-1.00?', true), '-1.00?')
    assert.equal(normalizeCylindrical('-0.75?', true), '-0.75?')
    assert.equal(normalizeAdd('2,00?', true), '2.00?')
    assert.equal(normalizeAxis('90?', true), '90?')
    assert.equal(toggleUncertainMark('-1.00'), '-1.00?')
    assert.equal(toggleUncertainMark('-1.00?'), '-1.00')
  })

  it('apaga notas quando allowClinicalNotes está desligado (RX final)', () => {
    assert.equal(normalizeSpherical('?'), '')
    assert.equal(normalizeSpherical('NI'), '')
    assert.equal(normalizeSpherical('-1.00?'), '-1.00')
    assert.equal(normalizeCylindrical('?'), '')
    assert.equal(normalizeAdd('?'), '')
    assert.equal(normalizeAxis('?'), '')
  })

  it('exibe ? e notas na impressão sem formatar como dioptria', () => {
    assert.equal(formatSphericalDisplay('?'), '?')
    assert.equal(formatSphericalDisplay('NI'), 'NI')
    assert.equal(formatSphericalDisplay('-2.00'), '-2,00')
    assert.equal(formatSphericalDisplay('-1.00?'), '-1,00?')
    assert.equal(formatAxisDisplay('?'), '?')
    assert.equal(formatAxisDisplay('90'), '90º')
    assert.equal(formatAxisDisplay('90?'), '90º?')
    assert.equal(formatDiopterFocusedDisplay('?'), '?')
    assert.equal(formatDiopterFocusedDisplay('-1.00?'), '-1,00?')
  })

  it('não stripa ? durante a digitação com notas clínicas', () => {
    assert.equal(sanitizeDiopterWhileTyping('?', true), '?')
    assert.equal(sanitizeDiopterWhileTyping('1,50', true), '1.50')
    assert.equal(sanitizeDiopterWhileTyping('-1,00?', true), '-1.00?')
    assert.equal(sanitizeAxisWhileTyping('?', true), '?')
    assert.equal(sanitizeAxisWhileTyping('90', true), '90')
    assert.equal(sanitizeAxisWhileTyping('90?', true), '90?')
  })
})

describe('toggleDiopterSign', () => {
  it('inverte positivo e negativo e trata rascunho vazio', () => {
    assert.equal(toggleDiopterSign(''), '-')
    assert.equal(toggleDiopterSign('-'), '')
    assert.equal(toggleDiopterSign('1.50'), '-1.50')
    assert.equal(toggleDiopterSign('-1.50'), '1.50')
    assert.equal(toggleDiopterSign('1,50'), '-1.50')
    assert.equal(toggleDiopterSign('-1.00?'), '1.00?')
  })

  it('não altera notas clínicas que não são dioptria', () => {
    assert.equal(toggleDiopterSign('NI'), 'NI')
    assert.equal(toggleDiopterSign('?'), '?')
  })
})

describe('normalizeAdd', () => {
  it('aceita ADD picada de +0,25 a +6,00', () => {
    assert.equal(normalizeAdd('0,25'), '0.25')
    assert.equal(normalizeAdd('+1.50'), '1.50')
    assert.equal(normalizeAdd('6'), '6.00')
    assert.equal(normalizeAdd('6,00'), '6.00')
  })

  it('arredonda para passo de 0,25 e limita o intervalo', () => {
    assert.equal(normalizeAdd('1,10'), '1.00')
    assert.equal(normalizeAdd('1,13'), '1.25')
    assert.equal(normalizeAdd('7'), '6.00')
    assert.equal(normalizeAdd('0'), '')
    assert.equal(normalizeAdd('0,10'), '')
  })
})

describe('stepDiopterValue (add)', () => {
  it('sobe e desce em 0,25 dentro do intervalo de ADD', () => {
    assert.equal(stepDiopterValue('', 1, 'add'), '0.25')
    assert.equal(stepDiopterValue('0.25', 1, 'add'), '0.50')
    assert.equal(stepDiopterValue('0.25', -1, 'add'), '')
    assert.equal(stepDiopterValue('6.00', 1, 'add'), '6.00')
  })
})

describe('diopterWheelOptions (add)', () => {
  it('gera roleta de +0,25 a +6,00 em 0,25', () => {
    const options = diopterWheelOptions('add')
    assert.equal(options[0], ADD_DIOPTER_MAX.toFixed(2))
    assert.equal(options[options.length - 1], ADD_DIOPTER_MIN.toFixed(2))
    assert.equal(options.length, 24)
    assert.ok(options.includes('0.25'))
    assert.ok(options.includes('2.25'))
    assert.ok(options.includes('6.00'))
    assert.equal(options.includes('0.00'), false)
  })

  it('inclui ? na roleta da objetiva/afinamento', () => {
    const spherical = diopterWheelOptions('spherical', true)
    assert.ok(spherical.includes('?'))
    assert.ok(spherical.indexOf('?') === spherical.indexOf('0.00') + 1)
    const add = diopterWheelOptions('add', true)
    assert.equal(add[add.length - 1], '?')
  })
})
