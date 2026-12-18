import { test } from '@japa/runner'
import { costUsd, dailyCapUsd, estimateNextUsd } from '#services/budget'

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
