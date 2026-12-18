import { test } from '@japa/runner'
import testUtils from '@adonisjs/core/services/test_utils'
import { DateTime } from 'luxon'
import AnswerCacheEntry from '#models/answer_cache_entry'
import Response from '#models/response'
import {
  MAX_ENTRIES,
  cacheKey,
  getCached,
  knowledgeFingerprint,
  prune,
  putCached,
  recordCacheHit,
} from '#services/cache/answer_cache'

const BASE = {
  question: 'Qual a dificuldade?',
  provider: 'openrouter',
  model: 'openrouter/free',
  systemPrompt: 'Responda em português.',
  knowledgeFingerprint: 'abc123',
  toolsEnabled: false,
}
const T0 = DateTime.fromISO('2026-12-18T12:00:00')

test.group('cache de respostas: chave', () => {
  test('pergunta com maiúsculas, acento e pontuação diferentes gera a mesma chave', ({ assert }) => {
    assert.equal(cacheKey(BASE), cacheKey({ ...BASE, question: 'qual a DIFICULDADE' }))
    assert.equal(cacheKey(BASE), cacheKey({ ...BASE, question: 'Qual à dificuldade?!' }))
  })

  test('trocar modelo, prompt ou base gera outra chave', ({ assert }) => {
    const original = cacheKey(BASE)
    assert.notEqual(original, cacheKey({ ...BASE, model: 'outro/modelo' }))
    assert.notEqual(original, cacheKey({ ...BASE, systemPrompt: 'Outro prompt.' }))
    assert.notEqual(original, cacheKey({ ...BASE, knowledgeFingerprint: 'outra' }))
    assert.notEqual(original, cacheKey({ ...BASE, provider: 'anthropic' }))
  })

  test('impressão digital muda quando o texto da base muda, e é estável', ({ assert }) => {
    const chunks = [{ doc: 'dificuldades', title: 'Dificuldades', tags: [], heading: 'Geral', text: 'Fácil e Normal.' }]
    const same = [{ ...chunks[0] }]
    const changed = [{ ...chunks[0], text: 'Difícil também.' }]
    assert.equal(knowledgeFingerprint(chunks), knowledgeFingerprint(same))
    assert.notEqual(knowledgeFingerprint(chunks), knowledgeFingerprint(changed))
    assert.notInclude(knowledgeFingerprint(chunks), 'dificuldades')
  })
})

test.group('cache de respostas: armazenamento', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('guarda, devolve e conta o acerto', async ({ assert }) => {
    const key = cacheKey(BASE)
    await putCached(key, 'A dificuldade é Difícil.', 24, T0)
    assert.equal(await getCached(key, T0.plus({ hours: 1 })), 'A dificuldade é Difícil.')
    assert.equal(await getCached(key, T0.plus({ hours: 2 })), 'A dificuldade é Difícil.')
    const row = await AnswerCacheEntry.query().where('key', key).firstOrFail()
    assert.equal(row.hits, 2)
  })

  test('entrada expirada não é devolvida', async ({ assert }) => {
    const key = cacheKey(BASE)
    await putCached(key, 'velha', 24, T0)
    assert.isNull(await getCached(key, T0.plus({ hours: 25 })))
  })

  test('chave desconhecida devolve null', async ({ assert }) => {
    assert.isNull(await getCached('nao-existe', T0))
  })

  test('gravar de novo com a mesma chave substitui a resposta', async ({ assert }) => {
    const key = cacheKey(BASE)
    await putCached(key, 'primeira', 24, T0)
    await putCached(key, 'segunda', 24, T0)
    assert.equal(await getCached(key, T0), 'segunda')
    const total = await AnswerCacheEntry.query().where('key', key).count('* as total')
    assert.equal(Number(total[0].$extras.total), 1)
  })

  test('prune remove expirados e mantém os válidos', async ({ assert }) => {
    await putCached('antiga', 'x', 1, T0)
    await putCached('nova', 'y', 24, T0)
    const removed = await prune(T0.plus({ hours: 5 }))
    assert.equal(removed, 1)
    assert.isNull(await getCached('antiga', T0.plus({ hours: 5 })))
    assert.equal(await getCached('nova', T0.plus({ hours: 5 })), 'y')
  })

  test('prune corta no limite e preserva as entradas mais usadas', async ({ assert }) => {
    const rows = Array.from({ length: MAX_ENTRIES + 5 }, (_, i) => ({
      key: `k${i}`,
      answer: 'a',
      hits: i === 0 ? 99 : 0,
      createdAt: T0,
      expiresAt: T0.plus({ hours: 24 }),
    }))
    await AnswerCacheEntry.createMany(rows)
    await prune(T0)
    const total = await AnswerCacheEntry.query().count('* as total')
    assert.equal(Number(total[0].$extras.total), MAX_ENTRIES)
    assert.isNotNull(await AnswerCacheEntry.query().where('key', 'k0').first())
  })
})

test.group('cache de respostas: registro de acerto', (group) => {
  group.each.setup(() => testUtils.db().truncate())

  test('acerto vira linha source cache, fora da cota de chat', async ({ assert }) => {
    await recordCacheHit({ question: 'qual a dificuldade?', player: 'davizx_', answer: 'Difícil.', provider: 'openrouter', model: 'openrouter/free' })
    const cache = await Response.query().where('source', 'cache').count('* as total')
    const chat = await Response.query().where('source', 'chat').count('* as total')
    assert.equal(Number(cache[0].$extras.total), 1)
    assert.equal(Number(chat[0].$extras.total), 0)
  })
})
