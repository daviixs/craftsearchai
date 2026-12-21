import { parseDifficulty, parseList } from '#services/tools/tools'
import { DIFFICULTY_VALUES, type DifficultyLabel } from '#services/chat/actions'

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
    `Comandos sem IA, sem gastar orçamento: ${t} online (ou jogadores), ${t} dificuldade, ${t} ajuda (ou comandos).`,
    `Pergunte sobre o servidor com ${t} <pergunta>. Ex.: ${t} como faço o cadastro?`,
    `Pesquisar na internet: ${t} pesquisa <termo>. A resposta vem com a fonte.`,
    `Trocar a dificuldade (só jogadores autorizados): ${t} dificuldade facil | normal | dificil | pacifico, depois ${t} confirmar em 30 s.`,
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

/**
 * Pedido de pesquisa: "pesquisa <termo>". Aceita termo com 3 a 150 caracteres.
 * Devolve 'usage' se o termo estiver fora desse limite, e null se não for pesquisa.
 */
export const SEARCH_MIN_CHARS = 3
export const SEARCH_MAX_CHARS = 150

export function parseSearch(question: string): { query: string } | 'usage' | null {
  const trimmed = question.trim()
  if (normalizeQuestion(trimmed) !== 'pesquisa' && !normalizeQuestion(trimmed).startsWith('pesquisa ')) return null
  const query = trimmed.replace(/^\S+\s*/, '').trim()
  if (query.length < SEARCH_MIN_CHARS || query.length > SEARCH_MAX_CHARS) return 'usage'
  return { query }
}

/** Pedido de ação no chat: troca de dificuldade ou confirmação. Tudo fixo, sem IA. */
export type ActionRequest =
  | { kind: 'set'; label: DifficultyLabel }
  | { kind: 'set-invalid' }
  | { kind: 'confirm' }

/**
 * Reconhece "dificuldade <nivel>" e "confirmar". "dificuldade" sozinho é consulta (ver matchCommand).
 * Qualquer outra palavra depois de "dificuldade" vira erro de uso, sem chamar a IA.
 */
export function parseAction(question: string): ActionRequest | null {
  const q = normalizeQuestion(question)
  if (q === 'confirmar') return { kind: 'confirm' }
  const m = q.match(/^dificuldade (\S+)$/)
  if (!m) return null
  return Object.prototype.hasOwnProperty.call(DIFFICULTY_VALUES, m[1])
    ? { kind: 'set', label: m[1] as DifficultyLabel }
    : { kind: 'set-invalid' }
}
