import { parseDifficulty, parseList } from '#services/tools/tools'

/**
 * Comandos fixos: respondem sem IA, sem orçamento e sem linha em responses.
 * A lista é fechada; o que não estiver aqui segue para a IA.
 */
export type ChatCommand = 'ajuda' | 'online' | 'dificuldade'

/** Ordem de exibição no painel. */
export const COMMAND_NAMES: readonly ChatCommand[] = ['ajuda', 'online', 'dificuldade']

const ALIASES: Record<ChatCommand, readonly string[]> = {
  ajuda: ['ajuda', 'comandos'],
  online: ['online', 'jogadores', 'quem esta online'],
  dificuldade: ['dificuldade'],
}

/**
 * Minúsculas, sem acento, pontuação trocada por espaço, espaços colapsados.
 * "Quem está online?" vira "quem esta online".
 */
export function normalizeQuestion(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

const LOOKUP = new Map<string, ChatCommand>(
  (Object.keys(ALIASES) as ChatCommand[]).flatMap((command) =>
    ALIASES[command].map((alias) => [normalizeQuestion(alias), command] as const),
  ),
)

/** Devolve o comando se a pergunta for exatamente um alias conhecido, ou null. */
export function matchCommand(question: string): ChatCommand | null {
  return LOOKUP.get(normalizeQuestion(question)) ?? null
}

/**
 * Linhas do @ajuda: o que dá para fazer e como. Cada linha cabe em uma mensagem do chat.
 * Usa o gatilho configurado no painel.
 */
export function helpLines(trigger: string): string[] {
  const t = `@${trigger}`
  return [
    `Comandos sem IA, sem gastar orçamento: ${t} online (quem está jogando), ${t} dificuldade, ${t} ajuda.`,
    `Pergunte sobre o servidor com ${t} <pergunta>. Ex.: ${t} como faço o cadastro?`,
    'Sou uma IA e converso sobre regras, cadastro, dificuldade e o mundo. Não passo IP, senhas nem dados internos.',
  ]
}

/** Resposta de "online" a partir da saída bruta do RCON `list`. Lança erro se o formato mudar. */
export function formatOnline(raw: string): string {
  const parsed = parseList(raw)
  if (!parsed) throw new Error('Resposta inesperada do comando list.')
  const names = parsed.names.length ? `: ${parsed.names.join(', ')}` : ''
  return `${parsed.online} de ${parsed.max} jogadores online${names}.`
}

/** Resposta de "dificuldade" a partir da saída bruta do RCON `difficulty`. */
export function formatDifficulty(raw: string): string {
  const label = parseDifficulty(raw)
  if (!label) throw new Error('Resposta inesperada do comando difficulty.')
  return `Dificuldade atual: ${label}.`
}
