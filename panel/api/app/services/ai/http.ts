import { AiProviderError } from '#services/ai/types'

/** Tempo máximo de uma chamada ao provedor. */
export const PROVIDER_TIMEOUT_MS = 20_000

/**
 * fetch com timeout de 20 s. Tenta de novo uma vez só para erro de rede
 * (falha de conexão). Timeout e respostas HTTP não são repetidos.
 */
export async function providerFetch(url: string, init: RequestInit): Promise<Response> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await fetch(url, { ...init, signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS) })
    } catch (error) {
      const name = (error as Error).name
      if (name === 'TimeoutError' || name === 'AbortError') {
        throw new AiProviderError('O provedor demorou demais para responder.')
      }
      if (attempt >= 2) {
        throw new AiProviderError('Falha de rede ao falar com o provedor.')
      }
    }
  }
}
