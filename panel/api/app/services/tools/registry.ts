import type { ToolDef } from '#services/ai/types'
import type { RconConfig } from '#services/rcon/commands'
import { buildTools } from '#services/tools/tools'

/** Ferramenta com definição para o modelo e função de execução própria. */
export interface ToolSpec {
  def: ToolDef
  run: () => Promise<string>
}

/** Sem RCON configurado, nenhuma ferramenta é oferecida ao modelo. */
export function activeTools(config: RconConfig | null): ToolSpec[] {
  return config ? buildTools(config) : []
}
