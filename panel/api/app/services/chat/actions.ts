import type { ChatEventType } from '#models/chat_event'
import type { Difficulty } from '#services/rcon/commands'

/** Nível escrito no chat (sem acento, já normalizado) -> valor aceito pelo `difficulty`. */
export const DIFFICULTY_VALUES = {
  facil: 'easy',
  normal: 'normal',
  dificil: 'hard',
  pacifico: 'peaceful',
} as const satisfies Record<string, Difficulty>

export type DifficultyLabel = keyof typeof DIFFICULTY_VALUES

/** Como o nível aparece nas mensagens do chat. */
const LABEL_TEXT: Record<DifficultyLabel, string> = {
  facil: 'fácil',
  normal: 'normal',
  dificil: 'difícil',
  pacifico: 'pacífico',
}

/** Janela para o mesmo jogador digitar `confirmar`. */
export const CONFIRM_SECONDS = 30

export interface ActionAccess {
  /** Interruptor "Trocar dificuldade pelo chat" no painel. */
  enabled: boolean
  /** Jogador está na lista de autorizados. */
  allowed: boolean
}

/** Resultado de um pedido de ação: o que responder no chat e o que registrar. */
export interface ActionOutcome {
  reply: string | null
  event: ChatEventType | null
  reason: string | null
}

/** Nick está na lista? Comparação sem diferenciar maiúsculas, como no Minecraft. */
export function isAllowed(list: string[], player: string): boolean {
  return list.includes(player.toLowerCase())
}

/** Lista de nicks do campo do painel ("a,b,c") para a comparação. */
export function parsePlayerList(raw: string): string[] {
  return raw
    .split(',')
    .map((name) => name.trim().toLowerCase())
    .filter(Boolean)
}

const DENIED_OFF = 'Troca de dificuldade pelo chat está desativada no painel.'

/**
 * Troca de dificuldade em duas etapas: pedido, depois confirmação do mesmo jogador.
 * Nenhuma chamada à IA. Só um pedido pendente por vez; o estado fica em memória.
 */
export class DifficultyActions {
  private pending: { player: string; label: DifficultyLabel; expiresAt: number } | null = null

  constructor(
    private apply: (value: Difficulty) => Promise<void>,
    private now: () => number = () => Date.now(),
  ) {}

  request(player: string, label: DifficultyLabel, access: ActionAccess, trigger: string): ActionOutcome {
    if (!access.enabled) {
      return { reply: `${player}, ${DENIED_OFF}`, event: 'action_denied', reason: 'desativado' }
    }
    if (!access.allowed) {
      return { reply: `${player}, você não pode alterar a dificuldade.`, event: 'action_denied', reason: 'sem permissão' }
    }
    this.pending = { player, label, expiresAt: this.now() + CONFIRM_SECONDS * 1000 }
    return {
      reply: `${player}, para deixar a dificuldade ${LABEL_TEXT[label]} digite @${trigger} confirmar em ${CONFIRM_SECONDS} s.`,
      event: null,
      reason: null,
    }
  }

  async confirm(player: string, access: ActionAccess): Promise<ActionOutcome> {
    const pending = this.pending
    if (!pending || pending.player !== player) {
      return { reply: `${player}, não há troca de dificuldade pendente para você.`, event: null, reason: null }
    }

    this.pending = null
    if (this.now() > pending.expiresAt) {
      return {
        reply: `${player}, o pedido de dificuldade expirou. Peça de novo.`,
        event: 'action_expired',
        reason: `dificuldade ${pending.label}`,
      }
    }
    // Revalida no momento da confirmação: o painel pode ter mudado depois do pedido.
    if (!access.enabled) {
      return { reply: `${player}, ${DENIED_OFF}`, event: 'action_denied', reason: 'desativado' }
    }
    if (!access.allowed) {
      return { reply: `${player}, você não pode alterar a dificuldade.`, event: 'action_denied', reason: 'sem permissão' }
    }

    try {
      await this.apply(DIFFICULTY_VALUES[pending.label])
    } catch {
      return { reply: 'Não consegui alterar a dificuldade agora.', event: 'rcon_error', reason: `dificuldade ${pending.label}` }
    }
    return {
      reply: `Dificuldade alterada para ${LABEL_TEXT[pending.label]} por ${player}.`,
      event: 'action',
      reason: `dificuldade ${pending.label}`,
    }
  }
}
