/**
 * Cooldown por jogador, em memória. Aviso de cooldown sai uma vez por janela.
 * O limite diário não fica aqui: é contado no banco (ver pipeline.ts).
 */
export class Cooldown {
  private lastAsked = new Map<string, number>()
  private warned = new Map<string, number>()

  constructor(
    private seconds: () => number,
    private now: () => number = () => Date.now(),
  ) {}

  /** Retorna quanto falta para o jogador poder perguntar de novo, ou 0 se pode. */
  remainingMs(player: string): number {
    const last = this.lastAsked.get(player)
    if (last === undefined) return 0
    return Math.max(0, last + this.seconds() * 1000 - this.now())
  }

  /** Marca a pergunta como aceita e começa a janela. */
  start(player: string): void {
    this.lastAsked.set(player, this.now())
  }

  /** True se ainda não avisou o jogador nesta janela. Marca como avisado. */
  shouldWarn(player: string): boolean {
    const until = this.lastAsked.get(player)! + this.seconds() * 1000
    if (this.warned.get(player) === until) return false
    this.warned.set(player, until)
    return true
  }
}
