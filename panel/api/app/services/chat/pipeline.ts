import { BOT_PREFIX, findRequest, parseChat } from '#services/chat/parser'
import { splitText } from '#services/chat/splitter'
import type { Cooldown } from '#services/chat/limits'
import { helpLines, matchCommand, parseAction, type ChatCommand } from '#services/chat/commands'
import { DifficultyActions, isAllowed, type ActionOutcome } from '#services/chat/actions'
import type { ChatEventType } from '#models/chat_event'
import type { AskOutcome } from '#services/ask_service'
import type { Difficulty } from '#services/rcon/commands'

export const MAX_QUESTION_CHARS = 300

export interface PipelineDeps {
  settings(): Promise<{
    botEnabled: boolean
    botTrigger: string
    cooldownSeconds: number
    dailyLimit: number
    difficultyByChat: boolean
    /** Nicks em minúsculas. */
    difficultyPlayers: string[]
  }>
  /** Altera a dificuldade no servidor. Só é chamada depois de pedido e confirmação. */
  setDifficulty(value: Difficulty): Promise<void>
  /** Relógio em milissegundos. Injetável para testar a expiração. */
  now?: () => number
  countChatToday(): Promise<number>
  ask(question: string, player: string): Promise<AskOutcome>
  /** Envia uma linha ao chat de todos. */
  send(line: string): Promise<void>
  event(type: ChatEventType, player: string | null, reason: string | null): Promise<void>
  cooldown: Cooldown
  /** Cooldown separado para comandos fixos, mais curto que o da IA. */
  commandCooldown: Cooldown
  /** Executa um comando fixo no servidor e devolve o texto pronto para o chat. Lança erro se falhar. */
  command(name: Exclude<ChatCommand, 'ajuda'>): Promise<string>
  /** Cache de respostas. lookup devolve a chave e, se houver, a resposta salva (e registra o acerto). */
  cache: {
    lookup(question: string, player: string): Promise<{ key: string; answer: string | null }>
    save(key: string, answer: string): Promise<void>
  }
}

/**
 * Pipeline de cada linha do log, na ordem da fase 3.
 * Descartes e bloqueios gravam evento; nenhum deles chama a IA.
 */
export function createPipeline(deps: PipelineDeps) {
  // Estado da troca pendente vive aqui: um pipeline por loop de leitura do log.
  const difficulty = new DifficultyActions((value) => deps.setDifficulty(value), deps.now)

  async function runAction(
    action: NonNullable<ReturnType<typeof parseAction>>,
    player: string,
    settings: { botTrigger: string; difficultyByChat: boolean; difficultyPlayers: string[] },
  ): Promise<void> {
    const access = {
      enabled: settings.difficultyByChat,
      allowed: isAllowed(settings.difficultyPlayers, player),
    }
    let outcome: ActionOutcome
    if (action.kind === 'confirm') {
      outcome = await difficulty.confirm(player, access)
    } else if (action.kind === 'set') {
      outcome = difficulty.request(player, action.label, access, settings.botTrigger)
    } else {
      outcome = {
        reply: `${player}, use @${settings.botTrigger} dificuldade facil, normal, dificil ou pacifico.`,
        event: null,
        reason: null,
      }
    }
    if (outcome.reply) await deps.send(`${BOT_PREFIX} ${outcome.reply}`)
    if (outcome.event) await deps.event(outcome.event, player, outcome.reason)
  }

  async function runFixedCommand(command: ChatCommand, player: string, trigger: string): Promise<void> {
    const wait = deps.commandCooldown.remainingMs(player)
    if (wait > 0) {
      await deps.event('cooldown', player, `comando, faltam ${Math.ceil(wait / 1000)} s`)
      if (deps.commandCooldown.shouldWarn(player)) {
        await deps.send(`${BOT_PREFIX} ${player}, aguarde ${Math.ceil(wait / 1000)}s para usar outro comando.`)
      }
      return
    }
    deps.commandCooldown.start(player)

    // Ajuda não usa RCON: são linhas fixas que descrevem o bot.
    if (command === 'ajuda') {
      await deps.event('command', player, command)
      for (const line of helpLines(trigger)) {
        await deps.send(`${BOT_PREFIX} ${line}`)
      }
      return
    }

    let text: string
    try {
      text = await deps.command(command)
    } catch {
      // Sem fallback para a IA: comando conhecido não pode gastar orçamento.
      await deps.event('rcon_error', player, `comando ${command}`)
      await deps.send(`${BOT_PREFIX} Servidor não respondeu agora.`)
      return
    }

    await deps.event('command', player, command)
    for (const piece of splitText(text)) {
      await deps.send(`${BOT_PREFIX} ${piece}`)
    }
  }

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

    // 4a. Ação fixa (dificuldade, confirmar)? Responde sem IA e sem orçamento.
    const action = parseAction(question)
    if (action) {
      await runAction(action, player, settings)
      return
    }

    // 4b. Comando fixo? Responde sem IA, sem orçamento e sem linha em responses.
    const command = matchCommand(question)
    if (command) {
      await runFixedCommand(command, player, settings.botTrigger)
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

    // 8. Pergunta já respondida com o mesmo contexto? Acerto não chama a IA nem gasta orçamento.
    deps.cooldown.start(player)
    const cached = await deps.cache.lookup(question, player)
    if (cached.answer) {
      for (const piece of splitText(cached.answer)) {
        await deps.send(`${BOT_PREFIX} ${piece}`)
      }
      return
    }

    // 9. Chama a IA (ask já aplica orçamento e filtro de saída).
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

    // Só guarda resposta que não depende de dados ao vivo e não foi censurada pelo filtro.
    if (!outcome.usedTools && !outcome.filtered) {
      await deps.cache.save(cached.key, response.answer)
    }
  }
}
