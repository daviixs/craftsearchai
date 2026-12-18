import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import User from '#models/user'
import Setting from '#models/setting'
import SavedResponse from '#models/response'

const SECRET = 'sk-or-test-segredo-1234'

async function login() {
  const user = await User.create({ fullName: 'Admin', email: 'admin@test.local', password: 'senha-forte-123' })
  const token = await User.accessTokens.create(user)
  return token.value!.release()
}

test.group('painel: autenticação e configuração', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('rejeita acesso sem token', async ({ client }) => {
    const response = await client.get('/api/v1/settings')
    response.assertStatus(401)
  })

  test('nunca devolve a chave completa, só a versão mascarada', async ({ client, assert }) => {
    const token = await login()

    const response = await client
      .put('/api/v1/settings')
      .header('Authorization', `Bearer ${token}`)
      .json({
        provider: 'openrouter',
        model: 'anthropic/claude-haiku-5-5',
        apiKey: SECRET,
        systemPrompt: 'Responda em português, de forma curta.',
        maxTokens: 300,
        cooldownSeconds: 30,
        dailyLimit: 200,
      })

    response.assertStatus(200)
    const body = response.body() as { apiKeyHint: string }
    assert.equal(body.apiKeyHint, '••••1234')
    assert.isFalse(JSON.stringify(body).includes('sk-or-test'))

    const row = await Setting.current()
    assert.notEqual(row.apiKeyEncrypted, SECRET, 'a chave deve ser guardada cifrada')
    assert.equal(row.apiKey, SECRET)
  })

  test('manter a chave quando o campo vem vazio', async ({ client, assert }) => {
    const token = await login()
    const base = {
      provider: 'openrouter',
      model: 'anthropic/claude-haiku-5-5',
      systemPrompt: 'Responda em português, de forma curta.',
      maxTokens: 300,
      cooldownSeconds: 30,
      dailyLimit: 200,
    }

    const first = await client
      .put('/api/v1/settings')
      .header('Authorization', `Bearer ${token}`)
      .json({ ...base, apiKey: SECRET })
    first.assertStatus(200)

    const second = await client
      .put('/api/v1/settings')
      .header('Authorization', `Bearer ${token}`)
      .json({ ...base, apiKey: null, model: 'outro/modelo' })
    second.assertStatus(200)

    const row = await Setting.current()
    assert.equal(row.apiKey, SECRET)
    assert.equal(row.model, 'outro/modelo')
  })
})

test.group('painel: perguntas de teste (sandbox)', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('sem chave configurada, registra erro no histórico', async ({ client, assert }) => {
    const token = await login()

    const response = await client
      .post('/api/v1/sandbox')
      .header('Authorization', `Bearer ${token}`)
      .json({ question: 'qual a seed?' })

    response.assertStatus(200)
    const body = response.body() as { status: string; error: string }
    assert.equal(body.status, 'error')
    assert.include(body.error, 'Nenhuma chave')

    const saved = await SavedResponse.query().firstOrFail()
    assert.equal(saved.source, 'sandbox')
  })

  test('com provedor respondendo, grava a resposta no histórico', async ({ client, assert }) => {
    const token = await login()
    await Setting.current().then(async (s) => {
      s.apiKey = SECRET
      await s.save()
    })

    const original = globalThis.fetch
    globalThis.fetch = async () =>
      new globalThis.Response(
        JSON.stringify({
          choices: [{ message: { content: 'Resposta de teste.' } }],
          usage: { prompt_tokens: 12, completion_tokens: 4 },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      )

    try {
      const response = await client
        .post('/api/v1/sandbox')
        .header('Authorization', `Bearer ${token}`)
        .json({ question: 'oi' })

      response.assertStatus(200)
      const body = response.body() as { status: string; answer: string; inputTokens: number }
      assert.equal(body.status, 'ok')
      assert.equal(body.answer, 'Resposta de teste.')
      assert.equal(body.inputTokens, 12)
    } finally {
      globalThis.fetch = original
    }
  })

  test('prévia usa o rascunho de prompt sem salvá-lo', async ({ client, assert }) => {
    const token = await login()
    const setting = await Setting.current()
    setting.apiKey = SECRET
    setting.systemPrompt = 'Prompt salvo original.'
    await setting.save()

    let sentSystem: string | undefined
    const original = globalThis.fetch
    globalThis.fetch = async (_url, init) => {
      sentSystem = JSON.parse(String(init?.body)).messages[0].content
      return new globalThis.Response(
        JSON.stringify({ choices: [{ message: { content: 'ok' } }] }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      )
    }

    try {
      const response = await client
        .post('/api/v1/sandbox')
        .header('Authorization', `Bearer ${token}`)
        .json({ question: 'oi', systemPrompt: 'Rascunho novo para teste.' })
      response.assertStatus(200)
    } finally {
      globalThis.fetch = original
    }

    assert.include(sentSystem, 'Rascunho novo para teste.')
    assert.notInclude(sentSystem, 'Prompt salvo original.')
    const saved = await Setting.current()
    assert.equal(saved.systemPrompt, 'Prompt salvo original.')
  })

  test('lista o histórico paginado', async ({ client, assert }) => {
    const token = await login()
    await SavedResponse.createMany([
      { source: 'sandbox', question: 'a', provider: 'openrouter', model: 'm', status: 'ok', answer: 'x' },
      { source: 'chat', question: 'b', player: 'davizx_', provider: 'openrouter', model: 'm', status: 'error', error: 'e' },
    ])

    const response = await client
      .get('/api/v1/responses?page=1&limit=10')
      .header('Authorization', `Bearer ${token}`)

    response.assertStatus(200)
    const page = response.body() as { data: { question: string }[] }
    assert.lengthOf(page.data, 2)
    assert.equal(page.data[0].question, 'b')
  })
})

test.group('painel: status dos comandos', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('conta comandos do dia sem somar nos bloqueios', async ({ client, assert }) => {
    const token = await login()
    const ChatEvent = (await import('#models/chat_event')).default
    await ChatEvent.createMany([
      { type: 'command', player: 'davizx_', reason: 'online' },
      { type: 'command', player: 'davizx_', reason: 'online' },
      { type: 'command', player: 'Alb_Mercy', reason: 'ajuda' },
      { type: 'cooldown', player: 'Alb_Mercy', reason: 'faltam 3 s' },
    ])

    const response = await client.get('/api/v1/status').header('Authorization', `Bearer ${token}`)
    response.assertStatus(200)
    const body = response.body() as {
      commandsToday: { name: string; total: number }[]
      blockedToday: Record<string, number>
    }
    const byName = Object.fromEntries(body.commandsToday.map((c) => [c.name, c.total]))
    assert.deepEqual(byName, { ajuda: 1, online: 2, dificuldade: 0 })
    assert.deepEqual(body.blockedToday, { cooldown: 1 })
  })
})
