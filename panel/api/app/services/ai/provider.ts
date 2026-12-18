import type Setting from '#models/setting'
import { OpenAICompatibleProvider } from '#services/ai/openai_compatible'
import { AnthropicProvider } from '#services/ai/anthropic'
import { AiProviderError, type AiProvider } from '#services/ai/types'

export function createProvider(setting: Setting): AiProvider {
  const apiKey = setting.apiKey
  if (!apiKey) {
    throw new AiProviderError('Nenhuma chave configurada.')
  }

  if (setting.provider === 'anthropic') {
    return new AnthropicProvider({ apiKey, model: setting.model })
  }

  const baseUrl =
    setting.provider === 'openrouter' ? 'https://openrouter.ai/api/v1' : (setting.baseUrl ?? '')

  if (!baseUrl) {
    throw new AiProviderError('Endpoint personalizado não informado.')
  }

  return new OpenAICompatibleProvider({ apiKey, model: setting.model, baseUrl })
}
