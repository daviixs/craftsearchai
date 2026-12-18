import env from '#start/env'
import path from 'node:path'
import { loadKnowledge, type LoadResult, type Chunk } from '#services/knowledge/loader'
import { search, type SearchResult } from '#services/knowledge/search'

/** Pasta padrão, fora do git, dentro da API. */
export function knowledgeDir(): string {
  return env.get('KNOWLEDGE_DIR') ?? path.join(process.cwd(), 'knowledge-local')
}

/** Estado em memória da base. Recarregada pelo painel ou no startup. */
class KnowledgeStore {
  private loaded: LoadResult = { chunks: [], docs: [] }
  private loadedAt: string | null = null

  async reload(): Promise<LoadResult> {
    this.loaded = await loadKnowledge(knowledgeDir())
    this.loadedAt = new Date().toISOString()
    return this.loaded
  }

  /** Carrega a base na primeira vez que for usada. */
  async ensureLoaded(): Promise<void> {
    if (!this.loadedAt) await this.reload()
  }

  get docs() {
    return this.loaded.docs
  }

  get chunks(): Chunk[] {
    return this.loaded.chunks
  }

  get lastLoadedAt() {
    return this.loadedAt
  }

  retrieve(question: string): SearchResult {
    return search(this.loaded.chunks, question)
  }
}

export const knowledge = new KnowledgeStore()
