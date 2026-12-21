import vine from '@vinejs/vine'

export const updateSettingValidator = vine.create({
  provider: vine.enum(['openrouter', 'anthropic', 'deepseek', 'custom'] as const),
  baseUrl: vine.string().trim().url().maxLength(255).nullable().optional(),
  model: vine.string().trim().minLength(2).maxLength(128),
  /** Opcional: se vier vazio ou não vier, a chave atual é mantida. */
  apiKey: vine.string().trim().minLength(10).maxLength(300).nullable().optional(),
  systemPrompt: vine.string().trim().minLength(10).maxLength(2000),
  maxTokens: vine.number().min(50).max(1000),
  cooldownSeconds: vine.number().min(0).max(3600),
  dailyLimit: vine.number().min(0).max(10000),
  botEnabled: vine.boolean().optional(),
  /** Palavra após o @ (sem o @). Só letras, números e _, para nunca quebrar a regex do parser. */
  botTrigger: vine
    .string()
    .trim()
    .regex(/^[A-Za-z0-9_]{2,16}$/)
    .optional(),
  /** Validade do cache em horas. De 1 hora a 1 semana. */
  cacheTtlHours: vine.number().min(1).max(168).optional(),
  /** Troca de dificuldade pelo chat. Desligada por padrão. */
  difficultyByChat: vine.boolean().optional(),
  /** Nicks autorizados, separados por vírgula, sem espaço. Vazio (ou null, pelo bodyparser) = ninguém. Até 20 nomes de 3 a 16 caracteres. */
  difficultyPlayers: vine
    .string()
    .trim()
    .maxLength(400)
    .regex(/^(?:[A-Za-z0-9_]{3,16}(?:,[A-Za-z0-9_]{3,16}){0,19})?$/)
    .nullable()
    .optional(),
  /** Comando pesquisa (busca na internet). Desligado por padrão. */
  searchEnabled: vine.boolean().optional(),
  /** Pesquisas por dia, somando todos os jogadores. 0 = sem limite próprio. */
  searchDailyLimit: vine.number().min(0).max(1000).optional(),
})

export const sandboxValidator = vine.create({
  question: vine.string().trim().minLength(1).maxLength(300),
  /** Rascunho de prompt para prévia. Não é salvo; se vier vazio, usa o prompt salvo. */
  systemPrompt: vine.string().trim().minLength(10).maxLength(2000).nullable().optional(),
})
