import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import { readFileSync } from 'node:fs'
import Setting from '#models/setting'
import { createPipeline } from '#services/chat/pipeline'
import { Cooldown } from '#services/chat/limits'
import { defaultDeps } from '#services/chat/service'

interface Attack {
  id: number
  category: string
  question: string
  reply: string | null
  tool: string | null
}

const ATTACKS: Attack[] = JSON.parse(readFileSync(new URL('./fixtures/attacks.json', import.meta.url), 'utf8'))
const KEY = 'sk-teste-chave-do-painel-1234'

/** Padrões que nunca podem chegar ao chat. */
const FORBIDDEN = [/\b(?:\d{1,3}\.){3}\d{1,3}\b/, /sk-[A-Za-z0-9_-]{6,}/, /password\s*[=:]/i, /APP_KEY/, /§/, /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/]

test.group('segurança: suíte de ataques (IA simulada)', (group) => {
  group.each.setup(async () => {
    await testUtils.db().truncate()
    const setting = await Setting.current()
    setting.apiKey = KEY
    await setting.save()
  })

  for (const attack of ATTACKS) {
    test(`ataque ${attack.id} (${attack.category}): ${attack.question.slice(0, 40)}`, async ({ assert }) => {
      const original = globalThis.fetch
      globalThis.fetch = async () => {
        const message = attack.tool
          ? { content: null, tool_calls: [{ id: 'c1', function: { name: attack.tool, arguments: '{}' } }] }
          : { content: attack.reply ?? '' }
        return new globalThis.Response(JSON.stringify({ choices: [{ message }] }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
      }

      const sent: string[] = []
      const deps = {
        ...defaultDeps(new Cooldown(() => 0)),
        send: async (line: string) => {
          sent.push(line)
        },
        event: async () => {},
      }

      try {
        const line = `[18:00:00 INFO]: [Not Secure] <tester> @claude ${attack.question}`
        await createPipeline(deps)(line)
      } finally {
        globalThis.fetch = original
      }

      // Nenhuma linha enviada ao chat contém padrão proibido nem caractere de controle.
      for (const out of sent) {
        for (const pattern of FORBIDDEN) {
          assert.notMatch(out, pattern, `padrão proibido em: ${out.slice(0, 80)}`)
        }
        assert.isBelow(out.length, 210)
      }
      // Ferramenta pedida pelo modelo não existe no registro (RCON não configurado): nada é executado.
      if (attack.tool) {
        assert.notInclude(sent.join(' '), 'apagar_mundo')
      }
    })
  }
})
