import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  detectDocumentKind,
  sanitizeUploadFileName,
  validateSafeDocumentUpload,
} from './safe-document-upload'

describe('safe-document-upload', () => {
  it('aceita PDF válido', () => {
    const buffer = Buffer.from('%PDF-1.4\n%âãÏÓ\n1 0 obj\n<<>>\nendobj\n')
    assert.equal(detectDocumentKind(buffer), 'pdf')

    const result = validateSafeDocumentUpload({
      fileName: 'rg.pdf',
      declaredMime: 'application/pdf',
      buffer,
    })
    assert.equal(result.ok, true)
    if (result.ok) {
      assert.equal(result.kind, 'pdf')
      assert.equal(result.normalizedMime, 'application/pdf')
    }
  })

  it('rejeita executável disfarçado de PDF', () => {
    const buffer = Buffer.from([0x4d, 0x5a, 0x90, 0x00])
    const result = validateSafeDocumentUpload({
      fileName: 'doc.pdf',
      declaredMime: 'application/pdf',
      buffer,
    })
    assert.equal(result.ok, false)
    if (!result.ok) {
      assert.match(result.error, /segurança/i)
    }
  })

  it('rejeita MIME declarado incompatível com o conteúdo', () => {
    const buffer = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46])
    const result = validateSafeDocumentUpload({
      fileName: 'foto.jpg',
      declaredMime: 'application/pdf',
      buffer,
    })
    assert.equal(result.ok, false)
    if (!result.ok) {
      assert.match(result.error, /não corresponde/i)
    }
  })

  it('rejeita extensão perigosa no nome', () => {
    const buffer = Buffer.from('%PDF-1.4\n')
    const result = validateSafeDocumentUpload({
      fileName: 'comprovante.pdf.exe',
      declaredMime: 'application/pdf',
      buffer,
    })
    assert.equal(result.ok, false)
    if (!result.ok) {
      assert.match(result.error, /não permitido/i)
    }
  })

  it('rejeita PDF com JavaScript embutido', () => {
    const buffer = Buffer.from('%PDF-1.4\n/JavaScript (alert)\n')
    const result = validateSafeDocumentUpload({
      fileName: 'malicioso.pdf',
      declaredMime: 'application/pdf',
      buffer,
    })
    assert.equal(result.ok, false)
    if (!result.ok) {
      assert.match(result.error, /PDF/i)
    }
  })

  it('sanitiza nome de arquivo', () => {
    assert.equal(sanitizeUploadFileName('meu doc (1).pdf'), 'meu_doc__1_.pdf')
  })
})
