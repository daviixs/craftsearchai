import Setting, { DEFAULT_SYSTEM_PROMPT } from '#models/setting'
import { updateSettingValidator } from '#validators/setting'
import { createProvider } from '#services/ai/provider'
import { AiProviderError } from '#services/ai/types'
import type { HttpContext } from '@adonisjs/core/http'

function serialize(setting: Setting) {
  return {
    provider: setting.provider,
    baseUrl: setting.baseUrl,
    model: setting.model,
    apiKeyHint: setting.apiKeyHint,
    systemPrompt: setting.systemPrompt,
    defaultSystemPrompt: DEFAULT_SYSTEM_PROMPT,
    maxTokens: setting.maxTokens,
    cooldownSeconds: setting.cooldownSeconds,
    dailyLimit: setting.dailyLimit,
    botEnabled: Boolean(setting.botEnabled),
    botTrigger: setting.botTrigger,
    cacheTtlHours: setting.cacheTtlHours,
    difficultyByChat: Boolean(setting.difficultyByChat),
    difficultyPlayers: setting.difficultyPlayers,
    searchEnabled: Boolean(setting.searchEnabled),
    searchDailyLimit: setting.searchDailyLimit,
  }
}

export default class SettingsController {
  async show() {
    return serialize(await Setting.current())
  }

  async update({ request }: HttpContext) {
    const data = await request.validateUsing(updateSettingValidator)
    const setting = await Setting.current()

    setting.provider = data.provider
    setting.baseUrl = data.provider === 'custom' ? (data.baseUrl ?? null) : null
    setting.model = data.model
    setting.systemPrompt = data.systemPrompt
    setting.maxTokens = data.maxTokens
    setting.cooldownSeconds = data.cooldownSeconds
    setting.dailyLimit = data.dailyLimit
    if (data.botTrigger !== undefined) {
      setting.botTrigger = data.botTrigger
    }
    if (data.cacheTtlHours !== undefined) {
      setting.cacheTtlHours = data.cacheTtlHours
    }
    if (data.botEnabled !== undefined) {
      setting.botEnabled = data.botEnabled
    }
    if (data.difficultyByChat !== undefined) {
      setting.difficultyByChat = data.difficultyByChat
    }
    if (data.difficultyPlayers !== undefined) {
      // O bodyparser converte string vazia em null: null significa lista vazia.
      setting.difficultyPlayers = data.difficultyPlayers ?? ''
    }
    if (data.searchEnabled !== undefined) {
      setting.searchEnabled = data.searchEnabled
    }
    if (data.searchDailyLimit !== undefined) {
      setting.searchDailyLimit = data.searchDailyLimit
    }

    // A chave só é trocada se o campo vier preenchido.
    if (data.apiKey) {
      setting.apiKey = data.apiKey
    }

    await setting.save()
    return serialize(setting)
  }

  /** Faz uma chamada mínima ao provedor para confirmar a chave e o modelo. */
  async test() {
    const setting = await Setting.current()
    try {
      const provider = createProvider(setting)
      const result = await provider.complete({
        system: 'Responda apenas com a palavra: ok',
        user: 'teste',
        maxTokens: 100,
      })
      return { ok: true, model: provider.model, reply: result.text }
    } catch (error) {
      const message =
        error instanceof AiProviderError ? error.message : 'Erro inesperado ao testar o provedor.'
      return { ok: false, model: setting.model, reply: null, error: message }
    }
  }
}
