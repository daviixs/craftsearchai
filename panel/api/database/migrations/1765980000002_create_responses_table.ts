import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'responses'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.increments('id').notNullable()
      table.string('source', 16).notNullable().defaultTo('sandbox')
      table.string('player', 64).nullable()
      table.text('question').notNullable()
      table.text('answer').nullable()
      table.string('provider', 32).notNullable()
      table.string('model', 128).notNullable()
      table.string('status', 16).notNullable()
      table.text('error').nullable()
      table.integer('input_tokens').nullable()
      table.integer('output_tokens').nullable()

      table.timestamp('created_at').notNullable()
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
