import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'

export interface Chunk {
  doc: string
  title: string
  tags: string[]
  heading: string
  text: string
}

export interface LoadResult {
  chunks: Chunk[]
  docs: { file: string; title: string; ok: boolean; reason?: string; chunks: number }[]
}

const MAX_CHUNK = 800

/** Lê o cabeçalho YAML simples: título e tags. Qualquer outra forma é inválida. */
export function parseFrontmatter(raw: string): { title: string; tags: string[]; body: string } | null {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/)
  if (!match) return null

  const fields: Record<string, string> = {}
  for (const line of match[1].split(/\r?\n/)) {
    const kv = line.match(/^(\w+):\s*(.*)$/)
    if (kv) fields[kv[1]] = kv[2].trim()
  }

  const title = fields.title
  if (!title) return null

  const tagsRaw = fields.tags ?? ''
  const tags = tagsRaw
    .replace(/^\[|\]$/g, '')
    .split(',')
    .map((t) => t.trim().replace(/^["']|["']$/g, ''))
    .filter(Boolean)

  return { title, tags, body: match[2] }
}

/** Divide o corpo por títulos "##". Pedaços longos são cortados por parágrafo. */
export function splitBody(body: string): { heading: string; text: string }[] {
  const sections: { heading: string; text: string }[] = []
  let heading = ''
  let buffer: string[] = []

  const flush = () => {
    const text = buffer.join('\n').trim()
    if (text) sections.push({ heading, text })
    buffer = []
  }

  for (const line of body.split(/\r?\n/)) {
    // Título de nível 1 é o nome do documento, não conteúdo.
    if (/^#\s+/.test(line)) continue
    const h = line.match(/^##\s+(.*)$/)
    if (h) {
      flush()
      heading = h[1].trim()
    } else {
      buffer.push(line)
    }
  }
  flush()

  const out: { heading: string; text: string }[] = []
  for (const section of sections) {
    if (section.text.length <= MAX_CHUNK) {
      out.push(section)
      continue
    }
    let current = ''
    for (const para of section.text.split(/\n\s*\n/)) {
      if (current && (current + '\n\n' + para).length > MAX_CHUNK) {
        out.push({ heading: section.heading, text: current.trim() })
        current = para
      } else {
        current = current ? current + '\n\n' + para : para
      }
    }
    if (current.trim()) out.push({ heading: section.heading, text: current.trim() })
  }
  return out
}

/** Carrega todos os .md da pasta. Arquivo com cabeçalho inválido é pulado e reportado. */
export async function loadKnowledge(dir: string): Promise<LoadResult> {
  const result: LoadResult = { chunks: [], docs: [] }

  let files: string[]
  try {
    files = (await readdir(dir)).filter((f) => f.endsWith('.md')).sort()
  } catch {
    return result
  }

  for (const file of files) {
    const raw = await readFile(path.join(dir, file), 'utf-8')
    const parsed = parseFrontmatter(raw)
    if (!parsed) {
      result.docs.push({ file, title: file, ok: false, reason: 'cabeçalho inválido (precisa de title)', chunks: 0 })
      continue
    }

    const pieces = splitBody(parsed.body)
    for (const piece of pieces) {
      result.chunks.push({
        doc: file,
        title: parsed.title,
        tags: parsed.tags,
        heading: piece.heading,
        text: piece.text,
      })
    }
    result.docs.push({ file, title: parsed.title, ok: true, chunks: pieces.length })
  }

  return result
}
