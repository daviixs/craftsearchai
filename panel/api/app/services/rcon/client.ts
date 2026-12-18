import net from 'node:net'

const TYPE_RESPONSE = 0
const TYPE_EXEC = 2
const TYPE_AUTH = 3
const MAX_PACKET = 16 * 1024

/** Erro com texto seguro para mostrar. Nunca inclui a senha. */
export class RconError extends Error {}

export interface RconPacket {
  id: number
  type: number
  body: string
}

export function encodePacket(id: number, type: number, body: string): Buffer {
  const payload = Buffer.from(body, 'utf8')
  const length = 4 + 4 + payload.length + 2
  const buffer = Buffer.alloc(4 + length)
  buffer.writeInt32LE(length, 0)
  buffer.writeInt32LE(id, 4)
  buffer.writeInt32LE(type, 8)
  payload.copy(buffer, 12)
  buffer.writeUInt8(0, 12 + payload.length)
  buffer.writeUInt8(0, 13 + payload.length)
  return buffer
}

/** Separa pacotes completos do buffer. O resto fica para a próxima leitura. */
export function decodePackets(buffer: Buffer): { packets: RconPacket[]; rest: Buffer<ArrayBufferLike> } {
  const packets: RconPacket[] = []
  let rest: Buffer<ArrayBufferLike> = buffer

  while (rest.length >= 4) {
    const length = rest.readInt32LE(0)
    if (length < 10 || length > MAX_PACKET) {
      throw new RconError('Resposta inválida do servidor.')
    }
    if (rest.length < 4 + length) break

    packets.push({
      id: rest.readInt32LE(4),
      type: rest.readInt32LE(8),
      body: rest.subarray(12, 4 + length - 2).toString('utf8'),
    })
    rest = rest.subarray(4 + length)
  }

  return { packets, rest }
}

export interface RconRequest {
  host: string
  port: number
  password: string
  command: string
  timeoutMs?: number
}

/** Abre uma conexão, autentica, envia um comando e devolve a resposta. */
export function rconExec(request: RconRequest): Promise<string> {
  const timeoutMs = request.timeoutMs ?? 5000

  return new Promise<string>((resolve, reject) => {
    const socket = net.createConnection({ host: request.host, port: request.port })
    let buffer: Buffer<ArrayBufferLike> = Buffer.alloc(0)
    let authenticated = false
    let settled = false

    const finish = (error: Error | null, body?: string) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      socket.destroy()
      if (error) reject(error)
      else resolve(body ?? '')
    }

    const timer = setTimeout(
      () => finish(new RconError('Tempo esgotado ao falar com o servidor.')),
      timeoutMs,
    )

    socket.on('connect', () => {
      socket.write(encodePacket(1, TYPE_AUTH, request.password))
    })

    socket.on('data', (chunk: Buffer) => {
      buffer = Buffer.concat([buffer, chunk])
      let decoded: ReturnType<typeof decodePackets>
      try {
        decoded = decodePackets(buffer)
      } catch (error) {
        finish(error instanceof RconError ? error : new RconError('Resposta inválida do servidor.'))
        return
      }
      buffer = decoded.rest

      for (const packet of decoded.packets) {
        if (!authenticated) {
          if (packet.type !== TYPE_EXEC) continue
          if (packet.id === -1) {
            finish(new RconError('Senha RCON recusada.'))
            return
          }
          if (packet.id === 1) {
            authenticated = true
            socket.write(encodePacket(2, TYPE_EXEC, request.command))
          }
          continue
        }

        if (packet.id === 2 && packet.type === TYPE_RESPONSE) {
          finish(null, packet.body)
          return
        }
      }
    })

    socket.on('error', () => finish(new RconError('Não foi possível conectar ao servidor.')))
    socket.on('close', () => finish(new RconError('Conexão fechada pelo servidor.')))
  })
}
