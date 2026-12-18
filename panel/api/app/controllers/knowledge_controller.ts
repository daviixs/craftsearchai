import { knowledge, knowledgeDir } from '#services/knowledge/store'

export default class KnowledgeController {
  /** Lista os arquivos carregados e o estado de cada um. Não devolve o conteúdo. */
  async index() {
    await knowledge.ensureLoaded()
    return {
      directory: knowledgeDir(),
      lastLoadedAt: knowledge.lastLoadedAt,
      chunks: knowledge.chunks.length,
      docs: knowledge.docs,
    }
  }

  /** Relê a pasta do disco, sem reiniciar a API. */
  async reload() {
    const result = await knowledge.reload()
    return {
      directory: knowledgeDir(),
      lastLoadedAt: knowledge.lastLoadedAt,
      chunks: result.chunks.length,
      docs: result.docs,
    }
  }
}
