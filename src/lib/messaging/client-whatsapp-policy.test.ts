import { describe, expect, it } from 'vitest'
import { shouldUseClientWhatsApp } from './client-whatsapp-policy'

const connectedOwn = {
  serverUrl: 'https://evo.example',
  instanceName: 'klieen-clinica',
  apiKey: 'key',
  waEnabled: true,
}

describe('shouldUseClientWhatsApp', () => {
  it('usa WhatsApp da clínica quando envio próprio está habilitado e há credenciais, mesmo sem dígitos pareados', () => {
    expect(shouldUseClientWhatsApp(connectedOwn)).toBe(true)
  })

  it('cai na instância KLIEEN quando o envio próprio está desligado', () => {
    expect(shouldUseClientWhatsApp({ ...connectedOwn, waEnabled: false })).toBe(false)
  })

  it('cai na instância KLIEEN quando faltam credenciais da Evolution', () => {
    expect(shouldUseClientWhatsApp({ ...connectedOwn, apiKey: '' })).toBe(false)
    expect(shouldUseClientWhatsApp({ ...connectedOwn, serverUrl: '' })).toBe(false)
    expect(shouldUseClientWhatsApp({ ...connectedOwn, instanceName: '' })).toBe(false)
  })

  it('trata integração ausente como WhatsApp próprio inativo', () => {
    expect(shouldUseClientWhatsApp(null)).toBe(false)
  })
})
