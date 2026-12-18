import { BaseSchema } from '@adonisjs/lucid/schema'

export default class extends BaseSchema {
  protected tableName = 'settings'

  async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.increments('id').notNullable()
      table.string('provider', 32).notNullable().defaultTo('openrouter')
      table.string('base_url', 255).nullable()
      table.string('model', 128).notNullable()
      table.text('api_key_encrypted').nullable()
      table.text('system_prompt').notNullable()
      table.integer('max_tokens').notNullable().defaultTo(300)
      table.integer('cooldown_seconds').notNullable().defaultTo(30)
      table.integer('daily_limit').notNullable().defaultTo(200)

      table.timestamp('created_at').notNullable()
      table.timestamp('updated_at').nullable()
    })
  }

  async down() {
    this.schema.dropTable(this.tableName)
  }
}
