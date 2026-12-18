/**
 * Monta o comando `tellraw @a` com JSON gerado por JSON.stringify.
 * Texto com quebra de linha, caractere de controle ou § é recusado.
 */

const UNSAFE = /[\u0000-\u001f\u007f\u00a7]/

export function buildTellraw(text: string): string {
  if (UNSAFE.test(text)) {
    throw new Error('Texto de chat contém caractere não permitido.')
  }
  return `tellraw @a ${JSON.stringify({ text })}`
}
