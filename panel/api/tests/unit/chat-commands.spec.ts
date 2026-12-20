import { test } from '@japa/runner'
import { formatDifficulty, formatOnline, helpLines, matchCommand, normalizeQuestion, parseSearch } from '#services/chat/commands'

test.group('chat: normalização de comandos', () => {
  test('ignora maiúsculas, acento, pontuação e espaços extras', ({ assert }) => {
    assert.equal(normalizeQuestion('  Quem   ESTÁ online?! '), 'quem esta online')
    assert.equal(normalizeQuestion('Dificuldade.'), 'dificuldade')
  })

  test('reconhece comandos e aliases', ({ assert }) => {
    assert.equal(matchCommand('ajuda'), 'ajuda')
    assert.equal(matchCommand('Comandos?'), 'ajuda')
    assert.equal(matchCommand('online'), 'online')
    assert.equal(matchCommand('jogadores'), 'online')
    assert.equal(matchCommand('Quem está online?'), 'online')
    assert.equal(matchCommand('dificuldade'), 'dificuldade')
  })

  test('pergunta fora da tabela não é comando (vai para a IA)', ({ assert }) => {
    assert.isNull(matchCommand('qual a dificuldade do servidor?'))
    assert.isNull(matchCommand('online agora mesmo quem joga'))
    assert.isNull(matchCommand('ajuda com o mundo'))
    assert.isNull(matchCommand(''))
  })
})

test.group('chat: formatação de comandos', () => {
  test('online formata com nomes e sem nomes', ({ assert }) => {
    assert.equal(
      formatOnline('There are 2 of a max of 10 players online: davizx_, Alb_Mercy'),
      '2 de 10 jogadores online: davizx_, Alb_Mercy.',
    )
    assert.equal(formatOnline('There are 0 of a max of 10 players online:'), '0 de 10 jogadores online.')
  })

  test('online lança erro se o formato mudar', ({ assert }) => {
    assert.throws(() => formatOnline('texto inesperado'))
  })

  test('dificuldade traduz o valor do servidor', ({ assert }) => {
    assert.equal(formatDifficulty('The difficulty is set to hard'), 'Dificuldade atual: Difícil.')
    assert.throws(() => formatDifficulty('nada aqui'))
  })

  test('ajuda usa o gatilho configurado e explica o que o bot faz', ({ assert }) => {
    const lines = helpLines('bot')
    assert.isTrue(lines.some((l) => l.includes('@bot ajuda')))
    assert.isTrue(lines.some((l) => l.includes('@bot <pergunta>')))
    assert.isTrue(lines.some((l) => l.includes('Sou uma IA')))
    assert.isTrue(lines.some((l) => l.includes('regras')))
    assert.isTrue(lines.some((l) => l.includes('@bot dificuldade facil | normal | dificil | pacifico')))
  })

  test('cada linha da ajuda cabe em uma mensagem do chat', ({ assert }) => {
    for (const line of helpLines('claude')) {
      assert.isBelow(line.length, 180)
    }
  })
})

test.group('chat: pesquisa', () => {
  test('reconhece pesquisa com termo e preserva o texto original', ({ assert }) => {
    assert.deepEqual(parseSearch('pesquisa como fazer uma cama'), { query: 'como fazer uma cama' })
    assert.deepEqual(parseSearch('Pesquisa: Cama?'), { query: 'Cama?' })
  })

  test('termo curto ou longo demais pede o uso correto', ({ assert }) => {
    assert.equal(parseSearch('pesquisa ab'), 'usage')
    assert.equal(parseSearch('pesquisa'), 'usage')
    assert.equal(parseSearch(`pesquisa ${'a'.repeat(151)}`), 'usage')
  })

  test('outra pergunta não é pesquisa', ({ assert }) => {
    assert.isNull(parseSearch('como faço o cadastro?'))
    assert.isNull(parseSearch('pesquisar algo'))
  })

  test('ajuda mostra o comando de pesquisa', ({ assert }) => {
    assert.isTrue(helpLines('bot').some((l) => l.includes('@bot pesquisa <termo>')))
  })
})
