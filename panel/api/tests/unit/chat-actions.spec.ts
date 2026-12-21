import { test } from '@japa/runner'
import { DifficultyActions, isAllowed, parsePlayerList, CONFIRM_SECONDS } from '#services/chat/actions'
import { parseAction } from '#services/chat/commands'

const OPEN = { enabled: true, allowed: true }

function setup() {
  const applied: string[] = []
  const clock = { t: 0 }
  const actions = new DifficultyActions(
    async (value) => {
      applied.push(value)
    },
    () => clock.t,
  )
  return { actions, applied, clock }
}

test.group('chat: parser de ações', () => {
  test('reconhece os quatro níveis, com e sem acento', ({ assert }) => {
    assert.deepEqual(parseAction('dificuldade facil'), { kind: 'set', label: 'facil' })
    assert.deepEqual(parseAction('Dificuldade Difícil'), { kind: 'set', label: 'dificil' })
    assert.deepEqual(parseAction('dificuldade pacífico'), { kind: 'set', label: 'pacifico' })
    assert.deepEqual(parseAction('dificuldade normal'), { kind: 'set', label: 'normal' })
  })

  test('nível desconhecido vira erro de uso, não vai para a IA', ({ assert }) => {
    assert.deepEqual(parseAction('dificuldade hardcore'), { kind: 'set-invalid' })
    assert.deepEqual(parseAction('dificuldade easy'), { kind: 'set-invalid' })
  })

  test('"dificuldade" sozinho e frases longas não são ação', ({ assert }) => {
    assert.isNull(parseAction('dificuldade'))
    assert.isNull(parseAction('qual a dificuldade do jogo agora'))
  })

  test('confirmar é reconhecido, com ou sem pontuação', ({ assert }) => {
    assert.deepEqual(parseAction('confirmar'), { kind: 'confirm' })
    assert.deepEqual(parseAction('Confirmar!'), { kind: 'confirm' })
    assert.isNull(parseAction('confirma aí'))
  })
})

test.group('chat: lista de autorizados', () => {
  test('lista vazia não autoriza ninguém', ({ assert }) => {
    assert.deepEqual(parsePlayerList(''), [])
    assert.isFalse(isAllowed([], 'davizx_'))
  })

  test('nick é comparado sem diferenciar maiúsculas', ({ assert }) => {
    const list = parsePlayerList('DaviZX_, outro')
    assert.deepEqual(list, ['davizx_', 'outro'])
    assert.isTrue(isAllowed(list, 'davizx_'))
    assert.isTrue(isAllowed(list, 'DAVIZX_'))
    assert.isFalse(isAllowed(list, 'intruso'))
  })
})

test.group('chat: troca de dificuldade', () => {
  test('interruptor desligado recusa sem aplicar nada', async ({ assert }) => {
    const { actions, applied } = setup()
    const out = actions.request('davizx_', 'facil', { enabled: false, allowed: true }, 'claude')
    assert.equal(out.event, 'action_denied')
    assert.equal(out.reason, 'desativado')
    assert.include(out.reply!, 'desativada no painel')
    assert.lengthOf(applied, 0)
  })

  test('jogador fora da lista é recusado e a recusa não revela a lista', async ({ assert }) => {
    const { actions } = setup()
    const out = actions.request('intruso', 'facil', { enabled: true, allowed: false }, 'claude')
    assert.equal(out.event, 'action_denied')
    assert.equal(out.reason, 'sem permissão')
    assert.notInclude(out.reply!, 'davizx_')
  })

  test('pedido autorizado pede confirmação e não aplica ainda', async ({ assert }) => {
    const { actions, applied } = setup()
    const out = actions.request('davizx_', 'dificil', OPEN, 'claude')
    assert.isNull(out.event)
    assert.include(out.reply!, '@claude confirmar')
    assert.include(out.reply!, `${CONFIRM_SECONDS} s`)
    assert.lengthOf(applied, 0)
  })

  test('confirmação do mesmo jogador aplica o valor do RCON e registra ação', async ({ assert }) => {
    const { actions, applied } = setup()
    actions.request('davizx_', 'dificil', OPEN, 'claude')
    const out = await actions.confirm('davizx_', OPEN)
    assert.deepEqual(applied, ['hard'])
    assert.equal(out.event, 'action')
    assert.equal(out.reason, 'dificuldade dificil')
    assert.include(out.reply!, 'Dificuldade alterada para difícil por davizx_')
  })

  test('pacífico vira peaceful e fácil vira easy no RCON', async ({ assert }) => {
    const { actions, applied } = setup()
    actions.request('davizx_', 'pacifico', OPEN, 'claude')
    await actions.confirm('davizx_', OPEN)
    actions.request('davizx_', 'facil', OPEN, 'claude')
    await actions.confirm('davizx_', OPEN)
    assert.deepEqual(applied, ['peaceful', 'easy'])
  })

  test('confirmação de outro jogador não aplica e não cancela o pedido', async ({ assert }) => {
    const { actions, applied } = setup()
    actions.request('davizx_', 'facil', OPEN, 'claude')
    const other = await actions.confirm('outro_admin', OPEN)
    assert.equal(other.event, null)
    assert.include(other.reply!, 'não há troca de dificuldade pendente para você')
    assert.lengthOf(applied, 0)
    // O pedido original continua válido para o dono.
    await actions.confirm('davizx_', OPEN)
    assert.deepEqual(applied, ['easy'])
  })

  test('confirmação depois do prazo expira e não aplica', async ({ assert }) => {
    const { actions, applied, clock } = setup()
    actions.request('davizx_', 'facil', OPEN, 'claude')
    clock.t = (CONFIRM_SECONDS + 1) * 1000
    const out = await actions.confirm('davizx_', OPEN)
    assert.equal(out.event, 'action_expired')
    assert.lengthOf(applied, 0)
  })

  test('confirmação exatamente no prazo ainda vale', async ({ assert }) => {
    const { actions, applied, clock } = setup()
    actions.request('davizx_', 'facil', OPEN, 'claude')
    clock.t = CONFIRM_SECONDS * 1000
    await actions.confirm('davizx_', OPEN)
    assert.deepEqual(applied, ['easy'])
  })

  test('novo pedido substitui o anterior', async ({ assert }) => {
    const { actions, applied } = setup()
    actions.request('davizx_', 'facil', OPEN, 'claude')
    actions.request('davizx_', 'dificil', OPEN, 'claude')
    await actions.confirm('davizx_', OPEN)
    assert.deepEqual(applied, ['hard'])
  })

  test('confirmação sem pedido pendente não aplica', async ({ assert }) => {
    const { actions, applied } = setup()
    const out = await actions.confirm('davizx_', OPEN)
    assert.isNull(out.event)
    assert.lengthOf(applied, 0)
  })

  test('um pedido só é aplicado uma vez', async ({ assert }) => {
    const { actions, applied } = setup()
    actions.request('davizx_', 'facil', OPEN, 'claude')
    await actions.confirm('davizx_', OPEN)
    await actions.confirm('davizx_', OPEN)
    assert.deepEqual(applied, ['easy'])
  })

  test('falha do RCON registra rcon_error e não marca como feito', async ({ assert }) => {
    const actions = new DifficultyActions(async () => {
      throw new Error('conexão recusada')
    })
    actions.request('davizx_', 'facil', OPEN, 'claude')
    const out = await actions.confirm('davizx_', OPEN)
    assert.equal(out.event, 'rcon_error')
    assert.notInclude(out.reply!, 'conexão')
    assert.equal(out.reason, 'dificuldade facil')
  })

  test('interruptor desligado depois do pedido bloqueia a confirmação', async ({ assert }) => {
    const { actions, applied } = setup()
    actions.request('davizx_', 'facil', OPEN, 'claude')
    const out = await actions.confirm('davizx_', { enabled: false, allowed: true })
    assert.equal(out.event, 'action_denied')
    assert.lengthOf(applied, 0)
  })
})
