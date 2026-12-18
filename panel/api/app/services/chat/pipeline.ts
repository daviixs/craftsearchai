import { BOT_PREFIX, findRequest, parseChat } from '#services/chat/parser'
import { splitText } from '#services/chat/splitter'
import type { Cooldown } from '#services/chat/limits'
import type { ChatEventType } from '#models/chat_event'
import type { AskOutcome } from '#services/ask_service'

export const MAX_QUESTION_CHARS = 300

export interface PipelineDeps {
  settings(): Promise<{ botEnabled: boolean; botTrigger: string; cooldownSeconds: number; dailyLimit: number }>
  countChatToday(): Promise<number>
  ask(question: string, player: string): Promise<AskOutcome>
  /** Envia uma linha ao chat de todos. */
  send(line: string): Promise<void>
  event(type: ChatEventType, player: string | null, reason: string | null): Promise<void>
  cooldown: Cooldown
}

/**
 * Pipeline de cada linha do log, na ordem da fase 3.
 * Descartes e bloqueios gravam evento; nenhum deles chama a IA.
 */
export function createPipeline(deps: PipelineDeps) {
  return async function handle(line: string): Promise<void> {
    // 1. Linha é chat?
    const message = parseChat(line)
    if (!message) return

    // 2. Bot prefixado ou pedido ao gatilho configurado?
    const settings = await deps.settings()
    const request = findRequest(message, settings.botTrigger)
    if (!request) return

    const { player, question } = request

    // 4. Bot desligado?
    if (!settings.botEnabled) {
      await deps.event('disabled', player, null)
      return
    }

    // 5. Pergunta longa demais?
    if (question.length > MAX_QUESTION_CHARS) {
      await deps.event('too_long', player, `${question.length} caracteres`)
      await deps.send(`${BOT_PREFIX} Pergunta longa demais (máximo ${MAX_QUESTION_CHARS} caracteres).`)
      return
    }

    // 6. Cooldown do jogador?
    const wait = deps.cooldown.remainingMs(player)
    if (wait > 0) {
      await deps.event('cooldown', player, `faltam ${Math.ceil(wait / 1000)} s`)
      if (deps.cooldown.shouldWarn(player)) {
        await deps.send(`${BOT_PREFIX} ${player}, aguarde ${Math.ceil(wait / 1000)}s para perguntar de novo.`)
      }
      return
    }

    // 7. Limite diário?
    if (settings.dailyLimit > 0 && (await deps.countChatToday()) >= settings.dailyLimit) {
      await deps.event('daily_limit', player, `limite ${settings.dailyLimit}`)
      await deps.send(`${BOT_PREFIX} Limite diário de perguntas atingido. Tente amanhã.`)
      return
    }

    // 9. Chama a IA (ask já aplica orçamento e filtro de saída).
    deps.cooldown.start(player)
    const outcome = await deps.ask(question, player)

    if (outcome.blockedBy === 'budget') {
      await deps.send(`${BOT_PREFIX} Não consigo responder agora (orçamento do dia).`)
      return
    }

    const { response } = outcome
    if (response.status !== 'ok' || !response.answer) {
      await deps.send(`${BOT_PREFIX} Não consegui responder agora.`)
      return
    }

    // 10. Divide e envia, uma linha por pedaço.
    for (const piece of splitText(response.answer)) {
      await deps.send(`${BOT_PREFIX} ${piece}`)
    }
  }
}
