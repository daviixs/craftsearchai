import type { RconConfig } from '#services/rcon/commands'
import { runCommand } from '#services/rcon/commands'
import type { ToolSpec } from '#services/tools/registry'

const NO_PARAMS = { type: 'object', properties: {}, additionalProperties: false }

const DIFFICULTY_LABEL: Record<string, string> = {
  peaceful: 'Pacífico',
  easy: 'Fácil',
  normal: 'Normal',
  hard: 'Difícil',
}

/** Só nomes de jogador. Qualquer outra coisa (IP, coordenadas, texto) é descartada. */
const PLAYER_NAME = /^\.?[A-Za-z0-9_ ]{1,32}$/

export function parseList(text: string): { online: number; max: number; names: string[] } | null {
  const match = text.match(/There are (\d+) of a max of (\d+) players online:?\s*(.*)$/s)
  if (!match) return null
  const names = match[3]
    .split(',')
    .map((n) => n.trim())
    .filter((n) => PLAYER_NAME.test(n))
  return { online: Number(match[1]), max: Number(match[2]), names }
}

export function parseDifficulty(text: string): string | null {
  const match = text.toLowerCase().match(/\b(peaceful|easy|normal|hard)\b/)
  return match ? DIFFICULTY_LABEL[match[1]] : null
}

export function parseVersion(text: string): string | null {
  const match = text.match(/\b(\d+\.\d+(?:\.\d+)?)\b/)
  return match ? match[1] : null
}

export function buildTools(config: RconConfig): ToolSpec[] {
  return [
    {
      def: {
        name: 'jogadores_online',
        description:
          'Lista quem está online agora no servidor, com a quantidade e o limite. Use para perguntas sobre jogadores conectados.',
        parameters: NO_PARAMS,
      },
      run: async () => {
        const parsed = parseList(await runCommand(config, 'list'))
        if (!parsed) return 'Não consegui ler a lista de jogadores agora.'
        if (parsed.online === 0) return `Nenhum jogador online (limite: ${parsed.max}).`
        const names = parsed.names.length ? `Nomes: ${parsed.names.join(', ')}` : 'Nomes indisponíveis.'
        return `Jogadores online: ${parsed.online} de ${parsed.max}. ${names}`
      },
    },
    {
      def: {
        name: 'dificuldade_atual',
        description: 'Informa a dificuldade atual do servidor (Pacífico, Fácil, Normal ou Difícil).',
        parameters: NO_PARAMS,
      },
      run: async () => {
        const label = parseDifficulty(await runCommand(config, 'difficulty'))
        return label ? `Dificuldade atual: ${label}.` : 'Não consegui ler a dificuldade agora.'
      },
    },
    {
      def: {
        name: 'info_servidor',
        description:
          'Informa a versão do Minecraft do servidor e a quantidade de jogadores online com o limite.',
        parameters: NO_PARAMS,
      },
      run: async () => {
        const [listText, versionText] = await Promise.all([
          runCommand(config, 'list'),
          runCommand(config, 'version'),
        ])
        const parsed = parseList(listText)
        const version = parseVersion(versionText)
        const players = parsed ? `${parsed.online} de ${parsed.max}` : 'indisponível'
        return `Versão: ${version ?? 'não identificada'}. Jogadores: ${players}.`
      },
    },
  ]
}
