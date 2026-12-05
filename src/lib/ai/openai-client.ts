import 'server-only'

import { OPENAI_MODELS, type OpenAiModel } from '@/lib/ai/models'

const OPENAI_API_BASE = 'https://api.openai.com/v1'
const REQUEST_TIMEOUT_MS = 60_000

export type OpenAiChatMessage = {
  role: 'system' | 'user' | 'assistant'
  content: string
}

export type OpenAiChatOptions = {
  apiKey: string
  model: OpenAiModel
  messages: OpenAiChatMessage[]
  maxOutputTokens?: number
  temperature?: number
}

export type OpenAiChatResult =
  | { ok: true; content: string }
  | { ok: false; error: string }

async function openAiFetch(
  apiKey: string,
  path: string,
  init?: RequestInit,
): Promise<Response> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)

  try {
    return await fetch(`${OPENAI_API_BASE}${path}`, {
      ...init,
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
    })
  } finally {
    clearTimeout(timeout)
  }
}

export async function testOpenAiConnection(apiKey: string): Promise<OpenAiChatResult> {
  const trimmed = apiKey.trim()
  if (!trimmed) {
    return { ok: false, error: 'Informe a API key da OpenAI.' }
  }

  try {
    const res = await openAiFetch(trimmed, '/models', { method: 'GET' })
    if (res.ok) {
      return { ok: true, content: 'Conexão verificada.' }
    }
    if (res.status === 401) {
      return { ok: false, error: 'API key inválida ou expirada.' }
    }
    return { ok: false, error: 'Não foi possível conectar à OpenAI. Verifique a chave.' }
  } catch (e) {
    if (e instanceof Error && e.name === 'AbortError') {
      return { ok: false, error: 'Tempo esgotado ao conectar à OpenAI.' }
    }
    return { ok: false, error: 'Não foi possível conectar à OpenAI.' }
  }
}

export async function openAiChatCompletion(opts: OpenAiChatOptions): Promise<OpenAiChatResult> {
  const { apiKey, model, messages, maxOutputTokens = 3000, temperature = 0.2 } = opts

  try {
    const res = await openAiFetch(apiKey, '/chat/completions', {
      method: 'POST',
      body: JSON.stringify({
        model,
        messages,
        max_tokens: maxOutputTokens,
        temperature,
      }),
    })

    if (!res.ok) {
      if (res.status === 401) {
        return { ok: false, error: 'API key inválida ou expirada.' }
      }
      if (res.status === 429) {
        return { ok: false, error: 'Limite de uso da OpenAI atingido. Tente novamente mais tarde.' }
      }
      return { ok: false, error: 'A OpenAI não conseguiu gerar a análise. Tente novamente.' }
    }

    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string | null } }>
    }
    const content = data.choices?.[0]?.message?.content?.trim()
    if (!content) {
      return { ok: false, error: 'A OpenAI retornou resposta vazia.' }
    }

    return { ok: true, content }
  } catch (e) {
    if (e instanceof Error && e.name === 'AbortError') {
      return { ok: false, error: 'Tempo esgotado ao gerar análise.' }
    }
    return { ok: false, error: 'Não foi possível gerar a análise.' }
  }
}
