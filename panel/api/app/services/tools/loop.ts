import type { AiProvider, Turn, ToolCall, ToolResult } from '#services/ai/types'
import { AiProviderError } from '#services/ai/types'
import type { ToolSpec } from '#services/tools/registry'

/** Máximo de rodadas em que o modelo pode pedir ferramentas. */
export const MAX_TOOL_ROUNDS = 2
/** Máximo de chamadas aceitas por rodada. Excedentes são descartados. */
export const MAX_CALLS_PER_ROUND = 3
/** Tempo máximo para uma ferramenta, além do timeout do RCON. */
export const TOOL_TIMEOUT_MS = 10_000

export interface LoopInput {
  system: string
  user: string
  maxTokens: number
}

export interface LoopOutput {
  text: string
  inputTokens: number | null
  outputTokens: number | null
  /** True se o modelo chamou pelo menos uma ferramenta. Resposta assim depende de dados ao vivo. */
  usedTools: boolean
}

/**
 * Pergunta ao modelo com ferramentas. Executa só as ferramentas registradas,
 * no máximo MAX_TOOL_ROUNDS rodadas. Depois disso, força a resposta sem ferramentas.
 */
export async function answerWithTools(
  provider: AiProvider,
  input: LoopInput,
  tools: ToolSpec[],
): Promise<LoopOutput> {
  const byName = new Map(tools.map((t) => [t.def.name, t]))
  const defs = tools.map((t) => t.def)
  const turns: Turn[] = []
  let inputTokens: number | null = null
  let outputTokens: number | null = null

  const count = (out: { inputTokens: number | null; outputTokens: number | null }) => {
    inputTokens = sum(inputTokens, out.inputTokens)
    outputTokens = sum(outputTokens, out.outputTokens)
  }

  for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
    const out = await provider.complete({ ...input, tools: defs, turns })
    count(out)

    if (out.toolCalls.length === 0) {
      return { text: requireText(out.text), inputTokens, outputTokens, usedTools: turns.length > 0 }
    }

    const calls = out.toolCalls.slice(0, MAX_CALLS_PER_ROUND)
    turns.push({ kind: 'assistant', text: out.text, toolCalls: calls })
    const results = await Promise.all(calls.map((call) => runTool(call, byName)))
    turns.push({ kind: 'results', results })
  }

  // Resposta final forçada: sem ferramentas, então o modelo não pode pedir mais nenhuma.
  const final = await provider.complete({ ...input, turns })
  count(final)
  return { text: requireText(final.text), inputTokens, outputTokens, usedTools: turns.length > 0 }
}

async function runTool(call: ToolCall, byName: Map<string, ToolSpec>): Promise<ToolResult> {
  const spec = byName.get(call.name)
  // Nome fora do registro: nada é executado. A ferramenta não recebe argumentos do modelo.
  if (!spec) {
    return { id: call.id, name: call.name, content: 'Ferramenta desconhecida.', isError: true }
  }

  try {
    const content = await withTimeout(spec.run(), TOOL_TIMEOUT_MS)
    return { id: call.id, name: call.name, content, isError: false }
  } catch {
    return {
      id: call.id,
      name: call.name,
      content: 'Não foi possível consultar o servidor agora.',
      isError: true,
    }
  }
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('timeout')), ms)
  })
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer))
}

function requireText(text: string): string {
  if (!text) throw new AiProviderError('Resposta vazia do provedor.')
  return text
}

function sum(a: number | null, b: number | null): number | null {
  if (a === null && b === null) return null
  return (a ?? 0) + (b ?? 0)
}
