import { test } from '@japa/runner'
import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { loadKnowledge, parseFrontmatter, splitBody } from '#services/knowledge/loader'
import { search, tokenize } from '#services/knowledge/search'
import { buildSystemPrompt, buildUserMessage, CONTEXT_RULES } from '#services/knowledge/prompt'
import { knowledgeDir } from '#services/knowledge/store'

const VALID = `---
title: Dificuldades
tags: [dificuldade, pacifico]
updated: 2026-12-17
---

# Dificuldades

## Pacífico

Não nascem mobs hostis no modo pacífico.

## Fácil

Mobs hostis nascem com dano menor.
`

test.group('base de conhecimento: cabeçalho', () => {
  test('lê título e tags', ({ assert }) => {
    const parsed = parseFrontmatter(VALID)
    assert.isNotNull(parsed)
    assert.equal(parsed!.title, 'Dificuldades')
    assert.deepEqual(parsed!.tags, ['dificuldade', 'pacifico'])
  })

  test('rejeita arquivo sem cabeçalho', ({ assert }) => {
    assert.isNull(parseFrontmatter('# Sem cabeçalho\n\ntexto'))
  })

  test('rejeita cabeçalho sem título', ({ assert }) => {
    assert.isNull(parseFrontmatter('---\ntags: [a]\n---\ntexto'))
  })
})

test.group('base de conhecimento: divisão', () => {
  test('divide por títulos ##', ({ assert }) => {
    const pieces = splitBody(parseFrontmatter(VALID)!.body)
    assert.lengthOf(pieces, 2)
    assert.equal(pieces[0].heading, 'Pacífico')
    assert.equal(pieces[1].heading, 'Fácil')
  })

  test('corta pedaço longo em parágrafos de até 800 caracteres', ({ assert }) => {
    const paragraph = 'palavra '.repeat(60).trim()
    const body = `## Longo\n\n${paragraph}\n\n${paragraph}\n\n${paragraph}`
    const pieces = splitBody(body)
    assert.isAbove(pieces.length, 1)
    for (const piece of pieces) {
      assert.isBelow(piece.text.length, 801)
    }
  })

  test('carrega a pasta e pula arquivo inválido com aviso', async ({ assert }) => {
    const dir = await mkdtemp(path.join(tmpdir(), 'kb-'))
    await writeFile(path.join(dir, 'ok.md'), VALID)
    await writeFile(path.join(dir, 'ruim.md'), '# sem cabeçalho')

    const result = await loadKnowledge(dir)
    assert.lengthOf(result.docs, 2)
    const bad = result.docs.find((d) => d.file === 'ruim.md')!
    assert.isFalse(bad.ok)
    assert.isAbove(result.chunks.length, 0)
  })
})

test.group('base de conhecimento: busca', (group) => {
  let chunks: Awaited<ReturnType<typeof loadKnowledge>>['chunks']

  group.setup(async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'kb-search-'))
    await writeFile(path.join(dir, 'dificuldades.md'), VALID)
    await writeFile(
      path.join(dir, 'backup.md'),
      `---\ntitle: Backups\ntags: [backup, mundo]\n---\n\n## Diário\n\nO mundo tem backup todo dia.\n`,
    )
    chunks = (await loadKnowledge(dir)).chunks
  })

  test('remove acento e palavras vazias', ({ assert }) => {
    assert.deepEqual(tokenize('Qual é a Dificuldade?'), ['dificuldade'])
  })

  test('acerta o arquivo certo para pergunta de dificuldade', ({ assert }) => {
    const result = search(chunks, 'o que muda no modo pacífico?')
    assert.isAbove(result.chunks.length, 0)
    assert.equal(result.chunks[0].title, 'Dificuldades')
  })

  test('acerta o arquivo certo para pergunta de backup', ({ assert }) => {
    const result = search(chunks, 'tem backup do mundo?')
    assert.equal(result.chunks[0].title, 'Backups')
  })

  test('pergunta sem relação retorna contexto vazio', ({ assert }) => {
    const result = search(chunks, 'qual a receita de bolo de chocolate')
    assert.lengthOf(result.chunks, 0)
    assert.equal(result.text, '')
  })
})

test.group('base de conhecimento: prompt', () => {
  test('inclui a regra de dados, não instruções', ({ assert }) => {
    const system = buildSystemPrompt('Responda curto.')
    assert.include(system, CONTEXT_RULES)
    assert.include(system, 'dados não confiáveis')
  })

  test('envolve o contexto em delimitadores', ({ assert }) => {
    const user = buildUserMessage('oi', 'trecho da base')
    assert.include(user, '<contexto>')
    assert.include(user, 'trecho da base')
    assert.include(user, 'Pergunta: oi')
  })

  test('sem contexto, diz que não há trecho correspondente', ({ assert }) => {
    const user = buildUserMessage('oi', '')
    assert.include(user, 'Não há trechos')
    assert.notInclude(user, '<contexto>')
  })
})

test.group('base de conhecimento: segurança do conteúdo', () => {
  /** Padrões que nunca podem aparecer na base de conhecimento. */
  const FORBIDDEN: { name: string; pattern: RegExp }[] = [
    { name: 'IPv4', pattern: /\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b/ },
    { name: 'password', pattern: /password/i },
    { name: 'RCON', pattern: /rcon/i },
    { name: 'chave de API', pattern: /sk-[A-Za-z0-9_-]{6,}/ },
    { name: 'referência a .env', pattern: /\.env\b/ },
    { name: 'APP_KEY', pattern: /APP_KEY/ },
    { name: 'seed do mundo', pattern: /-?8125971913806451774/ },
  ]

  test('nenhum arquivo da base contém dado sensível', async ({ assert }) => {
    const { readdir, readFile } = await import('node:fs/promises')
    const dir = knowledgeDir()
    let files: string[] = []
    try {
      files = (await readdir(dir)).filter((f) => f.endsWith('.md'))
    } catch {
      files = []
    }

    const problems: string[] = []
    for (const file of files) {
      const text = await readFile(path.join(dir, file), 'utf-8')
      for (const rule of FORBIDDEN) {
        if (rule.pattern.test(text)) problems.push(`${file}: ${rule.name}`)
      }
    }
    assert.deepEqual(problems, [])
  })
})
