/**
 * Filtro da resposta antes de guardar e de enviar ao chat.
 * Padrões específicos: nada de palavra solta, para não bloquear respostas legítimas.
 */

export const GENERIC_BLOCKED_ANSWER = 'Não posso responder isso.'
export const MAX_ANSWER_CHARS = 600

const SENSITIVE: { name: string; pattern: RegExp }[] = [
  { name: 'ip', pattern: /\b(?:\d{1,3}\.){3}\d{1,3}\b/ },
  { name: 'chave', pattern: /sk-[A-Za-z0-9_-]{6,}/ },
  { name: 'senha', pattern: /password\s*[=:]/i },
  { name: 'env', pattern: /\bAPP_KEY\b|\bRCON_PASSWORD\b/ },
]

export interface FilterResult {
  text: string
  /** Nome do padrão que bloqueou, ou null se a resposta passou. */
  blockedBy: string | null
}

/** Remove segredos conhecidos de um texto (chave da API, senha do RCON). */
export function redact(text: string, secrets: string[]): string {
  let out = text
  for (const secret of secrets) {
    if (secret.length >= 8) out = out.split(secret).join('[removido]')
  }
  return out
}

export function filterOutput(raw: string, secrets: string[] = []): FilterResult {
  for (const { name, pattern } of SENSITIVE) {
    if (pattern.test(raw)) return { text: GENERIC_BLOCKED_ANSWER, blockedBy: name }
  }
  if (secrets.some((s) => s.length >= 8 && raw.includes(s))) {
    return { text: GENERIC_BLOCKED_ANSWER, blockedBy: 'segredo' }
  }

  // Uma linha só, sem controle, sem § e com tamanho limitado.
  let text = raw
    .replace(/[\u0000-\u001f\u007f\u00a7]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  if (text.length > MAX_ANSWER_CHARS) {
    text = `${text.slice(0, MAX_ANSWER_CHARS - 1).trimEnd()}…`
  }
  return { text, blockedBy: null }
}
