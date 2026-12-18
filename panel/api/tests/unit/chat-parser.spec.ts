import { test } from '@japa/runner'
import { findRequest, parseChat } from '#services/chat/parser'

// Mesmos casos de listener/test_listener.py.
const SAMPLE = [
  '[18:52:09 INFO]: [Not Secure] <davizx_> oi pessoal',
  '[18:52:10 INFO]: [Not Secure] <.IagoVFDM3> @claude qual a seed?',
  '[18:52:11 INFO]: <sthedodavi> @CLAUDE quanto é 2+2',
  '[18:52:12 INFO]: [Not Secure] <Alb_Mercy> @claude',
  '[18:52:13 INFO]: [Rcon] [Claude] resposta do bot',
  '[18:52:14 INFO]: [Not Secure] <davizx_> sem gatilho aqui',
  '[18:52:15 INFO]: davizx_ joined the game',
  '[18:52:16 INFO]: [Not Secure] <davizx_> texto com @claudia no meio',
]

test.group('chat: parser (porta do Python)', () => {
  test('formato real do Fabric (linha do servidor de teste)', ({ assert }) => {
    const line = '[18:03:57] [Server thread/INFO]: [Not Secure] <Alb_Mercy> @claude qual a dificuldade'
    const msg = parseChat(line)
    assert.equal(msg?.name, 'Alb_Mercy')
    assert.deepEqual(findRequest(msg!), {
      player: 'Alb_Mercy',
      question: 'qual a dificuldade',
      time: '18:03:57',
    })
  })

  test('formato Fabric sem prefixo Not Secure', ({ assert }) => {
    assert.equal(parseChat('[18:03:57] [Server thread/INFO]: <Davi> oi')?.text, 'oi')
  })

  test('linha de sistema no formato Fabric não é chat', ({ assert }) => {
    assert.isNull(parseChat('[18:03:57] [Server thread/INFO]: Alb_Mercy joined the game'))
  })

  test('linha de chat com prefixo Not Secure', ({ assert }) => {
    const msg = parseChat(SAMPLE[0])
    assert.equal(msg?.name, 'davizx_')
    assert.equal(msg?.text, 'oi pessoal')
  })

  test('linha de chat sem prefixo', ({ assert }) => {
    assert.equal(parseChat(SAMPLE[2])?.name, 'sthedodavi')
  })

  test('linhas que não são chat são ignoradas', ({ assert }) => {
    assert.isNull(parseChat(SAMPLE[6]))
    assert.isNull(parseChat('[18:52:15 INFO]: Done (3.2s)!'))
  })

  test('gatilho sem distinção de maiúsculas extrai a pergunta', ({ assert }) => {
    assert.equal(findRequest(parseChat(SAMPLE[2])!)?.question, 'quanto é 2+2')
  })

  test('gatilho sem pergunta é ignorado', ({ assert }) => {
    assert.isNull(findRequest(parseChat(SAMPLE[3])!))
  })

  test('resposta do bot via RCON não é chat', ({ assert }) => {
    assert.isNull(parseChat(SAMPLE[4]))
  })

  test('chat normal não é pedido', ({ assert }) => {
    assert.isNull(findRequest(parseChat(SAMPLE[5])!))
  })

  test('palavra parecida não dispara', ({ assert }) => {
    assert.isNull(findRequest(parseChat(SAMPLE[7])!))
  })

  test('texto começando com [Claude] é ignorado', ({ assert }) => {
    const msg = parseChat('[18:52:20 INFO]: [Not Secure] <davizx_> [Claude] @claude oi')
    assert.isNull(findRequest(msg!))
  })

  test('nome Bedrock com ponto é aceito', ({ assert }) => {
    assert.equal(findRequest(parseChat(SAMPLE[1])!)?.player, '.IagoVFDM3')
  })
})

const LINE = '[18:03:57] [Server thread/INFO]: [Not Secure] <Alb_Mercy> @bot qual a dificuldade'

test.group('gatilho configurável', () => {
  test('usa o gatilho informado no lugar de @claude', ({ assert }) => {
    const msg = parseChat(LINE)!
    assert.equal(findRequest(msg, 'bot')?.question, 'qual a dificuldade')
    assert.isNull(findRequest(parseChat(SAMPLE[2])!, 'bot'))
  })

  test('sem gatilho informado, mantém @claude', ({ assert }) => {
    assert.equal(findRequest(parseChat(SAMPLE[2])!)?.question, 'quanto é 2+2')
  })

  test('nome inválido cai no padrão seguro e não vira regex livre', ({ assert }) => {
    const msg = parseChat(SAMPLE[2])!
    assert.equal(findRequest(msg, 'a.*b')?.question, 'quanto é 2+2')
  })
})
