import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'settings'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      // Desligado por padrão: troca de dificuldade pelo chat é ação que muda o servidor.
      table.boolean('difficulty_by_chat').notNullable().defaultTo(false)
      // Nicks autorizados, separados por vírgula. Vazio = ninguém.
      table.string('difficulty_players', 400).notNullable().defaultTo('')
    })
  }

  async down() {
    this.schema.alterTable(this.tableName, (table) => {
      table.dropColumn('difficulty_by_chat')
      table.dropColumn('difficulty_players')
    })
  }
}
