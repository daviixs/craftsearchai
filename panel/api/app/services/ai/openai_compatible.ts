import { providerFetch } from '#services/ai/http'
import {
  AiProviderError,
  type AiProvider,
  type CompletionInput,
  type CompletionOutput,
  type ToolCall,
} from '#services/ai/types'

interface Options {
  apiKey: string
  model: string
  baseUrl: string
}

/**
 * Cliente para qualquer API no formato /chat/completions da OpenAI.
 * Serve para OpenRouter, OpenAI, Gemini (endpoint compatível) e endpoints próprios.
 */
export class OpenAICompatibleProvider implements AiProvider {
  readonly name = 'openai-compatible'
  readonly model: string
  private readonly apiKey: string
  private readonly baseUrl: string

  constructor(options: Options) {
    this.apiKey = options.apiKey
    this.model = options.model
    this.baseUrl = options.baseUrl.replace(/\/+$/, '')
  }

  async complete(input: CompletionInput): Promise<CompletionOutput> {
    const messages: unknown[] = [
      { role: 'system', content: input.system },
      { role: 'user', content: input.user },
    ]

    for (const turn of input.turns ?? []) {
      if (turn.kind === 'assistant') {
        messages.push({
          role: 'assistant',
          content: turn.text || null,
          tool_calls: turn.toolCalls.map((c) => ({
            id: c.id,
            type: 'function',
            function: { name: c.name, arguments: JSON.stringify(c.input) },
          })),
        })
      } else {
        for (const r of turn.results) {
          messages.push({
            role: 'tool',
            tool_call_id: r.id,
            content: r.isError ? `Erro: ${r.content}` : r.content,
          })
        }
      }
    }

    const body: Record<string, unknown> = {
      model: this.model,
      max_tokens: input.maxTokens,
      messages,
    }
    if (input.tools?.length) {
      body.tools = input.tools.map((t) => ({
        type: 'function',
        function: { name: t.name, description: t.description, parameters: t.parameters },
      }))
    }

    const response = await providerFetch(`${this.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    })

    if (!response.ok) {
      throw new AiProviderError(`Provedor respondeu ${response.status}: ${await safeText(response)}`)
    }

    // Resposta 200 que não é JSON (página de erro, corpo cortado) é erro do provedor, não bug.
    let data: {
      choices?: {
        message?: {
          content?: string | null
          tool_calls?: { id: string; function?: { name?: string; arguments?: string } }[]
        }
      }[]
      usage?: { prompt_tokens?: number; completion_tokens?: number }
    }
    try {
      data = (await response.json()) as typeof data
    } catch {
      throw new AiProviderError('Resposta inválida do provedor.')
    }

    const message = data.choices?.[0]?.message
    const text = message?.content?.trim() ?? ''
    const toolCalls: ToolCall[] = (message?.tool_calls ?? []).map((c) => ({
      id: c.id,
      name: c.function?.name ?? '',
      input: parseArguments(c.function?.arguments),
    }))

    if (!text && toolCalls.length === 0) {
      throw new AiProviderError('Resposta vazia do provedor.')
    }

    return {
      text,
      toolCalls,
      inputTokens: data.usage?.prompt_tokens ?? null,
      outputTokens: data.usage?.completion_tokens ?? null,
    }
  }
}

function parseArguments(raw: string | undefined): Record<string, unknown> {
  try {
    const parsed = JSON.parse(raw ?? '{}')
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
  } catch {
    return {}
  }
}

async function safeText(response: Response): Promise<string> {
  try {
    return (await response.text()).slice(0, 300)
  } catch {
    return ''
  }
}
