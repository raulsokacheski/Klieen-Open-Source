import { describe, expect, it } from 'vitest'
import { assessHistoryRisk, shouldBlockHistoryRisk } from './whatsapp-security-shared'

describe('assessHistoryRisk', () => {
  it('aprova contas com conversas suficientes', () => {
    expect(
      assessHistoryRisk({ chat_count: 8, oldest_chat_age_days: 1, contact_count: 0 }),
    ).toBe('ok')
  })

  it('aprova contas com conversa antiga mesmo com poucos chats', () => {
    expect(
      assessHistoryRisk({ chat_count: 3, oldest_chat_age_days: 120, contact_count: 0 }),
    ).toBe('ok')
  })

  it('aprova contas com muitos contatos mesmo com poucas conversas sincronizadas', () => {
    expect(
      assessHistoryRisk({ chat_count: 2, oldest_chat_age_days: 5, contact_count: 40 }),
    ).toBe('ok')
  })

  it('marca como inconclusivo quando faltam datas mas há atividade', () => {
    expect(
      assessHistoryRisk({ chat_count: 5, oldest_chat_age_days: null, contact_count: 4 }),
    ).toBe('inconclusive')
  })

  it('marca como vazia quando não há conversas nem contatos', () => {
    expect(
      assessHistoryRisk({ chat_count: 0, oldest_chat_age_days: null, contact_count: 0 }),
    ).toBe('likely_empty')
  })

  it('marca como possivelmente nova com evidência explícita', () => {
    expect(
      assessHistoryRisk({ chat_count: 4, oldest_chat_age_days: 10, contact_count: 3 }),
    ).toBe('possibly_new')
  })
})

describe('shouldBlockHistoryRisk', () => {
  it('bloqueia conta vazia ou possivelmente nova', () => {
    expect(shouldBlockHistoryRisk('likely_empty')).toBe(true)
    expect(shouldBlockHistoryRisk('possibly_new')).toBe(true)
  })

  it('não bloqueia quando a evidência é inconclusiva', () => {
    expect(shouldBlockHistoryRisk('inconclusive')).toBe(false)
    expect(shouldBlockHistoryRisk('ok')).toBe(false)
  })
})
