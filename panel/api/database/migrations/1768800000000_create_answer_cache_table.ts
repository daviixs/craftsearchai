import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'answer_cache'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.increments('id').notNullable()
      /** Hash SHA-256 de pergunta normalizada + provedor + modelo + prompt + base. */
      table.string('key', 64).notNullable().unique()
      table.text('answer').notNullable()
      table.integer('hits').notNullable().defaultTo(0)
      table.timestamp('created_at').notNullable()
      table.timestamp('expires_at').notNullable()
      table.index(['expires_at'])
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
