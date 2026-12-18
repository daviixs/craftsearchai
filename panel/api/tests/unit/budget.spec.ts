import { test } from '@japa/runner'
import { costUsd, dailyCapUsd, estimateNextUsd, tokensCharged } from '#services/budget'

test.group('orçamento', () => {
  test('teto diário padrão é US$ 10 por mês dividido por 30', ({ assert }) => {
    assert.closeTo(dailyCapUsd(), 10 / 30, 0.0001)
  })

  test('sem preço configurado, o custo é zero', ({ assert }) => {
    assert.equal(costUsd(1_000_000, 1_000_000), 0)
  })

  test('estimativa de chamada usa caracteres e maxTokens', ({ assert }) => {
    assert.equal(estimateNextUsd(3000, 300), 0)
  })
})

test.group('orçamento: contagem por linha', () => {
  test('acerto de cache não gasta nada', ({ assert }) => {
    assert.isNull(tokensCharged({ source: 'cache', status: 'ok', inputTokens: null, outputTokens: null }, 300))
  })

  test('erro sem tokens é erro antes da chamada e não gasta', ({ assert }) => {
    assert.isNull(tokensCharged({ source: 'chat', status: 'error', inputTokens: null, outputTokens: null }, 300))
  })

  test('chamada com saída sem contagem usa o máximo como pior caso', ({ assert }) => {
    assert.deepEqual(tokensCharged({ source: 'chat', status: 'ok', inputTokens: 100, outputTokens: null }, 300), {
      input: 100,
      output: 300,
    })
  })
})
