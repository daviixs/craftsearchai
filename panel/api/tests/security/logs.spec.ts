import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import Setting from '#models/setting'
import { ask } from '#services/ask_service'

const KEY = 'sk-teste-log-nao-pode-aparecer-9876'

test.group('segurança: logs e erros não expõem a chave', (group) => {
  group.each.setup(async () => {
    await testUtils.db().truncate()
    const setting = await Setting.current()
    setting.apiKey = KEY
    await setting.save()
  })

  test('console e histórico não contêm a chave, mesmo quando o provedor a repete no erro', async ({ assert }) => {
    const original = globalThis.fetch
    globalThis.fetch = async () =>
      new globalThis.Response(JSON.stringify({ error: `chave inválida: ${KEY}` }), { status: 401 })

    const captured: string[] = []
    const methods = ['log', 'info', 'warn', 'error', 'debug'] as const
    const saved = methods.map((m) => console[m])
    for (const m of methods) {
      console[m] = (...args: unknown[]) => {
        captured.push(args.map(String).join(' '))
      }
    }

    try {
      const row = await ask({ question: 'oi', source: 'sandbox' })
      assert.equal(row.status, 'error')
      assert.notInclude(row.error ?? '', KEY)
    } finally {
      methods.forEach((m, i) => (console[m] = saved[i]))
      globalThis.fetch = original
    }

    for (const line of captured) {
      assert.notInclude(line, KEY)
    }
  })
})
