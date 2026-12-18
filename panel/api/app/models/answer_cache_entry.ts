import { BaseModel, column } from '@adonisjs/lucid/orm'
import type { DateTime } from 'luxon'

export default class AnswerCacheEntry extends BaseModel {
  static table = 'answer_cache'

  @column({ isPrimary: true })
  declare id: number

  @column()
  declare key: string

  @column()
  declare answer: string

  @column()
  declare hits: number

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime

  @column.dateTime()
  declare expiresAt: DateTime
}
