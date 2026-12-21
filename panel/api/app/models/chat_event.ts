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
  /** Ação aplicada no servidor (troca de dificuldade confirmada). Não é bloqueio. */
  | 'action'
  /** Pedido de ação recusado: desativado no painel ou jogador fora da lista. */
  | 'action_denied'
  /** Pedido de ação que passou do prazo de confirmação. */
  | 'action_expired'
  /** Pesquisa na internet feita (conta no limite diário de pesquisas). */
  | 'search'
  /** Pesquisa que falhou (chave ausente, rede, resposta inválida). */
  | 'search_error'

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
