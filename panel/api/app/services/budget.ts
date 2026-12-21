import env from '#start/env'
import Response from '#models/response'
import { DateTime } from 'luxon'

/** Teto de gasto: BUDGET_MONTHLY_USD / 30 por dia. Padrão US$ 10 por mês. */
export function dailyCapUsd(): number {
  return (env.get('BUDGET_MONTHLY_USD') ?? 10) / 30
}

export function pricesConfigured(): boolean {
  return env.get('PRICE_INPUT_PER_MTOK') !== undefined && env.get('PRICE_OUTPUT_PER_MTOK') !== undefined
}

/** Custo em US$ de uma chamada, com preços por milhão de tokens. */
export function costUsd(inputTokens: number, outputTokens: number): number {
  const inPrice = env.get('PRICE_INPUT_PER_MTOK') ?? 0
  const outPrice = env.get('PRICE_OUTPUT_PER_MTOK') ?? 0
  return (inputTokens * inPrice + outputTokens * outPrice) / 1_000_000
}

/** Gasto do dia. Chamada sem contagem de tokens conta pelo pior caso (maxTokens). */
/**
 * Tokens que uma linha representa no orçamento, ou null se não houve gasto.
 * Cache nunca gasta; erro sem tokens é erro antes da chamada.
 */
export function tokensCharged(
  row: { source: string; status: string; inputTokens: number | null; outputTokens: number | null },
  maxTokens: number,
): { input: number; output: number } | null {
  if (row.source === 'cache') return null
  if (row.status === 'error' && row.inputTokens === null) return null
  return { input: row.inputTokens ?? 0, output: row.outputTokens ?? maxTokens }
}

export async function spentTodayUsd(maxTokens: number): Promise<number> {
  const start = DateTime.now().startOf('day').toSQL()!
  const rows = await Response.query().where('created_at', '>=', start)
  let total = 0
  for (const row of rows) {
    const charged = tokensCharged(row, maxTokens)
    if (charged) total += costUsd(charged.input, charged.output)
  }
  return total
}

/** Estimativa de uma chamada antes de fazê-la: caracteres / 3 como tokens de entrada. */
export function estimateNextUsd(promptChars: number, maxTokens: number): number {
  return costUsd(Math.ceil(promptChars / 3), maxTokens)
}
