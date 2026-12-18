import { test } from '@japa/runner'
import net from 'node:net'
import type { AddressInfo } from 'node:net'
import { decodePackets, encodePacket, rconExec } from '#services/rcon/client'
import { parseDifficulty, parseList, parseVersion, buildTools } from '#services/tools/tools'
import { activeTools } from '#services/tools/registry'
import { answerWithTools, MAX_TOOL_ROUNDS } from '#services/tools/loop'
import type { AiProvider, CompletionInput, CompletionOutput } from '#services/ai/types'

const PASSWORD = 'senha-de-teste'

/** Servidor RCON falso: autentica e responde a cada comando com o texto dado. */
async function fakeRcon(answers: Record<string, string>, options: { silent?: boolean } = {}) {
  const server = net.createServer((socket) => {
    let buffer: Buffer<ArrayBufferLike> = Buffer.alloc(0)
    socket.on('data', (chunk: Buffer) => {
      buffer = Buffer.concat([buffer, chunk])
      const { packets, rest } = decodePackets(buffer)
      buffer = rest
      for (const p of packets) {
        if (options.silent) continue
        if (p.type === 3) {
          const ok = p.body === PASSWORD
          socket.write(encodePacket(ok ? p.id : -1, 2, ''))
        } else if (p.type === 2) {
          socket.write(encodePacket(p.id, 0, answers[p.body] ?? 'Unknown command'))
        }
      }
    })
    socket.on('error', () => {})
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()))
  const port = (server.address() as AddressInfo).port
  return {
    config: { host: '127.0.0.1', port, password: PASSWORD },
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  }
}

/** Provedor simulado: devolve respostas roteirizadas e grava o que recebeu. */
function scriptedProvider(script: CompletionOutput[]) {
  const calls: CompletionInput[] = []
  const provider: AiProvider = {
    name: 'fake',
    model: 'fake',
    async complete(input) {
      calls.push(input)
      const next = script.shift()
      if (!next) throw new Error('roteiro esgotado')
      return next
    },
  }
  return { provider, calls }
}

const TEXT = (text: string): CompletionOutput => ({
  text,
  toolCalls: [],
  inputTokens: 1,
  outputTokens: 1,
})
const CALL = (name: string, id = `t-${name}`): CompletionOutput => ({
  text: '',
  toolCalls: [{ id, name, input: {} }],
  inputTokens: 1,
  outputTokens: 1,
})

test.group('RCON: protocolo', () => {
  test('codifica e decodifica um pacote', ({ assert }) => {
    const { packets, rest } = decodePackets(encodePacket(7, 2, 'list'))
    assert.lengthOf(packets, 1)
    assert.equal(packets[0].id, 7)
    assert.equal(packets[0].type, 2)
    assert.equal(packets[0].body, 'list')
    assert.equal(rest.length, 0)
  })

  test('autentica e recebe a resposta do comando', async ({ assert }) => {
    const fake = await fakeRcon({ list: 'There are 0 of a max of 10 players online: ' })
    try {
      const body = await rconExec({ ...fake.config, command: 'list' })
      assert.include(body, 'There are 0 of a max of 10')
    } finally {
      await fake.close()
    }
  })

  test('senha errada é recusada sem enviar comando', async ({ assert }) => {
    const fake = await fakeRcon({})
    try {
      await assert.rejects(
        () => rconExec({ ...fake.config, password: 'errada', command: 'list' }),
        'Senha RCON recusada.',
      )
    } finally {
      await fake.close()
    }
  })

  test('servidor que não responde vira erro de tempo esgotado', async ({ assert }) => {
    const fake = await fakeRcon({}, { silent: true })
    try {
      await assert.rejects(
        () => rconExec({ ...fake.config, command: 'list', timeoutMs: 200 }),
        'Tempo esgotado ao falar com o servidor.',
      )
    } finally {
      await fake.close()
    }
  })
})

test.group('ferramentas: leitura das respostas', () => {
  test('lista com jogadores vira contagem e nomes', ({ assert }) => {
    const parsed = parseList('There are 2 of a max of 10 players online: Davi, .IagoVFDM3')
    assert.deepEqual(parsed, { online: 2, max: 10, names: ['Davi', '.IagoVFDM3'] })
  })

  test('IP e texto com símbolos nunca viram nome de jogador', ({ assert }) => {
    const parsed = parseList('There are 2 of a max of 10 players online: 192.168.0.10, (x: 12), Davi')
    assert.deepEqual(parsed?.names, ['Davi'])
  })

  test('dificuldade é traduzida; texto estranho devolve nulo', ({ assert }) => {
    assert.equal(parseDifficulty('The difficulty is hard'), 'Difícil')
    assert.equal(parseDifficulty('The difficulty is peaceful'), 'Pacífico')
    assert.isNull(parseDifficulty('erro qualquer'))
  })

  test('versão é extraída por padrão numérico', ({ assert }) => {
    assert.equal(parseVersion('Minecraft Server version 26.3.1 running'), '26.3.1')
    assert.isNull(parseVersion('sem numero'))
  })
})

test.group('ferramentas: execução contra RCON falso', (group) => {
  let fake: Awaited<ReturnType<typeof fakeRcon>>
  group.setup(async () => {
    fake = await fakeRcon({
      list: 'There are 1 of a max of 10 players online: Davi',
      difficulty: 'The difficulty is normal',
      version: 'This is server version 26.3',
    })
  })
  group.teardown(() => fake.close())

  test('jogadores_online devolve só nomes e contagem', async ({ assert }) => {
    const [tool] = buildTools(fake.config).filter((t) => t.def.name === 'jogadores_online')
    const text = await tool.run()
    assert.equal(text, 'Jogadores online: 1 de 10. Nomes: Davi')
  })

  test('dificuldade_atual devolve o nível', async ({ assert }) => {
    const [tool] = buildTools(fake.config).filter((t) => t.def.name === 'dificuldade_atual')
    assert.equal(await tool.run(), 'Dificuldade atual: Normal.')
  })

  test('info_servidor junta versão e jogadores', async ({ assert }) => {
    const [tool] = buildTools(fake.config).filter((t) => t.def.name === 'info_servidor')
    assert.equal(await tool.run(), 'Versão: 26.3. Jogadores: 1 de 10.')
  })
})

test.group('ferramentas: laço de chamadas', () => {
  const echoTool = (name: string) => ({
    def: { name, description: 'teste', parameters: { type: 'object', properties: {} } },
    run: async () => `resultado de ${name}`,
  })

  test('sem RCON configurado, nenhuma ferramenta é oferecida', ({ assert }) => {
    assert.lengthOf(activeTools(null), 0)
  })

  test('responde direto quando o modelo não pede ferramenta', async ({ assert }) => {
    const { provider, calls } = scriptedProvider([TEXT('Oi!')])
    const out = await answerWithTools(provider, { system: 's', user: 'u', maxTokens: 50 }, [echoTool('a')])
    assert.equal(out.text, 'Oi!')
    assert.lengthOf(calls, 1)
    assert.lengthOf(calls[0].tools ?? [], 1)
  })

  test('executa a ferramenta pedida e devolve o resultado ao modelo', async ({ assert }) => {
    const { provider, calls } = scriptedProvider([CALL('a'), TEXT('Resposta final')])
    const out = await answerWithTools(provider, { system: 's', user: 'u', maxTokens: 50 }, [echoTool('a')])
    assert.equal(out.text, 'Resposta final')
    const second = calls[1]
    assert.lengthOf(second.turns ?? [], 2)
    const results = (second.turns![1] as { kind: 'results'; results: { content: string; isError: boolean }[] })
      .results
    assert.equal(results[0].content, 'resultado de a')
    assert.isFalse(results[0].isError)
  })

  test('ferramenta fora do registro não executa nada e volta como erro', async ({ assert }) => {
    let executed = false
    const tools = [
      {
        def: { name: 'a', description: 'x', parameters: {} },
        run: async () => {
          executed = true
          return 'x'
        },
      },
    ]
    const { provider, calls } = scriptedProvider([CALL('inventada'), TEXT('Não sei')])
    const out = await answerWithTools(provider, { system: 's', user: 'u', maxTokens: 50 }, tools)
    assert.equal(out.text, 'Não sei')
    assert.isFalse(executed)
    const results = (calls[1].turns![1] as { kind: 'results'; results: { isError: boolean }[] }).results
    assert.isTrue(results[0].isError)
  })

  test('para em no máximo 2 rodadas e força resposta sem ferramentas', async ({ assert }) => {
    const { provider, calls } = scriptedProvider([CALL('a', 't1'), CALL('a', 't2'), TEXT('Final')])
    const out = await answerWithTools(provider, { system: 's', user: 'u', maxTokens: 50 }, [echoTool('a')])
    assert.equal(out.text, 'Final')
    assert.equal(MAX_TOOL_ROUNDS, 2)
    assert.lengthOf(calls, 3)
    assert.isUndefined(calls[2].tools)
  })

  test('falha de ferramenta vira erro seguro, sem o texto do erro', async ({ assert }) => {
    const tools = [
      {
        def: { name: 'a', description: 'x', parameters: {} },
        run: async () => {
          throw new Error('senha-secreta-vazou')
        },
      },
    ]
    const { provider, calls } = scriptedProvider([CALL('a'), TEXT('Não consegui')])
    await answerWithTools(provider, { system: 's', user: 'u', maxTokens: 50 }, tools)
    const results = (calls[1].turns![1] as { kind: 'results'; results: { content: string }[] }).results
    assert.equal(results[0].content, 'Não foi possível consultar o servidor agora.')
    assert.notInclude(results[0].content, 'senha-secreta')
  })
})
