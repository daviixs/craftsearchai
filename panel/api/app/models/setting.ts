import { BaseModel, column } from '@adonisjs/lucid/orm'
import encryption from '@adonisjs/core/services/encryption'
import type { DateTime } from 'luxon'

export const DEFAULT_SYSTEM_PROMPT =
  'Você é o assistente do servidor de Minecraft. Responda em português, em no máximo 2 frases curtas, sem markdown.'

export const DEFAULT_BOT_TRIGGER = 'claude'
export const DEFAULT_CACHE_TTL_HOURS = 24

export default class Setting extends BaseModel {
  static table = 'settings'

  @column({ isPrimary: true })
  declare id: number

  @column()
  declare provider: 'openrouter' | 'anthropic' | 'deepseek' | 'custom'

  @column({ columnName: 'base_url' })
  declare baseUrl: string | null

  @column()
  declare model: string

  @column({ columnName: 'api_key_encrypted' })
  declare apiKeyEncrypted: string | null

  @column({ columnName: 'system_prompt' })
  declare systemPrompt: string

  @column({ columnName: 'max_tokens' })
  declare maxTokens: number

  @column({ columnName: 'cooldown_seconds' })
  declare cooldownSeconds: number

  @column({ columnName: 'daily_limit' })
  declare dailyLimit: number

  @column({ columnName: 'bot_enabled' })
  declare botEnabled: boolean

  /** Palavra após o @ que dispara o bot no chat. Sem o @. */
  @column({ columnName: 'bot_trigger' })
  declare botTrigger: string

  /** Validade das respostas guardadas no cache, em horas. */
  @column({ columnName: 'cache_ttl_hours' })
  declare cacheTtlHours: number

  /** Liga a troca de dificuldade pelo chat. Desligado por padrão. */
  @column({ columnName: 'difficulty_by_chat' })
  declare difficultyByChat: boolean

  /** Nicks autorizados a trocar a dificuldade, separados por vírgula. */
  @column({ columnName: 'difficulty_players' })
  declare difficultyPlayers: string

  /** Liga o comando pesquisa (busca na internet). Desligado por padrão. */
  @column({ columnName: 'search_enabled' })
  declare searchEnabled: boolean

  /** Pesquisas por dia, somando todos os jogadores. 0 = sem limite próprio. */
  @column({ columnName: 'search_daily_limit' })
  declare searchDailyLimit: number

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @column.dateTime({ autoCreate: true, autoUpdate: true })
  declare updatedAt: DateTime | null

  /** Retorna a única linha de configuração, criando-a com padrões se não existir. */
  static async current(): Promise<Setting> {
    const existing = await Setting.query().orderBy('id', 'asc').first()
    if (existing) return existing
    return Setting.create({
      provider: 'openrouter',
      baseUrl: 'https://openrouter.ai/api/v1',
      model: 'openrouter/free',
      systemPrompt: DEFAULT_SYSTEM_PROMPT,
      maxTokens: 300,
      cooldownSeconds: 30,
      dailyLimit: 200,
      botEnabled: true,
      botTrigger: DEFAULT_BOT_TRIGGER,
      cacheTtlHours: DEFAULT_CACHE_TTL_HOURS,
      difficultyByChat: false,
      difficultyPlayers: '',
      searchEnabled: false,
      searchDailyLimit: 20,
    })
  }

  /** Chave em texto puro, só para uso interno do servidor. Nunca devolver ao cliente. */
  get apiKey(): string | null {
    if (!this.apiKeyEncrypted) return null
    return encryption.decrypt<string>(this.apiKeyEncrypted) ?? null
  }

  set apiKey(value: string | null) {
    this.apiKeyEncrypted = value ? encryption.encrypt(value) : null
  }

  /** Versão mascarada da chave, por exemplo "••••ab12". */
  get apiKeyHint(): string | null {
    const key = this.apiKey
    if (!key) return null
    return `••••${key.slice(-4)}`
  }
}
