import env from '#start/env'
import Setting from '#models/setting'
import Response from '#models/response'
import { runAsk } from '#services/ask_service'
import { rconConfigFromEnv, runCommand, sendChatLine, setDifficulty } from '#services/rcon/commands'
import { parsePlayerList } from '#services/chat/actions'
import { Cooldown } from '#services/chat/limits'
import { formatDifficulty, formatOnline, type ChatCommand } from '#services/chat/commands'
import {
  cacheKey,
  currentFingerprint,
  getCached,
  putCached,
  recordCacheHit,
} from '#services/cache/answer_cache'
import { activeTools } from '#services/tools/registry'
import { searchWeb, SearchError } from '#services/search/tavily'
import ChatEvent from '#models/chat_event'
import { createPipeline, type PipelineDeps } from '#services/chat/pipeline'
import { FileSource, SshSource, type LineSource } from '#services/chat/source'
import { recordEvent } from '#services/chat/events'
import { DateTime } from 'luxon'
import logger from '@adonisjs/core/services/logger'

/** Fonte conforme o ambiente. Sem CHAT_LOG_SOURCE, devolve null. */
export function createLineSource(): LineSource | null {
  const kind = env.get('CHAT_LOG_SOURCE')
  if (kind === 'file') {
    const path = env.get('CHAT_LOG_PATH')
    if (!path) throw new Error('CHAT_LOG_PATH não configurado.')
    return new FileSource(path)
  }
  if (kind === 'ssh') {
    const host = env.get('CHAT_LOG_SSH_HOST')
    const file = env.get('CHAT_LOG_SSH_FILE')
    if (!host || !file) throw new Error('CHAT_LOG_SSH_HOST ou CHAT_LOG_SSH_FILE não configurado.')
    return new SshSource(host, file)
  }
  return null
}

/** Segundos de cooldown lidos das configurações a cada linha. */
export const liveCooldown = { seconds: 30 }

/** Cooldown dos comandos fixos (ajuda, online, dificuldade). Fixo, não configurável. */
export const COMMAND_COOLDOWN_SECONDS = 5

/** Dependências reais do pipeline: banco, IA e RCON. */
export function defaultDeps(cooldown: Cooldown): PipelineDeps {
  return {
    cooldown,
    async settings() {
      const s = await Setting.current()
      liveCooldown.seconds = s.cooldownSeconds
      return {
        botEnabled: Boolean(s.botEnabled),
        botTrigger: s.botTrigger,
        cooldownSeconds: s.cooldownSeconds,
        dailyLimit: s.dailyLimit,
        difficultyByChat: Boolean(s.difficultyByChat),
        difficultyPlayers: parsePlayerList(s.difficultyPlayers),
        searchEnabled: Boolean(s.searchEnabled),
        searchDailyLimit: s.searchDailyLimit,
      }
    },
    async setDifficulty(value) {
      const rcon = rconConfigFromEnv()
      if (!rcon) throw new Error('RCON não configurado.')
      await setDifficulty(rcon, value)
    },
    async countChatToday() {
      const start = DateTime.now().startOf('day').toSQL()!
      const total = await Response.query()
        .where('source', 'chat')
        .where('created_at', '>=', start)
        .count('* as total')
      return Number(total[0].$extras.total)
    },
    async countSearchesToday() {
      const start = DateTime.now().startOf('day').toSQL()!
      const total = await ChatEvent.query()
        .where('type', 'search')
        .where('created_at', '>=', start)
        .count('* as total')
      return Number(total[0].$extras.total)
    },
    async search(query) {
      const apiKey = env.get('TAVILY_API_KEY')?.release()
      if (!apiKey) throw new SearchError('Chave da busca não configurada.')
      return searchWeb(query, { apiKey })
    },
    commandCooldown: new Cooldown(() => COMMAND_COOLDOWN_SECONDS),
    async command(name: Exclude<ChatCommand, 'ajuda'>) {
      const rcon = rconConfigFromEnv()
      if (!rcon) throw new Error('RCON não configurado.')
      if (name === 'online') return formatOnline(await runCommand(rcon, 'list'))
      return formatDifficulty(await runCommand(rcon, 'difficulty'))
    },
    cache: {
      async lookup(question, player) {
        const s = await Setting.current()
        const key = cacheKey({
          question,
          provider: s.provider,
          model: s.model,
          systemPrompt: s.systemPrompt,
          knowledgeFingerprint: await currentFingerprint(),
          toolsEnabled: activeTools(rconConfigFromEnv()).length > 0,
        })
        const answer = await getCached(key)
        if (answer) {
          await recordCacheHit({ question, player, answer, provider: s.provider, model: s.model })
        }
        return { key, answer }
      },
      async save(key, answer) {
        const s = await Setting.current()
        await putCached(key, answer, s.cacheTtlHours)
      },
    },
    ask: async (question, player, searchContext) =>
      runAsk({ question, source: 'chat', player, searchContext: searchContext ?? null }),
    async send(line) {
      const rcon = rconConfigFromEnv()
      if (!rcon) {
        await recordEvent('rcon_error', null, 'RCON não configurado')
        return
      }
      try {
        await sendChatLine(rcon, line)
      } catch (error) {
        // Sem nova tentativa: a mensagem pode já ter chegado. Só registra o motivo.
        await recordEvent('rcon_error', null, (error as Error).message)
      }
    },
    async event(type, player, reason) {
      await recordEvent(type, player, reason)
    },
  }
}

/** Liga a fonte de log ao pipeline. Reconecta com espera crescente, sem reenviar linhas antigas. */
export class ChatService {
  private controller: AbortController | null = null
  private cooldown = new Cooldown(() => liveCooldown.seconds)

  get running() {
    return this.controller !== null
  }

  start(): boolean {
    if (this.running) return true
    const source = createLineSource()
    if (!source) return false
    this.controller = new AbortController()
    this.cooldown = new Cooldown(() => liveCooldown.seconds)
    void this.loop(source, this.controller.signal)
    return true
  }

  stop(): void {
    this.controller?.abort()
    this.controller = null
  }

  private async loop(source: LineSource, signal: AbortSignal): Promise<void> {
    const handle = createPipeline(defaultDeps(this.cooldown))
    let delay = 2000
    while (!signal.aborted) {
      try {
        for await (const line of source.lines(signal)) {
          delay = 2000
          try {
            await handle(line)
          } catch (error) {
            logger.warn({ reason: (error as Error).name }, 'chat: linha ignorada por erro')
          }
        }
      } catch (error) {
        logger.warn({ reason: (error as Error).message }, 'chat: fonte de log interrompida')
      }
      await new Promise((resolve) => setTimeout(resolve, delay))
      delay = Math.min(delay * 2, 60_000)
    }
  }
}

export const chatService = new ChatService()
