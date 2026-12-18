import type { Chunk } from '#services/knowledge/loader'

const STOPWORDS = new Set([
  'a', 'o', 'as', 'os', 'de', 'do', 'da', 'dos', 'das', 'em', 'no', 'na', 'nos', 'nas',
  'um', 'uma', 'e', 'ou', 'que', 'pra', 'para', 'por', 'com', 'se', 'eu', 'voce', 'você',
  'como', 'qual', 'quais', 'é', 'e', 'me', 'meu', 'minha', 'esse', 'essa', 'isso', 'ai',
  'aí', 'the', 'is', 'to',
])

const MAX_RESULTS = 3
const MAX_CHARS = 2000

/** Minúsculas, sem acento, sem pontuação e sem palavras vazias. */
export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 1 && !STOPWORDS.has(t))
}

function normalizeWord(word: string): string {
  return word.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
}

/** Pontuação: título vale 3, tag vale 2, texto vale 1 por termo encontrado. */
export function scoreChunk(chunk: Chunk, queryTerms: string[]): number {
  const titleTerms = new Set(tokenize(chunk.title))
  const tagTerms = new Set(chunk.tags.flatMap((t) => tokenize(t)))
  const bodyTerms = new Set(tokenize(`${chunk.heading} ${chunk.text}`))

  let score = 0
  for (const term of queryTerms) {
    if (titleTerms.has(term)) score += 3
    if (tagTerms.has(term)) score += 2
    if (bodyTerms.has(term)) score += 1
  }
  return score
}

export interface SearchResult {
  chunks: Chunk[]
  text: string
}

/** Devolve até 3 pedaços relevantes, com no máximo 2000 caracteres somados. */
export function search(chunks: Chunk[], question: string): SearchResult {
  const terms = tokenize(question).map(normalizeWord)
  if (terms.length === 0) return { chunks: [], text: '' }

  const ranked = chunks
    .map((chunk) => ({ chunk, score: scoreChunk(chunk, terms) }))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score)

  const picked: Chunk[] = []
  let total = 0
  for (const { chunk } of ranked) {
    if (picked.length >= MAX_RESULTS) break
    if (total + chunk.text.length > MAX_CHARS) continue
    picked.push(chunk)
    total += chunk.text.length
  }

  const text = picked
    .map((c) => `[${c.title}${c.heading ? ' · ' + c.heading : ''}]\n${c.text}`)
    .join('\n\n')

  return { chunks: picked, text }
}
