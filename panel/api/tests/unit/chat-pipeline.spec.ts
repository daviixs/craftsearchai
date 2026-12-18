import { test } from '@japa/runner'
import { createPipeline, type PipelineDeps } from '#services/chat/pipeline'
import { Cooldown } from '#services/chat/limits'
import type { AskOutcome } from '#services/ask_service'

const LINE = (player: string, text: string) => `[18:00:00 INFO]: [Not Secure] <${player}> ${text}`

function fakeDeps(overrides: Partial<PipelineDeps> & { now?: { t: number } } = {}) {
  const sent: string[] = []
  const events: string[] = []
  const asks: string[] = []
  const clock = overrides.now ?? { t: 0 }
  const deps: PipelineDeps = {
    settings: async () => ({ botEnabled: true, botTrigger: 'claude', cooldownSeconds: 30, dailyLimit: 200 }),
    countChatToday: async () => 0,
    ask: async (question) => {
      asks.push(question)
      const response = { status: 'ok', answer: 'Resposta curta.' } as unknown as AskOutcome['response']
      return { response, blockedBy: null }
    },
    send: async (line) => {
      sent.push(line)
    },
    event: async (type) => {
      events.push(type)
    },
    cooldown: new Cooldown(() => 30, () => clock.t),
    ...overrides,
  }
  return { deps, sent, events, asks, clock, handle: createPipeline(deps) }
}

test.group('chat: pipeline', () => {
  test('pergunta válida chama a IA e envia a resposta com prefixo', async ({ assert }) => {
    const { handle, asks, sent } = fakeDeps()
    await handle(LINE('davizx_', '@claude qual a dificuldade?'))
    assert.deepEqual(asks, ['qual a dificuldade?'])
    assert.deepEqual(sent, ['[Claude] Resposta curta.'])
  })

  test('linha do próprio bot não gera nada', async ({ assert }) => {
    const { handle, asks, sent } = fakeDeps()
    await handle(LINE('davizx_', '[Claude] @claude oi'))
    assert.lengthOf(asks, 0)
    assert.lengthOf(sent, 0)
  })

  test('bot desligado descarta sem chamar a IA', async ({ assert }) => {
    const { handle, asks, events } = fakeDeps({
      settings: async () => ({ botEnabled: false, botTrigger: 'claude', cooldownSeconds: 30, dailyLimit: 200 }),
    })
    await handle(LINE('davizx_', '@claude oi'))
    assert.lengthOf(asks, 0)
    assert.deepEqual(events, ['disabled'])
  })

  test('pergunta acima de 300 caracteres avisa e não chama a IA', async ({ assert }) => {
    const { handle, asks, sent, events } = fakeDeps()
    await handle(LINE('davizx_', `@claude ${'a'.repeat(301)}`))
    assert.lengthOf(asks, 0)
    assert.deepEqual(events, ['too_long'])
    assert.include(sent[0], 'Pergunta longa demais')
  })

  test('segunda pergunta dentro do cooldown não chama a IA; aviso sai uma vez', async ({ assert }) => {
    const { handle, asks, sent, events } = fakeDeps()
    await handle(LINE('davizx_', '@claude um'))
    await handle(LINE('davizx_', '@claude dois'))
    await handle(LINE('davizx_', '@claude tres'))
    assert.deepEqual(asks, ['um'])
    assert.deepEqual(events, ['cooldown', 'cooldown'])
    assert.equal(sent.filter((s) => s.includes('aguarde')).length, 1)
  })

  test('depois da janela, o jogador pode perguntar de novo', async ({ assert }) => {
    const clock = { t: 0 }
    const { handle, asks } = fakeDeps({ now: clock })
    await handle(LINE('davizx_', '@claude um'))
    clock.t = 31_000
    await handle(LINE('davizx_', '@claude dois'))
    assert.deepEqual(asks, ['um', 'dois'])
  })

  test('limite diário atingido avisa e não chama a IA', async ({ assert }) => {
    const { handle, asks, sent, events } = fakeDeps({
      settings: async () => ({ botEnabled: true, botTrigger: 'claude', cooldownSeconds: 0, dailyLimit: 5 }),
      countChatToday: async () => 5,
    })
    await handle(LINE('davizx_', '@claude oi'))
    assert.lengthOf(asks, 0)
    assert.deepEqual(events, ['daily_limit'])
    assert.include(sent[0], 'Limite diário')
  })

  test('orçamento bloqueado avisa e não envia resposta', async ({ assert }) => {
    const { handle, sent } = fakeDeps({
      ask: async () => ({ response: {} as AskOutcome['response'], blockedBy: 'budget' }),
    })
    await handle(LINE('davizx_', '@claude oi'))
    assert.deepEqual(sent, ['[Claude] Não consigo responder agora (orçamento do dia).'])
  })

  test('resposta longa vira várias linhas, todas com prefixo', async ({ assert }) => {
    const long = 'frase de teste. '.repeat(40)
    const { handle, sent } = fakeDeps({
      ask: async () => ({ response: { status: 'ok', answer: long } as unknown as AskOutcome['response'], blockedBy: null }),
    })
    await handle(LINE('davizx_', '@claude oi'))
    assert.isAbove(sent.length, 1)
    for (const line of sent) {
      assert.isTrue(line.startsWith('[Claude] '))
      assert.isBelow(line.length, 210)
    }
  })

  test('erro do provedor vira aviso curto, sem texto do erro', async ({ assert }) => {
    const { handle, sent } = fakeDeps({
      ask: async () => ({
        response: { status: 'error', error: 'detalhe interno' } as unknown as AskOutcome['response'],
        blockedBy: null,
      }),
    })
    await handle(LINE('davizx_', '@claude oi'))
    assert.deepEqual(sent, ['[Claude] Não consegui responder agora.'])
  })
})
