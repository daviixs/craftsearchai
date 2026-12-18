import Setting from '#models/setting'
import Response from '#models/response'
import ChatEvent from '#models/chat_event'
import { DateTime } from 'luxon'
import { dailyCapUsd, pricesConfigured, spentTodayUsd } from '#services/budget'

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
      .whereNot('type', 'command')
      .groupBy('type')
      .select('type')
      .count('* as total')
    const blockedToday: Record<string, number> = {}
    for (const row of blocks) {
      blockedToday[row.type] = Number(row.$extras.total)
    }

    return {
      botEnabled: Boolean(setting.botEnabled),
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
