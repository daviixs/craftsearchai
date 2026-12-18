import { freeChatModels } from '#services/models/openrouter_models'

export default class ModelsController {
  /** Modelos gratuitos do OpenRouter para o seletor do painel. */
  async index() {
    return { models: await freeChatModels() }
  }
}
