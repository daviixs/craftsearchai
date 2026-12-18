import Response from '#models/response'
import { sandboxValidator } from '#validators/setting'
import { ask } from '#services/ask_service'
import type { HttpContext } from '@adonisjs/core/http'

function serialize(row: Response) {
  return {
    id: row.id,
    source: row.source,
    player: row.player,
    question: row.question,
    answer: row.answer,
    provider: row.provider,
    model: row.model,
    status: row.status,
    error: row.error,
    context: row.context,
    inputTokens: row.inputTokens,
    outputTokens: row.outputTokens,
    createdAt: row.createdAt.toISO(),
  }
}

export default class ResponsesController {
  async index({ request }: HttpContext) {
    const page = Math.max(1, Number(request.input('page', 1)))
    const limit = Math.min(100, Math.max(1, Number(request.input('limit', 20))))

    const paginated = await Response.query().orderBy('id', 'desc').paginate(page, limit)
    const json = paginated.toJSON()

    return {
      meta: json.meta,
      data: json.data.map((row) => serialize(row as Response)),
    }
  }

  /** Testa uma pergunta pelo painel. Não envia nada ao chat do servidor. */
  async sandbox({ request }: HttpContext) {
    const { question, systemPrompt } = await request.validateUsing(sandboxValidator)
    const row = await ask({ question, systemPrompt, source: 'sandbox' })
    return serialize(row)
  }
}
