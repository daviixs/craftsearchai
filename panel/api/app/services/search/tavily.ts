import { sanitizeHits, MAX_HITS, type SearchHit } from '#services/search/format'

export const TAVILY_URL = 'https://api.tavily.com/search'
export const SEARCH_TIMEOUT_MS = 5000

/** Erro seguro para log e chat. Nunca inclui a chave nem a resposta crua. */
export class SearchError extends Error {}

export interface SearchOptions {
  apiKey: string
  fetchImpl?: typeof fetch
  timeoutMs?: number
}

/**
 * Busca na Tavily e devolve até MAX_HITS resultados limpos.
 * Não segue links: usa só título, URL e o trecho (campo content) que a API devolve.
 */
export async function searchWeb(query: string, options: SearchOptions): Promise<SearchHit[]> {
  const fetchImpl = options.fetchImpl ?? fetch

  let response: Response
  try {
    response = await fetchImpl(TAVILY_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${options.apiKey}`,
      },
      body: JSON.stringify({
        query,
        max_results: MAX_HITS,
        search_depth: 'basic',
        include_answer: false,
        include_raw_content: false,
        topic: 'general',
      }),
      signal: AbortSignal.timeout(options.timeoutMs ?? SEARCH_TIMEOUT_MS),
    })
  } catch {
    throw new SearchError('Falha de rede na busca.')
  }

  if (!response.ok) throw new SearchError(`Busca recusada pela API (HTTP ${response.status}).`)

  let body: unknown
  try {
    body = await response.json()
  } catch {
    throw new SearchError('Resposta inválida da API de busca.')
  }

  const results = (body as { results?: unknown })?.results
  if (!Array.isArray(results)) return []
  // Tavily chama o trecho de "content"; o sanitizador usa "description".
  const mapped = results.map((item) => {
    const r = item as { title?: unknown; url?: unknown; content?: unknown }
    return { title: r.title, url: r.url, description: r.content }
  })
  return sanitizeHits(mapped)
}
