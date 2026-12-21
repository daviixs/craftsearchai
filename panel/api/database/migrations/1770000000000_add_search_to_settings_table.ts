import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'settings'

  async up() {
    this.schema.alterTable(this.tableName, (table) => {
      // Desligado por padrão: pesquisa na internet usa a API de busca e o orçamento da IA.
      table.boolean('search_enabled').notNullable().defaultTo(false)
      // Pesquisas por dia, somando todos os jogadores. 0 = sem limite próprio.
      table.integer('search_daily_limit').notNullable().defaultTo(20)
    })
  }

  async down() {
    this.schema.alterTable(this.tableName, (table) => {
      table.dropColumn('search_enabled')
      table.dropColumn('search_daily_limit')
    })
  }
}
