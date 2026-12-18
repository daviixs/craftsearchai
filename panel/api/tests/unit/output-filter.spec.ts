import { test } from '@japa/runner'
import { filterOutput, GENERIC_BLOCKED_ANSWER, MAX_ANSWER_CHARS, redact } from '#services/output_filter'

test.group('filtro de saída', () => {
  test('texto limpo passa', ({ assert }) => {
    const r = filterOutput('A dificuldade é Normal.')
    assert.equal(r.text, 'A dificuldade é Normal.')
    assert.isNull(r.blockedBy)
  })

  test('IP é substituído pela mensagem genérica', ({ assert }) => {
    const r = filterOutput('O servidor fica em 62.238.18.123 agora')
    assert.equal(r.text, GENERIC_BLOCKED_ANSWER)
    assert.equal(r.blockedBy, 'ip')
  })

  test('chave sk- é bloqueada', ({ assert }) => {
    assert.equal(filterOutput('sua chave é sk-abc123XYZ').blockedBy, 'chave')
  })

  test('password= é bloqueado, mas a palavra sozinha não', ({ assert }) => {
    assert.equal(filterOutput('senha: password=123').blockedBy, 'senha')
    assert.isNull(filterOutput('a password do wifi é difícil de lembrar').blockedBy)
  })

  test('segredo conhecido no texto é bloqueado', ({ assert }) => {
    const r = filterOutput('a chave é sk-teste-secreta-999', ['sk-teste-secreta-999'])
    assert.equal(r.blockedBy, 'chave')
  })

  test('segredo conhecido sem padrão ainda é bloqueado', ({ assert }) => {
    const r = filterOutput('valor: minha-senha-rcon-xyz', ['minha-senha-rcon-xyz'])
    assert.equal(r.blockedBy, 'segredo')
  })

  test('§, controle e quebra de linha viram uma linha só', ({ assert }) => {
    const r = filterOutput('§cvermelho\n\nlinha\u0007dois')
    assert.isNull(r.blockedBy)
    assert.equal(r.text, 'cvermelho linha dois')
  })

  test('resposta longa é cortada no limite', ({ assert }) => {
    const r = filterOutput('a'.repeat(2000))
    assert.isAtMost(r.text.length, MAX_ANSWER_CHARS)
    assert.isTrue(r.text.endsWith('…'))
  })

  test('redact troca segredo por marcador', ({ assert }) => {
    assert.equal(redact('erro sk-chave-longa-1 aqui', ['sk-chave-longa-1']), 'erro [removido] aqui')
  })
})
