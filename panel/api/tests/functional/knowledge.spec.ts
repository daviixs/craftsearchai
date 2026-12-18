import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import User from '#models/user'
import Setting from '#models/setting'
import SavedResponse from '#models/response'

async function login() {
  const user = await User.create({ fullName: 'Admin', email: 'kb@test.local', password: 'senha-forte-123' })
  const token = await User.accessTokens.create(user)
  return token.value!.release()
}

test.group('base de conhecimento: rotas', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('listar exige login', async ({ client }) => {
    const response = await client.get('/api/v1/knowledge')
    response.assertStatus(401)
  })

  test('recarregar exige login', async ({ client }) => {
    const response = await client.post('/api/v1/knowledge/reload')
    response.assertStatus(401)
  })

  test('lista os arquivos carregados sem devolver o conteúdo', async ({ client, assert }) => {
    const token = await login()
    const response = await client
      .get('/api/v1/knowledge')
      .header('Authorization', `Bearer ${token}`)

    response.assertStatus(200)
    const body = response.body() as {
      docs: { file: string; ok: boolean }[]
      chunks: number
      text?: string
    }
    assert.isArray(body.docs)
    assert.isUndefined(body.text)
    assert.isAbove(body.chunks, 0)
  })

  test('recarregar devolve o estado atualizado', async ({ client, assert }) => {
    const token = await login()
    const response = await client
      .post('/api/v1/knowledge/reload')
      .header('Authorization', `Bearer ${token}`)

    response.assertStatus(200)
    const body = response.body() as { lastLoadedAt: string | null; docs: unknown[] }
    assert.isNotNull(body.lastLoadedAt)
    assert.isArray(body.docs)
  })
})

test.group('base de conhecimento: histórico com contexto', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('a pergunta registra os títulos usados como contexto', async ({ client, assert }) => {
    const token = await login()
    const setting = await Setting.current()
    setting.apiKey = 'sk-teste-chave-1234567890'
    await setting.save()

    const original = globalThis.fetch
    let sentUser = ''
    globalThis.fetch = async (_url, init) => {
      sentUser = JSON.parse(String(init?.body)).messages[1].content
      return new globalThis.Response(
        JSON.stringify({ choices: [{ message: { content: 'ok' } }] }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      )
    }

    try {
      const response = await client
        .post('/api/v1/sandbox')
        .header('Authorization', `Bearer ${token}`)
        .json({ question: 'o que muda no modo pacífico?' })
      response.assertStatus(200)
    } finally {
      globalThis.fetch = original
    }

    const saved = await SavedResponse.query().orderBy('id', 'desc').firstOrFail()
    assert.isNotNull(saved.context, 'a pergunta deveria usar o trecho de dificuldades')
    assert.include(saved.context!, 'Dificuldades')
    assert.include(sentUser, '<contexto>')
  })
})
