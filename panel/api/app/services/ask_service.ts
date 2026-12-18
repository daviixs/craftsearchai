import Setting from '#models/setting'
import Response from '#models/response'
import { createProvider } from '#services/ai/provider'
import { AiProviderError } from '#services/ai/types'
import { knowledge } from '#services/knowledge/store'
import { buildSystemPrompt, buildUserMessage } from '#services/knowledge/prompt'
import { rconConfigFromEnv } from '#services/rcon/commands'
import { activeTools } from '#services/tools/registry'
import { answerWithTools } from '#services/tools/loop'
import { dailyCapUsd, estimateNextUsd, spentTodayUsd } from '#services/budget'
import { filterOutput, redact } from '#services/output_filter'
import { recordEvent } from '#services/chat/events'

export const BUDGET_MESSAGE = 'Orçamento diário atingido; chamada não feita.'

interface AskInput {
  question: string
  source: 'sandbox' | 'chat'
  player?: string | null
  /** Se informado, substitui o prompt salvo só nesta chamada. */
  systemPrompt?: string | null
}

export interface AskOutcome {
  response: Response
  /** 'budget' quando o teto impediu a chamada; null caso contrário. */
  blockedBy: 'budget' | null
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

  await knowledge.ensureLoaded()
  const retrieved = knowledge.retrieve(input.question)
  const tools = activeTools(rconConfigFromEnv())
  const rcon = rconConfigFromEnv()

  const row = new Response()
  row.source = input.source
  row.player = input.player ?? null
  row.question = input.question
  row.provider = setting.provider
  row.model = setting.model
  row.context = retrieved.chunks.length
    ? retrieved.chunks.map((c) => (c.heading ? `${c.title} · ${c.heading}` : c.title)).join('; ')
    : null

  const system = buildSystemPrompt(input.systemPrompt || setting.systemPrompt, {
    toolsEnabled: tools.length > 0,
  })
  const user = buildUserMessage(input.question, retrieved.text)
  const request = { system, user, maxTokens: setting.maxTokens }

  // Orçamento: antes de qualquer chamada ao provedor.
  const spent = await spentTodayUsd(setting.maxTokens)
  const next = estimateNextUsd(system.length + user.length, setting.maxTokens)
  if (spent + next > dailyCapUsd()) {
    // Bloqueio não é pergunta: a linha fica sem gravar, para não contar no limite diário.
    row.status = 'error'
    row.error = BUDGET_MESSAGE
    await recordEvent('budget', row.player, `gasto ${spent.toFixed(4)} de ${dailyCapUsd().toFixed(4)}`)
    return { response: row, blockedBy: 'budget' }
  }

  const secrets = [setting.apiKey, rcon?.password].filter((s): s is string => Boolean(s))

  try {
    const provider = createProvider(setting)
    const result = tools.length > 0
      ? await answerWithTools(provider, request, tools)
      : await provider.complete(request)

    const filtered = filterOutput(result.text, secrets)
    if (filtered.blockedBy) {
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
  }

  await row.save()
  return { response: row, blockedBy: null }
}
