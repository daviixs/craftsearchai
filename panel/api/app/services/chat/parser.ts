/**
 * Porta de listener/parser.py. Mesmas regras, mesmos casos de teste.
 * Exemplo: [18:52:09 INFO]: [Not Secure] <davizx_> oi pessoal
 */

// Formato antigo do Paper: [18:52:09 INFO]: [Not Secure] <nome> texto
const CHAT_RE_PAPER = /^\[(\d{2}:\d{2}:\d{2}) ([A-Z]+)\]: (?:\[Not Secure\] )?<([^>]+)> (.*)$/
// Formato do Fabric: [18:03:57] [Server thread/INFO]: [Not Secure] <nome> texto
const CHAT_RE_FABRIC = /^\[(\d{2}:\d{2}:\d{2})\] \[[^\]]*\/([A-Z]+)\]: (?:\[Not Secure\] )?<([^>]+)> (.*)$/

export const DEFAULT_TRIGGER = 'claude'
const TRIGGER_NAME_RE = /^[A-Za-z0-9_]{2,16}$/

/** Pedido ao bot: "@<gatilho>" seguido de espaço e da pergunta. O nome vem das configurações. */
function triggerRe(trigger: string): RegExp {
  // Nome fora do padrão cairia no padrão seguro, para a regex nunca receber texto livre.
  const name = TRIGGER_NAME_RE.test(trigger) ? trigger : DEFAULT_TRIGGER
  return new RegExp(`(?<!\\S)@${name}\\s+(\\S.*)$`, 'i')
}

// Respostas do próprio bot começam assim; são ignoradas para não entrar em loop.
export const BOT_PREFIX = '[Claude]'

export interface ChatMessage {
  time: string
  name: string
  text: string
}

export interface ChatRequest {
  player: string
  question: string
  time: string
}

export function parseChat(line: string): ChatMessage | null {
  const text = line.replace(/\r?\n$/, '')
  const m = text.match(CHAT_RE_PAPER) ?? text.match(CHAT_RE_FABRIC)
  if (!m) return null
  return { time: m[1], name: m[3], text: m[4] }
}

export function findRequest(msg: ChatMessage, trigger: string = DEFAULT_TRIGGER): ChatRequest | null {
  if (msg.text.trimStart().startsWith(BOT_PREFIX)) return null
  const m = msg.text.match(triggerRe(trigger))
  if (!m) return null
  const question = m[1].trim()
  if (!question) return null
  return { player: msg.name, question, time: msg.time }
}
