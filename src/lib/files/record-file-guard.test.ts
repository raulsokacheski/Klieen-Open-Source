import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { after, before, describe, it } from 'node:test'

import {
  displayFileName,
  removeRecordFile,
  resolveRecordPath,
  sniffRecordFile,
  writeRecordFile,
} from './record-file-guard'

const BUSINESS = '11111111-1111-4111-8111-111111111111'
const FILE = '22222222-2222-4222-8222-222222222222'

describe('sniffRecordFile', () => {
  it('reconhece JPG, PNG, PDF e WebP', () => {
    assert.equal(sniffRecordFile(Uint8Array.of(0xff, 0xd8, 0xff, 0x00))?.ext, '.jpg')
    assert.equal(sniffRecordFile(Uint8Array.of(0x89, 0x50, 0x4e, 0x47))?.mime, 'image/png')
    assert.equal(sniffRecordFile(Uint8Array.of(0x25, 0x50, 0x44, 0x46))?.mime, 'application/pdf')
    const webp = new Uint8Array(13)
    webp.set([0x52, 0x49, 0x46, 0x46], 0)
    webp.set([0x57, 0x45, 0x42, 0x50], 8)
    assert.equal(sniffRecordFile(webp)?.ext, '.webp')
  })

  it('recusa vazio, tipo desconhecido e arquivo acima de 5 MB', () => {
    assert.equal(sniffRecordFile(new Uint8Array()), null)
    assert.equal(sniffRecordFile(Uint8Array.of(0x00, 0x01, 0x02, 0x03)), null)
    assert.equal(sniffRecordFile(new Uint8Array(5 * 1024 * 1024 + 1)), null)
  })
})

describe('displayFileName', () => {
  it('fica só com o nome e corta caminho', () => {
    assert.equal(displayFileName('C:\\pasta\\exame.pdf'), 'exame.pdf')
    assert.equal(displayFileName('../secreto?.png'), 'secreto.png')
  })
})

describe('resolveRecordPath e gravação', () => {
  let dir = ''

  before(() => {
    dir = path.join(os.tmpdir(), `klieen-records-${process.pid}`)
    process.env.KLIEEN_DATA_DIR = dir
  })

  after(async () => {
    delete process.env.KLIEEN_DATA_DIR
    await fs.rm(dir, { recursive: true, force: true })
  })

  it('recusa caminho que sai da pasta', () => {
    assert.equal(resolveRecordPath(`../${FILE}.jpg`), null)
    assert.equal(resolveRecordPath(`${BUSINESS}/../${FILE}.jpg`), null)
    assert.equal(resolveRecordPath(`${BUSINESS}/${FILE}.exe`), null)
  })

  it('grava e apaga dentro de KLIEEN_DATA_DIR', async () => {
    const storagePath = `${BUSINESS}/${FILE}.jpg`
    const bytes = Uint8Array.of(0xff, 0xd8, 0xff, 0x10)
    const full = resolveRecordPath(storagePath)
    assert.ok(full)
    assert.equal(full.startsWith(path.resolve(dir, 'patient-records')), true)
    await writeRecordFile(storagePath, bytes)
    assert.deepEqual(await fs.readFile(full), Buffer.from(bytes))
    await removeRecordFile(storagePath)
    await assert.rejects(fs.access(full))
  })
})
