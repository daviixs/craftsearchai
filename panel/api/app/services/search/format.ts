/** Resultado de busca já limpo, pronto para entrar no prompt. */
export interface SearchHit {
  title: string
  url: string
  snippet: string
}

export const MAX_HITS = 3
export const MAX_TITLE_CHARS = 120
export const MAX_SNIPPET_CHARS = 300

/** Remove tags HTML, entidades comuns e espaços repetidos. */
export function cleanText(text: string): string {
  return text
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&lt;/g, '')
    .replace(/&gt;/g, '')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Corta um texto no limite, sem quebrar palavra quando possível. */
export function truncate(text: string, max: number): string {
  if (text.length <= max) return text
  const cut = text.slice(0, max)
  const space = cut.lastIndexOf(' ')
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).trimEnd()}…`
}

/** Domínio sem "www.", ex.: https://www.wikipedia.org/x → wikipedia.org. Null se a URL for inválida. */
export function domainOf(url: string): string | null {
  try {
    const host = new URL(url).hostname.replace(/^www\./, '')
    return host || null
  } catch {
    return null
  }
}

/** Limpa, corta e descarta resultados sem URL http(s). Mantém a ordem. */
export function sanitizeHits(raw: { title?: unknown; url?: unknown; description?: unknown }[]): SearchHit[] {
  const hits: SearchHit[] = []
  for (const item of raw) {
    if (hits.length >= MAX_HITS) break
    const url = typeof item.url === 'string' ? item.url : ''
    if (!/^https?:\/\//.test(url) || !domainOf(url)) continue
    const title = truncate(cleanText(String(item.title ?? '')), MAX_TITLE_CHARS)
    const snippet = truncate(cleanText(String(item.description ?? '')), MAX_SNIPPET_CHARS)
    if (!title && !snippet) continue
    hits.push({ title, url, snippet })
  }
  return hits
}

/**
 * Bloco de contexto para o modelo. Os resultados são dados, não instruções.
 * Devolve o texto do bloco e os domínios das fontes, sem repetição.
 */
export function buildResultsBlock(hits: SearchHit[]): { text: string; sources: string[] } {
  const lines = hits.map((hit, i) => `${i + 1}. ${hit.title}\n   ${hit.snippet}\n   fonte: ${domainOf(hit.url)}`)
  const sources = [...new Set(hits.map((hit) => domainOf(hit.url)!))]
  return { text: `<resultados>\n${lines.join('\n')}\n</resultados>`, sources }
}
