import { test } from '@japa/runner'
import { mkdtemp, writeFile, appendFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { FileSource } from '#services/chat/source'

async function collect(source: FileSource, count: number, after?: () => Promise<void>) {
  const controller = new AbortController()
  const out: string[] = []
  const reading = (async () => {
    for await (const line of source.lines(controller.signal)) {
      out.push(line)
      if (out.length === count) break
    }
  })()
  if (after) await after()
  await reading
  controller.abort()
  return out
}

test.group('chat: fonte de arquivo (porta do tail.py)', () => {
  test('lê linhas novas e pula as antigas', async ({ assert }) => {
    const dir = await mkdtemp(path.join(tmpdir(), 'tail-'))
    const file = path.join(dir, 'latest.log')
    await writeFile(file, 'linha antiga\n')
    const out = await collect(new FileSource(file, 20), 2, async () => {
      await new Promise((r) => setTimeout(r, 100))
      await appendFile(file, 'nova 1\nnova 2\n')
    })
    assert.deepEqual(out, ['nova 1', 'nova 2'])
  })

  test('reabre do início quando o arquivo é recriado menor', async ({ assert }) => {
    const dir = await mkdtemp(path.join(tmpdir(), 'tail-'))
    const file = path.join(dir, 'latest.log')
    await writeFile(file, 'antiga\n')
    const out = await collect(new FileSource(file, 20), 2, async () => {
      await new Promise((r) => setTimeout(r, 100))
      await appendFile(file, 'antes\n')
      await new Promise((r) => setTimeout(r, 150))
      await writeFile(file, 'depois\n')
    })
    assert.deepEqual(out, ['antes', 'depois'])
  })

  test('linha parcial só sai quando termina', async ({ assert }) => {
    const dir = await mkdtemp(path.join(tmpdir(), 'tail-'))
    const file = path.join(dir, 'latest.log')
    await writeFile(file, '')
    const out = await collect(new FileSource(file, 20), 1, async () => {
      await new Promise((r) => setTimeout(r, 100))
      await appendFile(file, 'parci')
      await new Promise((r) => setTimeout(r, 100))
      await appendFile(file, 'al\n')
    })
    assert.deepEqual(out, ['parcial'])
  })
})
