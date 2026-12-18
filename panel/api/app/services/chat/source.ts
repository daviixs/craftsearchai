import { spawn } from 'node:child_process'
import { open, stat } from 'node:fs/promises'
import readline from 'node:readline'

/** Fonte de linhas do log. Só lê; nunca escreve. */
export interface LineSource {
  lines(signal: AbortSignal): AsyncIterable<string>
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * Acompanha um arquivo como `tail -F`: começa do fim, reabre do início
 * quando o arquivo é trocado (novo inode) ou truncado (ficou menor).
 */
export class FileSource implements LineSource {
  constructor(
    private path: string,
    private pollMs = 500,
  ) {}

  async *lines(signal: AbortSignal): AsyncIterable<string> {
    let pos: number | null = null
    let ino: number | null = null
    let partial = ''
    let first = true

    while (!signal.aborted) {
      let st
      try {
        st = await stat(this.path)
      } catch {
        pos = null
        await sleep(this.pollMs)
        continue
      }

      if (pos === null || st.ino !== ino || st.size < pos) {
        // Primeira abertura começa do fim; reinícios começam do início.
        pos = first ? st.size : 0
        ino = st.ino
        partial = ''
        first = false
      }

      if (st.size <= pos) {
        await sleep(this.pollMs)
        continue
      }

      const handle = await open(this.path, 'r')
      try {
        const length = st.size - pos
        const buffer = Buffer.alloc(length)
        await handle.read(buffer, 0, length, pos)
        pos = st.size
        const chunks = (partial + buffer.toString('utf8')).split('\n')
        partial = chunks.pop() ?? ''
        for (const line of chunks) yield line.replace(/\r$/, '')
      } finally {
        await handle.close()
      }
    }
  }
}

/**
 * Lê o log do VPS com `ssh <host> tail -n 0 -F <arquivo>`.
 * Argumentos fixos, sem shell. O caminho remoto é validado antes.
 */
export class SshSource implements LineSource {
  constructor(
    private host: string,
    private remoteFile: string,
    private command = 'ssh',
    private leadingArgs: string[] = [],
  ) {
    if (!/^[\w./-]+$/.test(remoteFile)) {
      throw new Error('Caminho remoto do log contém caractere não permitido.')
    }
  }

  async *lines(signal: AbortSignal): AsyncIterable<string> {
    const args = [
      ...this.leadingArgs,
      '-o',
      'BatchMode=yes',
      '-o',
      'ServerAliveInterval=30',
      this.host,
      `tail -n 0 -F ${this.remoteFile}`,
    ]
    const child = spawn(this.command, args, { stdio: ['ignore', 'pipe', 'pipe'] })
    const onAbort = () => child.kill()
    signal.addEventListener('abort', onAbort, { once: true })

    try {
      const rl = readline.createInterface({ input: child.stdout })
      for await (const line of rl) yield line
      throw new Error('Conexão com o log foi encerrada.')
    } finally {
      signal.removeEventListener('abort', onAbort)
      child.kill()
    }
  }
}
