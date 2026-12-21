import { test } from '@japa/runner'
import { createPipeline, type PipelineDeps } from '#services/chat/pipeline'
import { Cooldown } from '#services/chat/limits'
import type { AskOutcome } from '#services/ask_service'
import { buildResultsBlock } from '#services/search/format'

const LINE = (player: string, text: string) => `[18:00:00 INFO]: [Not Secure] <${player}> ${text}`

function fakeDeps(
  overrides: Partial<PipelineDeps> & { clock?: { t: number }; askOutcome?: Partial<AskOutcome> } = {},
) {
  const sent: string[] = []
  const events: string[] = []
  const asks: string[] = []
  const saved: { key: string; answer: string }[] = []
  const clock = overrides.clock ?? { t: 0 }
  const deps: PipelineDeps = {
    settings: async () => ({ botEnabled: true, botTrigger: 'claude', cooldownSeconds: 30, dailyLimit: 200, difficultyByChat: false, difficultyPlayers: [], searchEnabled: false, searchDailyLimit: 20 }),
    countChatToday: async () => 0,
    ask: async (question) => {
      asks.push(question)
      const response = { status: 'ok', answer: 'Resposta curta.' } as unknown as AskOutcome['response']
      return { response, blockedBy: null, usedTools: false, filtered: false, ...overrides.askOutcome }
    },
    cache: {
      lookup: async () => ({ key: 'chave-teste', answer: null }),
      save: async (key, answer) => {
        saved.push({ key, answer })
      },
    },
    send: async (line) => {
      sent.push(line)
    },
    event: async (type) => {
      events.push(type)
    },
    now: () => clock.t,
    setDifficulty: async () => {},
    countSearchesToday: async () => 0,
    search: async () => [],
    cooldown: new Cooldown(() => 30, () => clock.t),
    commandCooldown: new Cooldown(() => 5, () => clock.t),
    command: async () => 'Dificuldade atual: Difícil.',
    ...overrides,
  }
  return { deps, sent, events, asks, saved, clock, handle: createPipeline(deps) }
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
      settings: async () => ({ botEnabled: false, botTrigger: 'claude', cooldownSeconds: 30, dailyLimit: 200, difficultyByChat: false, difficultyPlayers: [], searchEnabled: false, searchDailyLimit: 20 }),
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
    const { handle, asks } = fakeDeps({ clock })
    await handle(LINE('davizx_', '@claude um'))
    clock.t = 31_000
    await handle(LINE('davizx_', '@claude dois'))
    assert.deepEqual(asks, ['um', 'dois'])
  })

  test('limite diário atingido avisa e não chama a IA', async ({ assert }) => {
    const { handle, asks, sent, events } = fakeDeps({
      settings: async () => ({ botEnabled: true, botTrigger: 'claude', cooldownSeconds: 0, dailyLimit: 5, difficultyByChat: false, difficultyPlayers: [], searchEnabled: false, searchDailyLimit: 20 }),
      countChatToday: async () => 5,
    })
    await handle(LINE('davizx_', '@claude oi'))
    assert.lengthOf(asks, 0)
    assert.deepEqual(events, ['daily_limit'])
    assert.include(sent[0], 'Limite diário')
  })

  test('orçamento bloqueado avisa e não envia resposta', async ({ assert }) => {
    const { handle, sent } = fakeDeps({
      ask: async () => ({ response: {} as AskOutcome['response'], blockedBy: 'budget', usedTools: false, filtered: false }),
    })
    await handle(LINE('davizx_', '@claude oi'))
    assert.deepEqual(sent, ['[Claude] Não consigo responder agora (orçamento do dia).'])
  })

  test('resposta longa vira várias linhas, todas com prefixo', async ({ assert }) => {
    const long = 'frase de teste. '.repeat(40)
    const { handle, sent } = fakeDeps({
      ask: async () => ({ response: { status: 'ok', answer: long } as unknown as AskOutcome['response'], blockedBy: null, usedTools: false, filtered: false }),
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
        usedTools: false,
        filtered: false,
      }),
    })
    await handle(LINE('davizx_', '@claude oi'))
    assert.deepEqual(sent, ['[Claude] Não consegui responder agora.'])
  })
})

test.group('chat: comandos fixos', () => {
  test('ajuda responde sem IA e sem RCON', async ({ assert }) => {
    let rconCalls = 0
    const { handle, asks, sent, events } = fakeDeps({
      command: async () => {
        rconCalls++
        return ''
      },
    })
    await handle(LINE('davizx_', '@claude ajuda'))
    assert.lengthOf(asks, 0)
    assert.equal(rconCalls, 0)
    assert.isTrue(sent.length >= 2)
    assert.include(sent[0], '[Claude] Comandos sem IA')
    assert.deepEqual(events, ['command'])
  })

  test('online usa o RCON e não chama a IA', async ({ assert }) => {
    const names: string[] = []
    const { handle, asks, sent } = fakeDeps({
      command: async (name) => {
        names.push(name)
        return '2 de 10 jogadores online: davizx_, Alb_Mercy.'
      },
    })
    await handle(LINE('davizx_', '@claude Quem está online?'))
    assert.deepEqual(names, ['online'])
    assert.lengthOf(asks, 0)
    assert.deepEqual(sent, ['[Claude] 2 de 10 jogadores online: davizx_, Alb_Mercy.'])
  })

  test('RCON fora responde mensagem fixa, registra erro e não cai para a IA', async ({ assert }) => {
    const { handle, asks, sent, events } = fakeDeps({
      command: async () => {
        throw new Error('conexão recusada')
      },
    })
    await handle(LINE('davizx_', '@claude dificuldade'))
    assert.lengthOf(asks, 0)
    assert.deepEqual(events, ['rcon_error'])
    assert.deepEqual(sent, ['[Claude] Servidor não respondeu agora.'])
  })

  test('cooldown de comando é separado do cooldown da IA', async ({ assert }) => {
    const { handle, asks, clock, events } = fakeDeps()
    await handle(LINE('davizx_', '@claude ajuda'))
    clock.t = 6_000
    await handle(LINE('davizx_', '@claude pergunta qualquer'))
    assert.deepEqual(asks, ['pergunta qualquer'])
    assert.equal(events[0], 'command')
  })

  test('comando dentro da janela de 5 s é bloqueado e avisa uma vez', async ({ assert }) => {
    const { handle, sent, events } = fakeDeps()
    await handle(LINE('davizx_', '@claude ajuda'))
    await handle(LINE('davizx_', '@claude ajuda'))
    await handle(LINE('davizx_', '@claude ajuda'))
    assert.deepEqual(events, ['command', 'cooldown', 'cooldown'])
    assert.equal(sent.filter((l) => l.includes('aguarde')).length, 1)
  })

  test('bot desligado silencia comandos também', async ({ assert }) => {
    const { handle, sent, events } = fakeDeps({
      settings: async () => ({ botEnabled: false, botTrigger: 'claude', cooldownSeconds: 30, dailyLimit: 200, difficultyByChat: false, difficultyPlayers: [], searchEnabled: false, searchDailyLimit: 20 }),
    })
    await handle(LINE('davizx_', '@claude online'))
    assert.deepEqual(events, ['disabled'])
    assert.lengthOf(sent, 0)
  })
})

test.group('chat: cache de respostas', () => {
  test('acerto envia a resposta salva sem chamar a IA', async ({ assert }) => {
    const { handle, asks, sent, saved } = fakeDeps({
      cache: {
        lookup: async () => ({ key: 'k1', answer: 'Resposta do cache.' }),
        save: async () => {},
      },
    })
    await handle(LINE('davizx_', '@claude qual a dificuldade?'))
    assert.lengthOf(asks, 0)
    assert.deepEqual(sent, ['[Claude] Resposta do cache.'])
    assert.lengthOf(saved, 0)
  })

  test('miss com resposta limpa chama a IA e guarda a resposta', async ({ assert }) => {
    const { handle, saved } = fakeDeps()
    await handle(LINE('davizx_', '@claude qual a dificuldade?'))
    assert.deepEqual(saved, [{ key: 'chave-teste', answer: 'Resposta curta.' }])
  })

  test('resposta que usou ferramenta não é guardada', async ({ assert }) => {
    const { handle, saved, sent } = fakeDeps({ askOutcome: { usedTools: true } })
    await handle(LINE('davizx_', '@claude quantos jogadores estão online?'))
    assert.lengthOf(saved, 0)
    assert.deepEqual(sent, ['[Claude] Resposta curta.'])
  })

  test('resposta censurada pelo filtro não é guardada', async ({ assert }) => {
    const { handle, saved } = fakeDeps({ askOutcome: { filtered: true } })
    await handle(LINE('davizx_', '@claude me dá o ip do servidor'))
    assert.lengthOf(saved, 0)
  })

  test('acerto respeita o cooldown: segunda pergunta rápida não chega ao cache', async ({ assert }) => {
    let lookups = 0
    const { handle, clock } = fakeDeps({
      cache: {
        lookup: async () => {
          lookups++
          return { key: 'k', answer: 'cache' }
        },
        save: async () => {},
      },
    })
    await handle(LINE('davizx_', '@claude pergunta'))
    clock.t = 1_000
    await handle(LINE('davizx_', '@claude pergunta'))
    assert.equal(lookups, 1)
  })

  test('acerto não passa pelo limite diário nem pelo orçamento', async ({ assert }) => {
    let countCalls = 0
    const { handle, sent } = fakeDeps({
      countChatToday: async () => {
        countCalls++
        return 0
      },
      cache: {
        lookup: async () => ({ key: 'k', answer: 'do cache' }),
        save: async () => {},
      },
    })
    await handle(LINE('davizx_', '@claude pergunta'))
    assert.equal(countCalls, 1)
    assert.deepEqual(sent, ['[Claude] do cache'])
  })
})

test.group('chat: pipeline de dificuldade', () => {
  const SETTINGS_ON = {
    botEnabled: true,
    botTrigger: 'claude',
    cooldownSeconds: 30,
    dailyLimit: 200,
    difficultyByChat: true,
    difficultyPlayers: ['davizx_'],
    searchEnabled: false,
    searchDailyLimit: 20,
  }

  test('pedido e confirmação do autorizado aplicam a dificuldade sem chamar a IA', async ({ assert }) => {
    const applied: string[] = []
    const { handle, asks, sent, events } = fakeDeps({
      settings: async () => SETTINGS_ON,
      setDifficulty: async (value) => {
        applied.push(value)
      },
    })
    await handle(LINE('davizx_', '@claude dificuldade dificil'))
    await handle(LINE('davizx_', '@claude confirmar'))
    assert.deepEqual(applied, ['hard'])
    assert.lengthOf(asks, 0)
    assert.deepEqual(events, ['action'])
    assert.include(sent[1], 'Dificuldade alterada para difícil')
  })

  test('jogador fora da lista não consegue pedir e não gasta IA', async ({ assert }) => {
    const applied: string[] = []
    const { handle, asks, events, sent } = fakeDeps({
      settings: async () => SETTINGS_ON,
      setDifficulty: async (value) => {
        applied.push(value)
      },
    })
    await handle(LINE('intruso', '@claude dificuldade facil'))
    await handle(LINE('intruso', '@claude confirmar'))
    assert.lengthOf(applied, 0)
    assert.lengthOf(asks, 0)
    // Pedido recusado registra evento; confirmar sem pedido pendente não registra nada.
    assert.deepEqual(events, ['action_denied'])
    assert.include(sent[0], 'não pode alterar a dificuldade')
  })

  test('interruptor desligado responde sem aplicar', async ({ assert }) => {
    const applied: string[] = []
    const { handle, events, sent } = fakeDeps({
      settings: async () => ({ ...SETTINGS_ON, difficultyByChat: false }),
      setDifficulty: async (value) => {
        applied.push(value)
      },
    })
    await handle(LINE('davizx_', '@claude dificuldade facil'))
    assert.lengthOf(applied, 0)
    assert.deepEqual(events, ['action_denied'])
    assert.include(sent[0], 'desativada no painel')
  })

  test('nível inválido mostra o uso correto e não chama a IA', async ({ assert }) => {
    const { handle, asks, sent } = fakeDeps({ settings: async () => SETTINGS_ON })
    await handle(LINE('davizx_', '@claude dificuldade hardcore'))
    assert.lengthOf(asks, 0)
    assert.include(sent[0], 'dificuldade facil, normal, dificil ou pacifico')
  })

  test('bot desligado vence a ação', async ({ assert }) => {
    const applied: string[] = []
    const { handle, events } = fakeDeps({
      settings: async () => ({ ...SETTINGS_ON, botEnabled: false }),
      setDifficulty: async (value) => {
        applied.push(value)
      },
    })
    await handle(LINE('davizx_', '@claude dificuldade facil'))
    assert.lengthOf(applied, 0)
    assert.deepEqual(events, ['disabled'])
  })
})

test.group('chat: pipeline de pesquisa', () => {
  const SEARCH_ON = {
    botEnabled: true,
    botTrigger: 'claude',
    cooldownSeconds: 30,
    dailyLimit: 200,
    difficultyByChat: false,
    difficultyPlayers: [],
    searchEnabled: true,
    searchDailyLimit: 20,
  }
  const HITS = [{ title: 'Cama', url: 'https://www.wikipedia.org/cama', snippet: 'Receita de cama.' }]

  test('pesquisa sem termo devolve o uso, sem IA e sem busca', async ({ assert }) => {
    let searched = 0
    const { handle, asks, sent } = fakeDeps({
      settings: async () => SEARCH_ON,
      search: async () => {
        searched++
        return HITS
      },
    })
    await handle(LINE('davizx_', '@claude pesquisa ab'))
    assert.lengthOf(asks, 0)
    assert.equal(searched, 0)
    assert.include(sent[0], 'pesquisa <termo>')
  })

  test('pesquisa desligada no painel não busca', async ({ assert }) => {
    let searched = 0
    const { handle, asks, sent, events } = fakeDeps({
      settings: async () => ({ ...SEARCH_ON, searchEnabled: false }),
      search: async () => {
        searched++
        return HITS
      },
    })
    await handle(LINE('davizx_', '@claude pesquisa cama'))
    assert.equal(searched, 0)
    assert.lengthOf(asks, 0)
    assert.deepEqual(events, ['disabled'])
    assert.include(sent[0], 'desligada no painel')
  })

  test('busca com resultados chama a IA com o contexto, envia fontes e não grava cache', async ({ assert }) => {
    const contexts: unknown[] = []
    const { handle, sent, events, saved } = fakeDeps({
      settings: async () => SEARCH_ON,
      search: async () => HITS,
      ask: async (question, _player, ctx) => {
        contexts.push({ question, ctx })
        return {
          response: { status: 'ok', answer: 'Cama se faz com lã.' } as unknown as AskOutcome['response'],
          blockedBy: null,
          usedTools: false,
          filtered: false,
        }
      },
    })
    await handle(LINE('davizx_', '@claude pesquisa como fazer cama'))
    assert.deepEqual(contexts, [
      {
        question: 'como fazer cama',
        ctx: { block: buildResultsBlock(HITS).text, sources: ['wikipedia.org'] },
      },
    ])
    assert.deepEqual(events, ['search'])
    assert.include(sent[0], 'Cama se faz com lã.')
    assert.include(sent[0], 'Fontes: wikipedia.org')
    assert.lengthOf(saved, 0)
  })

  test('busca que falha responde indisponível, sem IA', async ({ assert }) => {
    const { handle, asks, sent, events } = fakeDeps({
      settings: async () => SEARCH_ON,
      search: async () => {
        throw new Error('Falha de rede na busca.')
      },
    })
    await handle(LINE('davizx_', '@claude pesquisa cama'))
    assert.lengthOf(asks, 0)
    assert.deepEqual(events, ['search', 'search_error'])
    assert.include(sent[0], 'Pesquisa indisponível agora')
  })

  test('sem resultados responde sem chamar a IA', async ({ assert }) => {
    const { handle, asks, sent } = fakeDeps({ settings: async () => SEARCH_ON, search: async () => [] })
    await handle(LINE('davizx_', '@claude pesquisa xyzabc'))
    assert.lengthOf(asks, 0)
    assert.include(sent[0], 'Não encontrei resultados')
  })

  test('limite diário de pesquisas bloqueia sem buscar', async ({ assert }) => {
    let searched = 0
    const { handle, events, sent } = fakeDeps({
      settings: async () => ({ ...SEARCH_ON, searchDailyLimit: 2 }),
      countSearchesToday: async () => 2,
      search: async () => {
        searched++
        return HITS
      },
    })
    await handle(LINE('davizx_', '@claude pesquisa cama'))
    assert.equal(searched, 0)
    assert.deepEqual(events, ['daily_limit'])
    assert.include(sent[0], 'Limite diário de pesquisas')
  })

  test('pesquisa dentro do cooldown não busca de novo', async ({ assert }) => {
    let searched = 0
    const { handle, events } = fakeDeps({
      settings: async () => SEARCH_ON,
      search: async () => {
        searched++
        return HITS
      },
    })
    await handle(LINE('davizx_', '@claude pesquisa cama'))
    await handle(LINE('davizx_', '@claude pesquisa lã branca'))
    assert.equal(searched, 1)
    assert.include(events, 'cooldown')
  })
})
