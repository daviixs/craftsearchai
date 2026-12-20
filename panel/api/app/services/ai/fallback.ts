import { AiProviderError } from '#services/ai/types'

/**
 * Modelos gratuitos de reserva da OpenRouter, em ordem. Entram depois do modelo escolhido no painel.
 * Só valem para o provedor openrouter: outros provedores usam só o modelo configurado.
 */
export const OPENROUTER_FALLBACK_MODELS = [
  'google/gemma-4-31b-it:free',
  'z-ai/glm-5.3:free',
  'openrouter/free',
] as const

/** Ordem de tentativas: o modelo escolhido primeiro, sem repetição. */
export function modelChain(provider: string, model: string): string[] {
  if (provider !== 'openrouter') return [model]
  const fallbacks = OPENROUTER_FALLBACK_MODELS.filter((m) => m !== model)
  return [model, ...fallbacks]
}

/**
 * Tenta cada modelo até um dar certo. Só passa adiante em erro do provedor (AiProviderError):
 * limite de uso, modelo indisponível, resposta vazia. Outros erros param na hora.
 */
export async function tryModels<T>(models: string[], attempt: (model: string) => Promise<T>): Promise<T> {
  let lastError: unknown = new AiProviderError('Nenhum modelo configurado.')
  for (const model of models) {
    try {
      return await attempt(model)
    } catch (error) {
      if (!(error instanceof AiProviderError)) throw error
      lastError = error
    }
  }
  throw lastError
}
