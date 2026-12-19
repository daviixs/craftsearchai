import env from '#start/env'
import { rconExec } from '#services/rcon/client'
import { buildTellraw } from '#services/chat/tellraw'

export interface RconConfig {
  host: string
  port: number
  password: string
}

/**
 * Lista fixa de comandos. Este é o único lugar com texto de comando.
 * Nenhuma ferramenta pode enviar texto livre ao servidor.
 */
const COMMANDS = {
  list: 'list',
  difficulty: 'difficulty',
  version: 'version',
} as const

export type CommandName = keyof typeof COMMANDS

/** Configuração do RCON vinda do ambiente. Sem host ou senha, devolve null. */
export function rconConfigFromEnv(): RconConfig | null {
  const host = env.get('RCON_HOST')
  const password = env.get('RCON_PASSWORD')
  if (!host || !password) return null
  return { host, port: env.get('RCON_PORT') ?? 25575, password: password.release() }
}

export function runCommand(config: RconConfig, name: CommandName): Promise<string> {
  return rconExec({ ...config, command: COMMANDS[name] })
}

/** Valores aceitos pelo comando `difficulty`. Fechado: nenhum outro texto chega ao servidor. */
export type Difficulty = 'peaceful' | 'easy' | 'normal' | 'hard'

/** Altera a dificuldade do servidor. Lança erro se a resposta não confirmar a troca. */
export async function setDifficulty(config: RconConfig, value: Difficulty): Promise<void> {
  const reply = await rconExec({ ...config, command: `difficulty ${value}` })
  if (!/difficult/i.test(reply)) throw new Error('Resposta inesperada do comando difficulty.')
}

/** Envia uma linha de chat a todos. O texto é validado por buildTellraw. */
export function sendChatLine(config: RconConfig, line: string): Promise<string> {
  return rconExec({ ...config, command: buildTellraw(line) })
}
