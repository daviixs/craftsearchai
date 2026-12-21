import { BaseModel, column } from '@adonisjs/lucid/orm'
import type { DateTime } from 'luxon'

export default class Response extends BaseModel {
  static table = 'responses'

  @column({ isPrimary: true })
  declare id: number

  @column()
  declare source: 'sandbox' | 'chat' | 'cache'

  @column()
  declare player: string | null

  @column()
  declare question: string

  @column()
  declare answer: string | null

  @column()
  declare provider: string

  @column()
  declare model: string

  @column()
  declare status: 'ok' | 'error'

  @column()
  declare error: string | null

  /** Títulos dos trechos da base usados nesta resposta, separados por "; ". */
  @column()
  declare context: string | null

  @column({ columnName: 'input_tokens' })
  declare inputTokens: number | null

  @column({ columnName: 'output_tokens' })
  declare outputTokens: number | null

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime
}
