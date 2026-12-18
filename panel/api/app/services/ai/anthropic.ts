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
}

/** Cliente direto da Messages API da Anthropic. */
export class AnthropicProvider implements AiProvider {
  readonly name = 'anthropic'
  readonly model: string
  private readonly apiKey: string

  constructor(options: Options) {
    this.apiKey = options.apiKey
    this.model = options.model
  }

  async complete(input: CompletionInput): Promise<CompletionOutput> {
    const messages: unknown[] = [{ role: 'user', content: input.user }]

    for (const turn of input.turns ?? []) {
      if (turn.kind === 'assistant') {
        messages.push({
          role: 'assistant',
          content: [
            ...(turn.text ? [{ type: 'text', text: turn.text }] : []),
            ...turn.toolCalls.map((c) => ({ type: 'tool_use', id: c.id, name: c.name, input: c.input })),
          ],
        })
      } else {
        messages.push({
          role: 'user',
          content: turn.results.map((r) => ({
            type: 'tool_result',
            tool_use_id: r.id,
            content: r.content,
            is_error: r.isError,
          })),
        })
      }
    }

    const body: Record<string, unknown> = {
      model: this.model,
      max_tokens: input.maxTokens,
      system: input.system,
      messages,
    }
    if (input.tools?.length) {
      body.tools = input.tools.map((t) => ({
        name: t.name,
        description: t.description,
        input_schema: t.parameters,
      }))
    }

    const response = await providerFetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'x-api-key': this.apiKey,
        'anthropic-version': '2023-06-01',
        'content-type': 'application/json',
      },
      body: JSON.stringify(body),
    })

    if (!response.ok) {
      throw new AiProviderError(`Anthropic respondeu ${response.status}.`)
    }

    const data = (await response.json()) as {
      content?: { type: string; text?: string; id?: string; name?: string; input?: unknown }[]
      usage?: { input_tokens?: number; output_tokens?: number }
    }

    const blocks = data.content ?? []
    const text = blocks
      .filter((block) => block.type === 'text')
      .map((block) => block.text ?? '')
      .join('')
      .trim()

    const toolCalls: ToolCall[] = blocks
      .filter((block) => block.type === 'tool_use' && block.id && block.name)
      .map((block) => ({
        id: block.id!,
        name: block.name!,
        input: isObject(block.input) ? block.input : {},
      }))

    if (!text && toolCalls.length === 0) {
      throw new AiProviderError('Resposta vazia da Anthropic.')
    }

    return {
      text,
      toolCalls,
      inputTokens: data.usage?.input_tokens ?? null,
      outputTokens: data.usage?.output_tokens ?? null,
    }
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
