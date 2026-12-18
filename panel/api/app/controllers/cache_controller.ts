import { clearCache } from '#services/cache/answer_cache'

export default class CacheController {
  /** Apaga todas as respostas guardadas. A próxima pergunta igual volta a chamar a IA. */
  async clear() {
    return { removed: await clearCache() }
  }
}
