import { test } from '@japa/runner'
import { modelChain, OPENROUTER_FALLBACK_MODELS, tryModels } from '#services/ai/fallback'
import { AiProviderError } from '#services/ai/types'

test.group('ai: cadeia de modelos', () => {
  test('openrouter: escolhido primeiro, depois as reservas, sem repetir', ({ assert }) => {
    const chain = modelChain('openrouter', 'z-ai/glm-5.3:free')
    assert.equal(chain[0], 'z-ai/glm-5.3:free')
    assert.deepEqual(chain, ['z-ai/glm-5.3:free', 'google/gemma-4-31b-it:free', 'openrouter/free'])
  })

  test('modelo fora da lista de reserva entra na frente das reservas', ({ assert }) => {
    const chain = modelChain('openrouter', 'prime-intellect/intellect-4:free')
    assert.deepEqual(chain, ['prime-intellect/intellect-4:free', ...OPENROUTER_FALLBACK_MODELS])
  })

  test('outros provedores usam só o modelo configurado', ({ assert }) => {
    assert.deepEqual(modelChain('deepseek', 'deepseek-chat'), ['deepseek-chat'])
    assert.deepEqual(modelChain('anthropic', 'claude-haiku-5-5'), ['claude-haiku-5-5'])
  })
})

test.group('ai: tentativas de modelos', () => {
  test('erro do provedor passa para o próximo modelo', async ({ assert }) => {
    const tried: string[] = []
    const result = await tryModels(['a', 'b', 'c'], async (model) => {
      tried.push(model)
      if (model !== 'c') throw new AiProviderError('Provedor respondeu 429')
      return `ok ${model}`
    })
    assert.equal(result, 'ok c')
    assert.deepEqual(tried, ['a', 'b', 'c'])
  })

  test('erro que não é do provedor para na hora, sem tentar o próximo', async ({ assert }) => {
    const tried: string[] = []
    await assert.rejects(
      () =>
        tryModels(['a', 'b'], async (model) => {
          tried.push(model)
          throw new TypeError('bug no código')
        }),
      'bug no código',
    )
    assert.deepEqual(tried, ['a'])
  })

  test('todos falham: devolve o último erro do provedor', async ({ assert }) => {
    await assert.rejects(
      () =>
        tryModels(['a', 'b'], async (model) => {
          throw new AiProviderError(`falhou ${model}`)
        }),
      'falhou b',
    )
  })

  test('primeiro modelo dá certo: não tenta os outros', async ({ assert }) => {
    const tried: string[] = []
    const result = await tryModels(['a', 'b'], async (model) => {
      tried.push(model)
      return model
    })
    assert.equal(result, 'a')
    assert.deepEqual(tried, ['a'])
  })
})
