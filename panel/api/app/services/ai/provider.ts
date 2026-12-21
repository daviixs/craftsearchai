import type Setting from '#models/setting'
import { OpenAICompatibleProvider } from '#services/ai/openai_compatible'
import { AnthropicProvider } from '#services/ai/anthropic'
import { AiProviderError, type AiProvider } from '#services/ai/types'

/** Endereço fixo de cada provedor direto. O DeepSeek usa o formato /chat/completions da OpenAI. */
export const DEEPSEEK_BASE_URL = 'https://api.deepseek.com'

export function createProvider(setting: Setting, model: string = setting.model): AiProvider {
  const apiKey = setting.apiKey
  if (!apiKey) {
    throw new AiProviderError('Nenhuma chave configurada.')
  }

  if (setting.provider === 'anthropic') {
    return new AnthropicProvider({ apiKey, model })
  }

  if (setting.provider === 'deepseek') {
    return new OpenAICompatibleProvider({ apiKey, model, baseUrl: DEEPSEEK_BASE_URL })
  }

  const baseUrl =
    setting.provider === 'openrouter' ? 'https://openrouter.ai/api/v1' : (setting.baseUrl ?? '')

  if (!baseUrl) {
    throw new AiProviderError('Endpoint personalizado não informado.')
  }

  return new OpenAICompatibleProvider({ apiKey, model, baseUrl })
}
