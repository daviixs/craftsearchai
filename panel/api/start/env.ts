/*
|--------------------------------------------------------------------------
| Environment variables service
|--------------------------------------------------------------------------
|
| The `Env.create` method creates an instance of the Env service. The
| service validates the environment variables and also cast values
| to JavaScript data types.
|
*/

import { Env } from '@adonisjs/core/env'

export default await Env.create(new URL('../', import.meta.url), {
  // Node
  NODE_ENV: Env.schema.enum(['development', 'production', 'test'] as const),
  PORT: Env.schema.number(),
  HOST: Env.schema.string({ format: 'host' }),
  LOG_LEVEL: Env.schema.string(),

  // App
  APP_KEY: Env.schema.secret(),
  APP_URL: Env.schema.string({ format: 'url', tld: false }),

  // Session
  SESSION_DRIVER: Env.schema.enum(['cookie', 'memory', 'database'] as const),

  // Database
  DB_DATABASE: Env.schema.string(),

  // Base de conhecimento (pasta fora do git)
  KNOWLEDGE_DIR: Env.schema.string.optional(),

  // RCON (fase 2). Sem RCON_HOST e RCON_PASSWORD, as ferramentas ficam desligadas.
  RCON_HOST: Env.schema.string.optional(),
  RCON_PORT: Env.schema.number.optional(),
  RCON_PASSWORD: Env.schema.secret.optional(),

  // Chat (fase 3). Sem CHAT_LOG_SOURCE, o serviço de chat não sobe.
  CHAT_LOG_SOURCE: Env.schema.enum.optional(['file', 'ssh'] as const),
  CHAT_LOG_PATH: Env.schema.string.optional(),
  CHAT_LOG_SSH_HOST: Env.schema.string.optional(),
  CHAT_LOG_SSH_FILE: Env.schema.string.optional(),

  // Pesquisa na internet (comando pesquisa, API Tavily). Sem a chave, o comando responde que está indisponível.
  TAVILY_API_KEY: Env.schema.secret.optional(),

  // Orçamento (fase 4). Preços em US$ por milhão de tokens.
  PRICE_INPUT_PER_MTOK: Env.schema.number.optional(),
  PRICE_OUTPUT_PER_MTOK: Env.schema.number.optional(),
  BUDGET_MONTHLY_USD: Env.schema.number.optional(),
})
