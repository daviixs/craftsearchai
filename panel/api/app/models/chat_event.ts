import { BaseModel, column } from '@adonisjs/lucid/orm'
import type { DateTime } from 'luxon'

/** Motivos de descarte ou bloqueio. Nenhum deles chama a IA. */
export type ChatEventType =
  | 'disabled'
  | 'too_long'
  | 'cooldown'
  | 'daily_limit'
  | 'budget'
  | 'filter'
  | 'rcon_error'
  /** Comando fixo respondido sem IA. Não é bloqueio. */
  | 'command'

export default class ChatEvent extends BaseModel {
  static table = 'chat_events'

  @column({ isPrimary: true })
  declare id: number

  @column()
  declare type: ChatEventType

  @column()
  declare player: string | null

  @column()
  declare reason: string | null

  @column.dateTime({ autoCreate: true })
  declare createdAt: DateTime
}
