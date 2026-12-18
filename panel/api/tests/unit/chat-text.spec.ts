import { test } from '@japa/runner'
import { buildTellraw } from '#services/chat/tellraw'
import { splitText } from '#services/chat/splitter'

test.group('chat: tellraw', () => {
  test('aspas e barra invertida viram JSON válido', ({ assert }) => {
    const cmd = buildTellraw('ele disse "oi" \\ fim')
    const json = cmd.slice('tellraw @a '.length)
    assert.equal(JSON.parse(json).text, 'ele disse "oi" \\ fim')
    assert.isTrue(cmd.startsWith('tellraw @a '))
  })

  test('acentos passam sem alteração', ({ assert }) => {
    assert.equal(JSON.parse(buildTellraw('é ç ã').slice(11)).text, 'é ç ã')
  })

  test('§ é recusado', ({ assert }) => {
    assert.throws(() => buildTellraw('§cvermelho'))
  })

  test('quebra de linha e controle são recusados', ({ assert }) => {
    assert.throws(() => buildTellraw('linha\ndois'))
    assert.throws(() => buildTellraw('x\u0007y'))
  })
})

test.group('chat: divisor de resposta', () => {
  test('texto curto vira um pedaço', ({ assert }) => {
    assert.deepEqual(splitText('oi tudo bem'), ['oi tudo bem'])
  })

  test('texto longo vira pedaços de até o limite, sem cortar palavra', ({ assert }) => {
    const text = 'palavra '.repeat(80).trim()
    const pieces = splitText(text, 50)
    assert.isAbove(pieces.length, 1)
    for (const piece of pieces) {
      assert.isBelow(piece.length, 51)
      assert.isTrue(piece.split(' ').every((w) => w === 'palavra'))
    }
  })

  test('palavra maior que o limite é cortada', ({ assert }) => {
    const pieces = splitText('x'.repeat(120), 50)
    assert.deepEqual(pieces.map((p) => p.length), [50, 50, 20])
  })
})
