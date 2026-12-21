import { createHash } from 'node:crypto'
import { DateTime } from 'luxon'
import AnswerCacheEntry from '#models/answer_cache_entry'
import Response from '#models/response'
import { normalizeQuestion } from '#services/chat/commands'
import { knowledge } from '#services/knowledge/store'
import type { Chunk } from '#services/knowledge/loader'

/** Máximo de entradas. Acima disso, as menos usadas (e mais antigas) saem primeiro. */
export const MAX_ENTRIES = 500

export interface CacheKeyInput {
  question: string
  provider: string
  model: string
  systemPrompt: string
  /** Impressão digital da base de conhecimento. Muda quando o conteúdo muda. */
  knowledgeFingerprint: string
  /** Com ferramentas ativas, o prompt do modelo muda; a chave precisa refletir isso. */
  toolsEnabled: boolean
}

/** Hash da base inteira. Não expõe nomes de arquivo nem caminhos. */
export function knowledgeFingerprint(chunks: Chunk[]): string {
  const hash = createHash('sha256')
  for (const c of chunks) hash.update(JSON.stringify([c.doc, c.title, c.heading, c.text]))
  return hash.digest('hex')
}

/**
 * Chave da resposta. A pergunta entra normalizada, então "Quem está online?" e
 * "quem esta online" usam a mesma entrada. Qualquer troca de modelo, prompt ou
 * base gera outra chave, e a resposta antiga deixa de ser usada sem limpeza manual.
 */
export function cacheKey(input: CacheKeyInput): string {
  const payload = JSON.stringify([
    normalizeQuestion(input.question),
    input.provider,
    input.model,
    input.systemPrompt,
    input.knowledgeFingerprint,
    input.toolsEnabled,
  ])
  return createHash('sha256').update(payload).digest('hex')
}

/** Impressão digital da base atual, carregando-a se ainda não estiver em memória. */
export async function currentFingerprint(): Promise<string> {
  await knowledge.ensureLoaded()
  return knowledgeFingerprint(knowledge.chunks)
}

/** Resposta salva para a chave, ou null se não existir ou tiver expirado. Conta o acerto. */
export async function getCached(key: string, now: DateTime = DateTime.now()): Promise<string | null> {
  const entry = await AnswerCacheEntry.query()
    .where('key', key)
    .where('expires_at', '>', now.toSQL()!)
    .first()
  if (!entry) return null
  await AnswerCacheEntry.query().where('id', entry.id).increment('hits', 1)
  return entry.answer
}

/**
 * Guarda a resposta. Substitui a entrada anterior com a mesma chave.
 * Aproveita a gravação para tirar o que expirou, para o cache não crescer sem limite.
 */
export async function putCached(key: string, answer: string, ttlHours: number, now: DateTime = DateTime.now()) {
  await AnswerCacheEntry.query().where('key', key).delete()
  await AnswerCacheEntry.create({
    key,
    answer,
    hits: 0,
    createdAt: now,
    expiresAt: now.plus({ hours: ttlHours }),
  })
  await prune(now)
}

/** Apaga todas as entradas. Devolve quantas saíram. */
export async function clearCache(): Promise<number> {
  return Number(await AnswerCacheEntry.query().delete())
}

/** Números para o painel: entradas guardadas e acertos de hoje. */
export async function cacheStats(since: DateTime): Promise<{ entries: number; hitsToday: number }> {
  const entries = Number((await AnswerCacheEntry.query().count('* as total'))[0].$extras.total)
  const hits = await Response.query().where('source', 'cache').where('created_at', '>=', since.toSQL()!).count('* as total')
  return { entries, hitsToday: Number(hits[0].$extras.total) }
}

/**
 * Remove expirados e, se ainda passar do limite, as menos usadas.
 * Devolve quantas entradas saíram.
 */
export async function prune(now: DateTime = DateTime.now()): Promise<number> {
  const expired = await AnswerCacheEntry.query().where('expires_at', '<=', now.toSQL()!).delete()
  let removed = Number(expired)

  const total = Number((await AnswerCacheEntry.query().count('* as total'))[0].$extras.total)
  const excess = total - MAX_ENTRIES
  if (excess > 0) {
    const victims = await AnswerCacheEntry.query().orderBy('hits', 'asc').orderBy('created_at', 'asc').limit(excess)
    const ids = victims.map((v) => v.id)
    if (ids.length > 0) {
      removed += Number(await AnswerCacheEntry.query().whereIn('id', ids).delete())
    }
  }
  return removed
}

/** Registra um acerto como linha do histórico, sem chamada ao modelo. */
export async function recordCacheHit(input: {
  question: string
  player: string | null
  answer: string
  provider: string
  model: string
}): Promise<void> {
  await Response.create({
    source: 'cache',
    player: input.player,
    question: input.question,
    answer: input.answer,
    provider: input.provider,
    model: input.model,
    status: 'ok',
  })
}
