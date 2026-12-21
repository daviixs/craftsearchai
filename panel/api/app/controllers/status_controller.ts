import Setting from '#models/setting'
import Response from '#models/response'
import ChatEvent from '#models/chat_event'
import { DateTime } from 'luxon'
import { dailyCapUsd, pricesConfigured, spentTodayUsd } from '#services/budget'
import { COMMAND_NAMES } from '#services/chat/commands'
import { cacheStats } from '#services/cache/answer_cache'
import { costUsd } from '#services/budget'

export default class StatusController {
  async show() {
    const setting = await Setting.current()
    const startOfDay = DateTime.now().startOf('day')

    const todayTotal = await Response.query().where('created_at', '>=', startOfDay.toSQL()!).count('* as total')
    const todayErrors = await Response.query()
      .where('created_at', '>=', startOfDay.toSQL()!)
      .where('status', 'error')
      .count('* as total')

    const blocks = await ChatEvent.query()
      .where('created_at', '>=', startOfDay.toSQL()!)
      .whereNotIn('type', ['command', 'action', 'search'])
      .groupBy('type')
      .select('type')
      .count('* as total')
    const blockedToday: Record<string, number> = {}
    for (const row of blocks) {
      blockedToday[row.type] = Number(row.$extras.total)
    }

    // Ações de dificuldade: aplicadas, recusadas e expiradas (não são bloqueios de IA).
    const actionRows = await ChatEvent.query()
      .where('created_at', '>=', startOfDay.toSQL()!)
      .whereIn('type', ['action', 'action_denied', 'action_expired'])
      .groupBy('type')
      .select('type')
      .count('* as total')
    const actionCount = (type: string) => Number(actionRows.find((r) => r.type === type)?.$extras.total ?? 0)
    const actionsToday = {
      applied: actionCount('action'),
      denied: actionCount('action_denied'),
      expired: actionCount('action_expired'),
    }

    // Pesquisas na internet feitas hoje, e quantas falharam.
    const searchRows = await ChatEvent.query()
      .where('created_at', '>=', startOfDay.toSQL()!)
      .whereIn('type', ['search', 'search_error'])
      .groupBy('type')
      .select('type')
      .count('* as total')
    const searchCount = (type: string) => Number(searchRows.find((r) => r.type === type)?.$extras.total ?? 0)
    const searchToday = {
      total: searchCount('search'),
      errors: searchCount('search_error'),
      dailyLimit: setting.searchDailyLimit,
    }

    // Uso dos comandos fixos: o motivo do evento guarda o nome do comando.
    const usage = await ChatEvent.query()
      .where('created_at', '>=', startOfDay.toSQL()!)
      .where('type', 'command')
      .groupBy('reason')
      .select('reason')
      .count('* as total')
    const commandsToday = COMMAND_NAMES.map((name) => ({
      name,
      total: Number(usage.find((row) => row.reason === name)?.$extras.total ?? 0),
    }))

    // Economia estimada: cada acerto evita uma chamada, avaliada pelo custo médio das chamadas de hoje.
    const stats = await cacheStats(startOfDay)
    const chatCalls = await Response.query()
      .where('source', 'chat')
      .where('status', 'ok')
      .where('created_at', '>=', startOfDay.toSQL()!)
    const avgCallUsd = chatCalls.length
      ? chatCalls.reduce((sum, r) => sum + costUsd(r.inputTokens ?? 0, r.outputTokens ?? setting.maxTokens), 0) /
        chatCalls.length
      : 0

    return {
      botEnabled: Boolean(setting.botEnabled),
      commandsToday,
      actionsToday,
      difficultyByChat: Boolean(setting.difficultyByChat),
      searchEnabled: Boolean(setting.searchEnabled),
      searchToday,
      cache: {
        entries: stats.entries,
        hitsToday: stats.hitsToday,
        ttlHours: setting.cacheTtlHours,
        savedTodayUsd: stats.hitsToday * avgCallUsd,
      },
      botTrigger: setting.botTrigger,
      blockedToday,
      budget: {
        spentTodayUsd: await spentTodayUsd(setting.maxTokens),
        dailyCapUsd: dailyCapUsd(),
        pricesConfigured: pricesConfigured(),
      },
      provider: setting.provider,
      model: setting.model,
      keyConfigured: Boolean(setting.apiKeyEncrypted),
      dailyLimit: setting.dailyLimit,
      today: {
        total: Number(todayTotal[0].$extras.total),
        errors: Number(todayErrors[0].$extras.total),
      },
      serverTime: DateTime.now().toISO(),
    }
  }
}
