/** Divide o texto em pedaços de até `max` caracteres, cortando em espaço quando possível. */
export function splitText(text: string, max = 190): string[] {
  const words = text.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean)
  const pieces: string[] = []
  let current = ''

  for (let word of words) {
    while (word.length > max) {
      if (current) {
        pieces.push(current)
        current = ''
      }
      pieces.push(word.slice(0, max))
      word = word.slice(max)
    }
    const candidate = current ? `${current} ${word}` : word
    if (candidate.length > max) {
      pieces.push(current)
      current = word
    } else {
      current = candidate
    }
  }
  if (current) pieces.push(current)
  return pieces
}
