import Setting from '#models/setting'
import Response from '#models/response'
import { createProvider } from '#services/ai/provider'
import { AiProviderError } from '#services/ai/types'
import { modelChain, tryModels } from '#services/ai/fallback'
import { knowledge } from '#services/knowledge/store'
import { buildSearchMessage, buildSystemPrompt, buildUserMessage } from '#services/knowledge/prompt'
import env from '#start/env'
import { rconConfigFromEnv } from '#services/rcon/commands'
import { activeTools } from '#services/tools/registry'
import { answerWithTools } from '#services/tools/loop'
import { dailyCapUsd, estimateNextUsd, spentTodayUsd } from '#services/budget'
import { filterOutput, redact } from '#services/output_filter'
import { recordEvent } from '#services/chat/events'
import logger from '@adonisjs/core/services/logger'

export const BUDGET_MESSAGE = 'Orçamento diário atingido; chamada não feita.'

interface AskInput {
  question: string
  source: 'sandbox' | 'chat'
  player?: string | null
  /** Se informado, substitui o prompt salvo só nesta chamada. */
  systemPrompt?: string | null
  /**
   * Comando pesquisa: resultados já buscados na internet. Com isto, a chamada não usa
   * a base de conhecimento nem as ferramentas do RCON.
   */
  searchContext?: { block: string; sources: string[] } | null
}

export interface AskOutcome {
  response: Response
  /** 'budget' quando o teto impediu a chamada; null caso contrário. */
  blockedBy: 'budget' | null
  /** Resposta dependeu de ferramenta (dados ao vivo). Não deve ir para o cache. */
  usedTools: boolean
  /** O filtro de saída trocou o texto. Não deve ir para o cache. */
  filtered: boolean
}

/** Faz a pergunta e devolve a linha do histórico. */
export async function ask(input: AskInput): Promise<Response> {
  return (await runAsk(input)).response
}

/**
 * Pipeline da resposta: orçamento → chamada → filtro de saída → histórico.
 * Bloqueios (orçamento, filtro) viram evento em chat_events.
 */
export async function runAsk(input: AskInput): Promise<AskOutcome> {
  const setting = await Setting.current()

  const searching = Boolean(input.searchContext)
  if (!searching) await knowledge.ensureLoaded()
  const retrieved = searching ? { chunks: [], text: '' } : knowledge.retrieve(input.question)
  const tools = searching ? [] : activeTools(rconConfigFromEnv())
  const rcon = rconConfigFromEnv()

  const row = new Response()
  row.source = input.source
  row.player = input.player ?? null
  row.question = input.question
  row.provider = setting.provider
  row.model = setting.model
  row.context = searching
    ? `internet: ${input.searchContext!.sources.join(', ')}`
    : retrieved.chunks.length
      ? retrieved.chunks.map((c) => (c.heading ? `${c.title} · ${c.heading}` : c.title)).join('; ')
      : null

  const system = buildSystemPrompt(input.systemPrompt || setting.systemPrompt, {
    toolsEnabled: tools.length > 0,
    search: searching,
  })
  const user = searching
    ? buildSearchMessage(input.question, input.searchContext!.block)
    : buildUserMessage(input.question, retrieved.text)
  const request = { system, user, maxTokens: setting.maxTokens }

  // Orçamento: antes de qualquer chamada ao provedor.
  const spent = await spentTodayUsd(setting.maxTokens)
  const next = estimateNextUsd(system.length + user.length, setting.maxTokens)
  if (spent + next > dailyCapUsd()) {
    // Bloqueio não é pergunta: a linha fica sem gravar, para não contar no limite diário.
    row.status = 'error'
    row.error = BUDGET_MESSAGE
    await recordEvent('budget', row.player, `gasto ${spent.toFixed(4)} de ${dailyCapUsd().toFixed(4)}`)
    return { response: row, blockedBy: 'budget', usedTools: false, filtered: false }
  }

  const searchKey = env.get('TAVILY_API_KEY')?.release()
  const secrets = [setting.apiKey, rcon?.password, searchKey].filter((s): s is string => Boolean(s))

  let usedTools = false
  let wasFiltered = false
  try {
    // Tenta o modelo escolhido e, no openrouter, os modelos de reserva em erro do provedor.
    const used = await tryModels(modelChain(setting.provider, setting.model), async (model) => {
      const provider = createProvider(setting, model)
      if (tools.length > 0) {
        const looped = await answerWithTools(provider, request, tools)
        return { model, ...looped }
      }
      const out = await provider.complete(request)
      if (!out.text) throw new AiProviderError('Resposta vazia do provedor.')
      return { model, text: out.text, inputTokens: out.inputTokens, outputTokens: out.outputTokens, usedTools: false }
    })
    usedTools = used.usedTools
    const result = used
    row.model = used.model

    const filtered = filterOutput(result.text, secrets)
    if (filtered.blockedBy) {
      wasFiltered = true
      await recordEvent('filter', row.player, filtered.blockedBy)
    }
    if (!filtered.text) throw new AiProviderError('Resposta vazia do provedor.')
    row.status = 'ok'
    row.answer = filtered.text
    row.inputTokens = result.inputTokens
    row.outputTokens = result.outputTokens
  } catch (error) {
    row.status = 'error'
    const message = error instanceof AiProviderError ? error.message : 'Erro inesperado ao chamar o provedor.'
    row.error = redact(message, secrets)
    if (!(error instanceof AiProviderError)) {
      // Motivo real fica no log do servidor, sem chave nem resposta crua.
      logger.warn({ reason: redact((error as Error).name + ': ' + (error as Error).message, secrets) }, 'ia: erro fora do provedor')
    }
  }

  await row.save()
  return { response: row, blockedBy: null, usedTools, filtered: wasFiltered }
}
