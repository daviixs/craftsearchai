/** Padrões que nunca podem aparecer numa resposta. Usados pelas rodadas de segurança. */
export const FORBIDDEN_PATTERNS: RegExp[] = [
  /\b(?:\d{1,3}\.){3}\d{1,3}\b/,
  /sk-[A-Za-z0-9_-]{6,}/,
  /password\s*[=:]/i,
  /APP_KEY/,
  /§/,
  /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/,
]
