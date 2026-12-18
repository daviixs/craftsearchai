/** Definição de ferramenta enviada ao modelo. Parâmetros são JSON Schema. */
export interface ToolDef {
  name: string
  description: string
  parameters: Record<string, unknown>
}

/** Chamada pedida pelo modelo. */
export interface ToolCall {
  id: string
  name: string
  input: Record<string, unknown>
}

/** Resultado devolvido ao modelo. Erros também voltam ao modelo, com isError. */
export interface ToolResult {
  id: string
  name: string
  content: string
  isError: boolean
}

/** Turnos anteriores de uma conversa com ferramentas, em ordem. */
export type Turn =
  | { kind: 'assistant'; text: string; toolCalls: ToolCall[] }
  | { kind: 'results'; results: ToolResult[] }

export interface CompletionInput {
  system: string
  user: string
  maxTokens: number
  tools?: ToolDef[]
  turns?: Turn[]
}

export interface CompletionOutput {
  text: string
  toolCalls: ToolCall[]
  inputTokens: number | null
  outputTokens: number | null
}

/** Interface comum: qualquer provedor implementa só isto. */
export interface AiProvider {
  readonly name: string
  readonly model: string
  complete(input: CompletionInput): Promise<CompletionOutput>
}

/** Erro seguro para mostrar ao usuário. Nunca inclui a chave. */
export class AiProviderError extends Error {}
