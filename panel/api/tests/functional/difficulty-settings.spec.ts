import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import User from '#models/user'
import Setting from '#models/setting'

async function loginToken() {
  const user = await User.create({ fullName: 'Admin', email: 'dificuldade@test.local', password: 'senha-forte-123' })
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

test.group('troca de dificuldade: painel', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('interruptor começa desligado e lista começa vazia', async ({ client, assert }) => {
    const token = await loginToken()
    const response = await client.get('/api/v1/settings').header('Authorization', `Bearer ${token}`)
    const json = response.body() as { difficultyByChat: boolean; difficultyPlayers: string }
    assert.isFalse(json.difficultyByChat)
    assert.equal(json.difficultyPlayers, '')
  })

  test('salva interruptor e lista de nicks', async ({ client, assert }) => {
    const token = await loginToken()
    const ok = await client
      .put('/api/v1/settings')
      .header('Authorization', `Bearer ${token}`)
      .json(body({ difficultyByChat: true, difficultyPlayers: 'davizx_,admin2' }))
    ok.assertStatus(200)
    const json = ok.body() as { difficultyByChat: boolean; difficultyPlayers: string }
    assert.isTrue(json.difficultyByChat)
    assert.equal(json.difficultyPlayers, 'davizx_,admin2')

    const saved = await Setting.current()
    assert.isTrue(Boolean(saved.difficultyByChat))
    assert.equal(saved.difficultyPlayers, 'davizx_,admin2')
  })

  test('lista vazia é aceita e limpa a lista', async ({ client, assert }) => {
    const token = await loginToken()
    await client
      .put('/api/v1/settings')
      .header('Authorization', `Bearer ${token}`)
      .json(body({ difficultyByChat: true, difficultyPlayers: 'davizx_' }))
    const cleared = await client
      .put('/api/v1/settings')
      .header('Authorization', `Bearer ${token}`)
      .json(body({ difficultyByChat: true, difficultyPlayers: '' }))
    cleared.assertStatus(200)
    assert.equal((cleared.body() as { difficultyPlayers: string }).difficultyPlayers, '')
  })

  test('nick fora do padrão ou lista grande demais é recusada', async ({ client }) => {
    const token = await loginToken()
    const send = (difficultyPlayers: string) =>
      client.put('/api/v1/settings').header('Authorization', `Bearer ${token}`).json(body({ difficultyPlayers }))

    ;(await send('ab')).assertStatus(422) // curto demais
    ;(await send('nick com espaco')).assertStatus(422)
    ;(await send('nick-com-hifen')).assertStatus(422)
    ;(await send(Array.from({ length: 21 }, (_, i) => `jogador${i}`).join(','))).assertStatus(422)
  })

  test('status mostra o interruptor e as ações do dia zeradas', async ({ client, assert }) => {
    const token = await loginToken()
    const response = await client.get('/api/v1/status').header('Authorization', `Bearer ${token}`)
    const json = response.body() as {
      difficultyByChat: boolean
      actionsToday: { applied: number; denied: number; expired: number }
    }
    assert.isFalse(json.difficultyByChat)
    assert.deepEqual(json.actionsToday, { applied: 0, denied: 0, expired: 0 })
  })
})
