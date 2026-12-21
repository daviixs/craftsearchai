import { test } from '@japa/runner'
import { buildResultsBlock, cleanText, domainOf, sanitizeHits, truncate } from '#services/search/format'
import { searchWeb, SearchError, TAVILY_URL } from '#services/search/tavily'

test.group('busca: formatação', () => {
  test('remove tags HTML e entidades comuns', ({ assert }) => {
    assert.equal(cleanText('<b>Cama</b> &amp; lã &quot;x&quot;  &lt;script&gt;'), 'Cama & lã "x" script')
  })

  test('corta texto longo sem quebrar palavra quando possível', ({ assert }) => {
    const out = truncate('uma frase bem comprida para cortar aqui', 20)
    assert.isTrue(out.endsWith('…'))
    assert.isAtMost(out.length, 21)
    assert.notInclude(out, 'comprida para cortar aqui')
  })

  test('domínio sem www, e null para URL inválida', ({ assert }) => {
    assert.equal(domainOf('https://www.wikipedia.org/wiki/Cama'), 'wikipedia.org')
    assert.isNull(domainOf('não é url'))
  })

  test('descarta resultado sem URL http(s) e limita a 3', ({ assert }) => {
    const hits = sanitizeHits([
      { title: 'ruim', url: 'javascript:alert(1)', description: 'x' },
      { title: 'a', url: 'https://a.com/1', description: 'um' },
      { title: 'b', url: 'https://b.com/2', description: 'dois' },
      { title: 'c', url: 'https://c.com/3', description: 'três' },
      { title: 'd', url: 'https://d.com/4', description: 'quatro' },
    ])
    assert.deepEqual(
      hits.map((h) => h.title),
      ['a', 'b', 'c'],
    )
  })

  test('trecho muito longo é cortado para 300 caracteres', ({ assert }) => {
    const [hit] = sanitizeHits([{ title: 't', url: 'https://a.com', description: 'palavra '.repeat(200) }])
    assert.isAtMost(hit.snippet.length, 301)
  })

  test('bloco de resultados marca os dados e lista as fontes sem repetir', ({ assert }) => {
    const block = buildResultsBlock([
      { title: 't1', url: 'https://www.wikipedia.org/a', snippet: 's1' },
      { title: 't2', url: 'https://wikipedia.org/b', snippet: 's2' },
    ])
    assert.isTrue(block.text.startsWith('<resultados>'))
    assert.isTrue(block.text.endsWith('</resultados>'))
    assert.deepEqual(block.sources, ['wikipedia.org'])
  })
})

test.group('busca: cliente Tavily', () => {
  const hitsBody = {
    results: [
      { title: 'Cama', url: 'https://www.minecraft.wiki/cama', content: '<p>Receita de cama</p>', score: 0.9 },
      { title: 'Outra', url: 'https://exemplo.com/x', content: 'texto', score: 0.5 },
    ],
  }

  test('envia POST com chave no cabeçalho e lê o campo content', async ({ assert }) => {
    let seenUrl = ''
    let seenInit: RequestInit | undefined
    const fakeFetch = (async (url: string | URL | Request, init?: RequestInit) => {
      seenUrl = String(url)
      seenInit = init
      return new Response(JSON.stringify(hitsBody), { status: 200 })
    }) as unknown as typeof fetch

    const hits = await searchWeb('cama', { apiKey: 'tvly-teste', fetchImpl: fakeFetch })
    assert.equal(seenUrl, TAVILY_URL)
    assert.equal(seenInit?.method, 'POST')
    assert.equal((seenInit?.headers as Record<string, string>).Authorization, 'Bearer tvly-teste')
    const sent = JSON.parse(String(seenInit?.body))
    assert.equal(sent.query, 'cama')
    assert.equal(sent.max_results, 3)
    assert.deepEqual(
      hits.map((h) => h.snippet),
      ['Receita de cama', 'texto'],
    )
  })

  test('HTTP de erro vira SearchError sem expor a chave', async ({ assert }) => {
    const fakeFetch = (async () => new Response('{"error":"bad"}', { status: 401 })) as unknown as typeof fetch
    try {
      await searchWeb('cama', { apiKey: 'tvly-segredo-123', fetchImpl: fakeFetch })
      assert.fail('deveria lançar')
    } catch (error) {
      assert.instanceOf(error, SearchError)
      assert.notInclude((error as Error).message, 'tvly-segredo-123')
      assert.include((error as Error).message, '401')
    }
  })

  test('falha de rede vira SearchError', async ({ assert }) => {
    const fakeFetch = (async () => {
      throw new TypeError('fetch failed')
    }) as unknown as typeof fetch
    await assert.rejects(() => searchWeb('cama', { apiKey: 'tvly-x', fetchImpl: fakeFetch }), 'Falha de rede na busca.')
  })

  test('resposta sem lista de resultados devolve vazio', async ({ assert }) => {
    const fakeFetch = (async () => new Response('{}', { status: 200 })) as unknown as typeof fetch
    assert.deepEqual(await searchWeb('cama', { apiKey: 'tvly-x', fetchImpl: fakeFetch }), [])
  })
})
