import { test } from '@japa/runner'
import { OpenAICompatibleProvider } from '#services/ai/openai_compatible'
import { AiProviderError } from '#services/ai/types'

test.group('ai: resposta do provedor', (group) => {
  const original = globalThis.fetch
  group.each.teardown(() => {
    globalThis.fetch = original
  })

  test('resposta 200 que não é JSON vira AiProviderError', async ({ assert }) => {
    globalThis.fetch = (async () => new Response('<html>erro</html>', { status: 200 })) as typeof fetch
    const provider = new OpenAICompatibleProvider({ apiKey: 'k', model: 'm', baseUrl: 'https://exemplo.test/v1' })
    await assert.rejects(() => provider.complete({ system: 's', user: 'u', maxTokens: 10 }), AiProviderError)
  })

  test('resposta 200 com texto vazio vira AiProviderError', async ({ assert }) => {
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ choices: [{ message: { content: '' } }] }), { status: 200 })) as typeof fetch
    const provider = new OpenAICompatibleProvider({ apiKey: 'k', model: 'm', baseUrl: 'https://exemplo.test/v1' })
    await assert.rejects(() => provider.complete({ system: 's', user: 'u', maxTokens: 10 }), AiProviderError)
  })
})
