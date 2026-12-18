/**
 * Lista de modelos gratuitos do OpenRouter que aceitam ferramentas e geram texto.
 * Endpoint público, sem chave. Cache de 1 hora.
 */

const URL_MODELS = 'https://openrouter.ai/api/v1/models'
const TTL_MS = 60 * 60 * 1000
const ROUTER_ID = 'openrouter/free'

export interface FreeModel {
  id: string
  name: string
  contextLength: number | null
}

interface RawModel {
  id: string
  name?: string
  context_length?: number
  supported_parameters?: string[]
  architecture?: { output_modalities?: string[] }
}

let cache: { at: number; models: FreeModel[] } | null = null

export function isFreeChatModel(m: RawModel): boolean {
  const free = m.id.endsWith(':free') || m.id === 'openrouter/free'
  const tools = (m.supported_parameters ?? []).includes('tools')
  const text = (m.architecture?.output_modalities ?? ['text']).includes('text')
  return free && tools && text
}

export async function freeChatModels(now = Date.now()): Promise<FreeModel[]> {
  if (cache && now - cache.at < TTL_MS) return cache.models

  try {
    const response = await fetch(URL_MODELS, { signal: AbortSignal.timeout(10_000) })
    if (!response.ok) throw new Error(`status ${response.status}`)
    const data = (await response.json()) as { data?: RawModel[] }
    const models = (data.data ?? [])
      .filter(isFreeChatModel)
      .map((m) => ({ id: m.id, name: m.name ?? m.id, contextLength: m.context_length ?? null }))
      // O roteador vem primeiro: ele escolhe o gratuito disponível para cada pedido.
      .sort((a, b) => (a.id === ROUTER_ID ? -1 : b.id === ROUTER_ID ? 1 : a.id.localeCompare(b.id)))
    cache = { at: now, models }
    return models
  } catch {
    // Sem rede: usa a última lista conhecida, ou nenhuma.
    return cache?.models ?? []
  }
}
