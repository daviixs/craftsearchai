import ChatEvent, { type ChatEventType } from '#models/chat_event'

/** Grava um descarte ou bloqueio. Nunca guarda segredo nem texto completo da pergunta. */
export async function recordEvent(type: ChatEventType, player: string | null, reason: string | null) {
  await ChatEvent.create({ type, player, reason: reason ? reason.slice(0, 255) : null })
}
