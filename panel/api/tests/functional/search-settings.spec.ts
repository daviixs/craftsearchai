import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import User from '#models/user'
import Setting from '#models/setting'

async function loginToken() {
  const user = await User.create({ fullName: 'Admin', email: 'pesquisa@test.local', password: 'senha-forte-123' })
  const token = await User.accessTokens.create(user)
  return token.value!.release()
}

function body(overrides: Record<string, unknown>) {
  return {
    provider: 'openrouter',
    model: 'openrouter/free',
    systemPrompt: 'Responda em português, em até 2 frases.',
    maxTokens: 300,
    cooldownSeconds: 30,
    dailyLimit: 200,
    ...overrides,
  }
}

test.group('pesquisa: painel', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('pesquisa começa desligada, com limite de 20 por dia', async ({ client, assert }) => {
    const token = await loginToken()
    const response = await client.get('/api/v1/settings').header('Authorization', `Bearer ${token}`)
    const json = response.body() as { searchEnabled: boolean; searchDailyLimit: number }
    assert.isFalse(json.searchEnabled)
    assert.equal(json.searchDailyLimit, 20)
  })

  test('salva interruptor e limite de pesquisas', async ({ client, assert }) => {
    const token = await loginToken()
    const ok = await client
      .put('/api/v1/settings')
      .header('Authorization', `Bearer ${token}`)
      .json(body({ searchEnabled: true, searchDailyLimit: 50 }))
    ok.assertStatus(200)
    const json = ok.body() as { searchEnabled: boolean; searchDailyLimit: number }
    assert.isTrue(json.searchEnabled)
    assert.equal(json.searchDailyLimit, 50)

    const saved = await Setting.current()
    assert.isTrue(Boolean(saved.searchEnabled))
    assert.equal(saved.searchDailyLimit, 50)
  })

  test('limite fora da faixa é recusado com 422', async ({ client }) => {
    const token = await loginToken()
    const response = await client
      .put('/api/v1/settings')
      .header('Authorization', `Bearer ${token}`)
      .json(body({ searchDailyLimit: 5000 }))
    response.assertStatus(422)
  })

  test('status mostra pesquisas do dia', async ({ client, assert }) => {
    const token = await loginToken()
    const response = await client.get('/api/v1/status').header('Authorization', `Bearer ${token}`)
    const json = response.body() as { searchEnabled: boolean; searchToday: { total: number; errors: number; dailyLimit: number } }
    assert.isFalse(json.searchEnabled)
    assert.deepEqual(json.searchToday, { total: 0, errors: 0, dailyLimit: 20 })
  })
})
