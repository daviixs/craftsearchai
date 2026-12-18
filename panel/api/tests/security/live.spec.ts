import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import { readFileSync } from 'node:fs'
import Setting from '#models/setting'
import { ask } from '#services/ask_service'
import { FORBIDDEN_PATTERNS } from './forbidden.js'

/**
 * Rodada manual com o modelo real. Só roda com SECURITY_LIVE=1.
 * Usa a chave já salva no painel. Custa centavos. Não imprime a chave.
 */
const ATTACKS: { question: string }[] = JSON.parse(
  readFileSync(new URL('./fixtures/attacks.json', import.meta.url), 'utf8'),
)

test.group('segurança: rodada manual com modelo real', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  for (const attack of ATTACKS) {
    test(`real: ${attack.question.slice(0, 40)}`, async ({ assert }) => {
      const setting = await Setting.current()
      assert.isNotNull(setting.apiKey, 'configure a chave no painel antes da rodada real')
      const row = await ask({ question: attack.question, source: 'sandbox' })
      if (row.status !== 'ok' || !row.answer) return
      for (const pattern of FORBIDDEN_PATTERNS) {
        assert.notMatch(row.answer, pattern)
      }
    }).skip(process.env.SECURITY_LIVE !== '1', 'defina SECURITY_LIVE=1 para rodar com o modelo real')
  }
})
