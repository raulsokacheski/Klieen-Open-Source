import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { mapBillingToReceiptPrefill } from '@/lib/clinical-documents/mappers/billing-to-receipt'
import { mapProfessionalToDocumentHeader } from '@/lib/clinical-documents/mappers/professional-header'
import { resolveClinicalRecordLogoUrl } from '@/lib/clinical-documents/mappers/patient-prefill'
import { createEmptyClinicalRecord } from '@/lib/clinical-documents/types/clinical-record'
import { mapFichaToPrescription, mergePrescriptionFromFicha, applyFichaRxOntoPrescription } from '@/lib/clinical-documents/mappers/ficha-to-prescription'
import { createEmptyPrescription, normalizePrescriptionPayload, prescriptionShowsDnpColumn } from '@/lib/clinical-documents/types/prescription'

describe('mapFichaToPrescription', () => {
  it('copia RX final, cabeçalho e rodapé da ficha', () => {
    const ficha = createEmptyClinicalRecord()
    ficha.patient.fullName = 'Maria Souza'
    ficha.paperSize = 'a5'
    ficha.header.professionalName = 'Dr. Teste'
    ficha.finalRx.far.od.spherical = '-1.00'
    ficha.finalRx.observation = 'Usar óculos permanente'
    ficha.conclusion.conduct = 'Conduta interna da ficha'
    ficha.footer.city = 'São Paulo'
    ficha.footer.date = '2026-06-29'

    const rx = mapFichaToPrescription(ficha)

    assert.equal(rx.patient.fullName, 'Maria Souza')
    assert.equal(rx.paperSize, 'a5')
    assert.equal(rx.header.professionalName, 'Dr. Teste')
    assert.equal(rx.far.od.spherical, '-1.00')
    assert.equal(rx.footer.observation, 'Usar óculos permanente')
    assert.equal(rx.footer.city, 'São Paulo')
    assert.equal(rx.footer.date, '2026-06-29')
    assert.equal(rx.nearMode, 'add')
  })

  it('copia nearMode, nearAdd e DNP da ficha (DP total não vai para a receita)', () => {
    const ficha = createEmptyClinicalRecord()
    ficha.finalRx.nearMode = 'add'
    ficha.finalRx.nearAdd = {
      separateEyes: true,
      ao: '',
      od: '+2.00',
      oe: '+2.25',
    }
    ficha.finalRx.glassesOnlyForNear = true
    ficha.dnpDp.od = '32'
    ficha.dnpDp.oe = '32'
    ficha.dnpDp.dp = '64'
    ficha.dnpDp.nearOd = '30'
    ficha.dnpDp.nearOe = '30'
    ficha.dnpDp.nearDp = '60'
    ficha.dnpDp.showOnPrescription = true

    const rx = mapFichaToPrescription(ficha)

    assert.equal(rx.nearMode, 'add')
    assert.equal(rx.nearAdd.od, '+2.00')
    assert.equal(rx.nearAdd.oe, '+2.25')
    assert.equal(rx.nearAdd.separateEyes, true)
    assert.equal(rx.glassesOnlyForNear, true)
    assert.equal(rx.far.od.dnp, '32')
    assert.equal(rx.far.oe.dnp, '32')
    assert.equal(rx.near.od.dnp, '30')
    assert.equal(rx.near.oe.dnp, '30')
    assert.equal(rx.dnpDp?.showOnPrescription, true)
    assert.equal(rx.dnpDp?.dp, '')
    assert.equal(rx.dnpDp?.nearDp, '')
  })

  it('omite DNP na receita quando showOnPrescription é false', () => {
    const ficha = createEmptyClinicalRecord()
    ficha.dnpDp.od = '32'
    ficha.dnpDp.oe = '32'
    ficha.dnpDp.showOnPrescription = false

    const rx = mapFichaToPrescription(ficha)

    assert.equal(rx.far.od.dnp, '')
    assert.equal(rx.far.oe.dnp, '')
    assert.equal(rx.dnpDp, undefined)
  })

  it('exibe coluna DNP na receita quando showOnPrescription é true', () => {
    const rx = mapFichaToPrescription(createEmptyClinicalRecord())
    assert.equal(prescriptionShowsDnpColumn(rx), true)
  })

  it('oculta coluna DNP quando showOnPrescription é false', () => {
    const rx = createEmptyPrescription()
    rx.dnpDp = {
      dp: '',
      nearDp: '',
      showOnPrescription: false,
      toMeasure: false,
    }
    assert.equal(prescriptionShowsDnpColumn(rx), false)
  })

  it('sincroniza DNP da ficha em receita salva não finalizada', () => {
    const ficha = createEmptyClinicalRecord()
    ficha.dnpDp.od = '31'
    ficha.dnpDp.oe = '33'
    ficha.dnpDp.showOnPrescription = true

    const saved = createEmptyPrescription()
    const merged = mergePrescriptionFromFicha(saved, ficha)

    assert.equal(merged.far.od.dnp, '31')
    assert.equal(merged.far.oe.dnp, '33')
    assert.equal(merged.dnpDp?.showOnPrescription, true)
  })

  it('atualiza grau da receita a partir da RX final da ficha', () => {
    const ficha = createEmptyClinicalRecord()
    ficha.finalRx.far.od.spherical = '-2.25'
    ficha.finalRx.far.od.cylindrical = '-0.75'
    ficha.finalRx.far.od.axis = '180'
    ficha.finalRx.nearMode = 'add'
    ficha.finalRx.nearAdd = { separateEyes: false, ao: '+2.00', od: '', oe: '' }
    ficha.finalRx.glassesOnlyForNear = true
    ficha.finalRx.observation = 'Usar óculos permanente'
    ficha.dnpDp.od = '32'
    ficha.dnpDp.oe = '32'
    ficha.dnpDp.showOnPrescription = true

    const saved = createEmptyPrescription()
    saved.far.od.spherical = '-1.00'
    saved.footer.observation = 'Obs. antiga da receita'
    saved.footer.city = 'Curitiba'

    const merged = mergePrescriptionFromFicha(saved, ficha)

    assert.equal(merged.far.od.spherical, '-2.25')
    assert.equal(merged.far.od.cylindrical, '-0.75')
    assert.equal(merged.far.od.axis, '180')
    assert.equal(merged.far.od.dnp, '32')
    assert.equal(merged.nearMode, 'add')
    assert.equal(merged.nearAdd.ao, '+2.00')
    assert.equal(merged.glassesOnlyForNear, true)
    assert.equal(merged.footer.observation, 'Usar óculos permanente')
    assert.equal(merged.footer.city, 'Curitiba')
  })

  it('não apaga grau da receita quando a RX final da ficha está vazia', () => {
    const ficha = createEmptyClinicalRecord()
    ficha.dnpDp.od = '30'
    ficha.dnpDp.oe = '30'
    ficha.dnpDp.showOnPrescription = true

    const saved = createEmptyPrescription()
    saved.far.od.spherical = '-1.50'

    const merged = mergePrescriptionFromFicha(saved, ficha)

    assert.equal(merged.far.od.spherical, '-1.50')
    assert.equal(merged.far.od.dnp, '30')
  })

  it('applyFichaRxOntoPrescription força grau, copia observação e preserva cidade', () => {
    const ficha = createEmptyClinicalRecord()
    ficha.finalRx.far.od.spherical = '-3.00'
    ficha.finalRx.nearMode = 'add'
    ficha.finalRx.nearAdd = { separateEyes: false, ao: '+1.50', od: '', oe: '' }
    ficha.finalRx.observation = 'Obs. da ficha'

    const saved = createEmptyPrescription()
    saved.far.od.spherical = '-0.50'
    saved.footer.observation = 'Obs. da receita'
    saved.footer.city = 'Londrina'

    const applied = applyFichaRxOntoPrescription(saved, ficha)
    assert.ok(applied)
    assert.equal(applied!.far.od.spherical, '-3.00')
    assert.equal(applied!.nearMode, 'add')
    assert.equal(applied!.nearAdd.ao, '+1.50')
    assert.equal(applied!.footer.observation, 'Obs. da ficha')
    assert.equal(applied!.footer.city, 'Londrina')
  })

  it('applyFichaRxOntoPrescription retorna null sem RX final', () => {
    const ficha = createEmptyClinicalRecord()
    const saved = createEmptyPrescription()
    saved.far.od.spherical = '-1.00'
    assert.equal(applyFichaRxOntoPrescription(saved, ficha), null)
  })

  it('infere dnpDp em receitas antigas com DNP nas células', () => {
    const rx = normalizePrescriptionPayload({
      far: {
        od: { spherical: '-1', cylindrical: '', axis: '', dnp: '32' },
        oe: { spherical: '-1', cylindrical: '', axis: '', dnp: '32' },
      },
    })

    assert.equal(rx.dnpDp?.showOnPrescription, true)
    assert.equal(prescriptionShowsDnpColumn(rx), true)
  })

  it('permite override de paciente e rodapé', () => {
    const ficha = createEmptyClinicalRecord()
    ficha.patient.fullName = 'Original'

    const rx = mapFichaToPrescription(ficha, {
      patient: { fullName: 'Override' },
      footer: { city: 'Curitiba', date: '2026-01-01' },
    })

    assert.equal(rx.patient.fullName, 'Override')
    assert.equal(rx.footer.city, 'Curitiba')
    assert.equal(rx.footer.date, '2026-01-01')
  })
})

describe('mapProfessionalToDocumentHeader', () => {
  it('prefere logo_url do profissional sobre avatar_url', () => {
    const header = mapProfessionalToDocumentHeader({
      name: 'Dr. Ana',
      profession: 'Optometrista',
      specialty: null,
      avatar_url: 'https://cdn.example.com/avatar.png',
      logo_url: 'https://cdn.example.com/logo.png',
      professional_registry: '123',
      business_professional_private: null,
    })

    assert.equal(header.logoUrl, 'https://cdn.example.com/logo.png')
  })

  it('usa prescription_phone no cabeçalho e ignora telefone interno', () => {
    const withPrescription = mapProfessionalToDocumentHeader({
      name: 'Dr. Ana',
      profession: 'Optometrista',
      specialty: null,
      avatar_url: null,
      professional_registry: '123',
      business_professional_private: {
        phone: '5511999988888',
        prescription_phone: '551133334444',
      },
    })
    assert.equal(withPrescription.phone, '551133334444')

    const internalOnly = mapProfessionalToDocumentHeader({
      name: 'Dr. Ana',
      profession: 'Optometrista',
      specialty: null,
      avatar_url: null,
      professional_registry: '123',
      business_professional_private: {
        phone: '5511999988888',
        prescription_phone: null,
      },
    })
    assert.equal(internalOnly.phone, '')
  })
})

describe('resolveClinicalRecordLogoUrl', () => {
  it('prefere logo do profissional quando ambos existem', () => {
    const url = resolveClinicalRecordLogoUrl({
      professionalHeader: {
        logoUrl: 'https://cdn.example.com/pro-logo.png',
        professionalName: 'Dr.',
        professionalTitle: '',
        registration: '',
        phone: '',
      },
      clinicHeader: {
        logoUrl: 'https://cdn.example.com/clinic.png',
        professionalName: 'Clínica',
        professionalTitle: '',
        registration: '',
        phone: '',
      },
      defaultPaperSize: 'a4',
    })
    assert.equal(url, 'https://cdn.example.com/pro-logo.png')
  })

  it('usa logo da clínica quando o profissional não tem', () => {
    const url = resolveClinicalRecordLogoUrl({
      professionalHeader: {
        logoUrl: 'https://cdn.example.com/pro-logo.png',
        professionalName: 'Dr.',
        professionalTitle: '',
        registration: '',
        phone: '',
      },
      clinicHeader: {
        logoUrl: '',
        professionalName: 'Clínica',
        professionalTitle: '',
        registration: '',
        phone: '',
      },
      defaultPaperSize: 'a4',
    })
    assert.equal(url, 'https://cdn.example.com/pro-logo.png')
  })
})

describe('mapBillingToReceiptPrefill', () => {
  it('converte centavos em decimal e gera extenso', () => {
    const receipt = mapBillingToReceiptPrefill({
      amountCents: 15050,
      payerName: ' João Silva ',
      description: 'Consulta optométrica',
      header: {
        logoUrl: '',
        professionalName: 'Clínica',
        professionalTitle: '',
        registration: '',
        phone: '',
      },
      city: 'SP',
      date: '2026-06-29',
      paperSize: 'a4',
    })

    assert.equal(receipt.payerName, 'João Silva')
    assert.equal(receipt.amount, '150.50')
    assert.ok(receipt.amountInWords.length > 0)
    assert.equal(receipt.description, 'Consulta optométrica')
    assert.equal(receipt.footer.city, 'SP')
    assert.equal(receipt.footer.date, '2026-06-29')
    assert.equal(receipt.paperSize, 'a4')
  })

  it('retorna amount vazio quando centavos <= 0', () => {
    const receipt = mapBillingToReceiptPrefill({
      amountCents: 0,
      payerName: 'Ana',
      description: 'Teste',
      header: {
        logoUrl: '',
        professionalName: '',
        professionalTitle: '',
        registration: '',
        phone: '',
      },
    })

    assert.equal(receipt.amount, '')
    assert.equal(receipt.amountInWords, '')
  })
})
