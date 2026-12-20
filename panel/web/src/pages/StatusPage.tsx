import { useEffect, useState } from 'react'
import { api, ApiError } from '../api'

interface Status {
  botEnabled: boolean
  botTrigger: string
  blockedToday: Record<string, number>
  commandsToday: { name: string; total: number }[]
  actionsToday: { applied: number; denied: number; expired: number }
  difficultyByChat: boolean
  searchEnabled: boolean
  searchToday: { total: number; errors: number; dailyLimit: number }
  cache: { entries: number; hitsToday: number; ttlHours: number; savedTodayUsd: number }
  budget: { spentTodayUsd: number; dailyCapUsd: number; pricesConfigured: boolean }
  provider: string
  model: string
  keyConfigured: boolean
  dailyLimit: number
  today: { total: number; errors: number }
  serverTime: string
}

const BLOCK_LABELS: Record<string, string> = {
  disabled: 'Bot desligado',
  too_long: 'Pergunta longa',
  cooldown: 'Cooldown',
  daily_limit: 'Limite diário',
  budget: 'Orçamento',
  filter: 'Filtro de saída',
  rcon_error: 'Falha ao enviar ao chat',
}

export default function StatusPage() {
  const [status, setStatus] = useState<Status | null>(null)
  const [error, setError] = useState<string | null>(null)

  function load() {
    api<Status>('/status')
      .then(setStatus)
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Erro ao carregar status.'))
  }

  useEffect(load, [])

  async function clearCache() {
    if (!confirm('Apagar todas as respostas guardadas? A próxima pergunta igual chama a IA de novo.')) return
    try {
      await api<{ removed: number }>('/cache/clear', { method: 'POST' })
      load()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Não foi possível limpar o cache.')
    }
  }

  if (error) return <p className="error">{error}</p>
  if (!status) return <p>Carregando…</p>

  return (
    <section>
      <h2>Status</h2>
      <div className="grid">
        <div className="card">
          <span>Provedor</span>
          <strong>{status.provider}</strong>
        </div>
        <div className="card">
          <span>Modelo</span>
          <strong>{status.model}</strong>
        </div>
        <div className="card">
          <span>Chave</span>
          <strong>{status.keyConfigured ? 'Configurada' : 'Não configurada'}</strong>
        </div>
        <div className="card">
          <span>Perguntas hoje</span>
          <strong>
            {status.today.total} / {status.dailyLimit}
          </strong>
        </div>
        <div className="card">
          <span>Erros hoje</span>
          <strong>{status.today.errors}</strong>
        </div>
        <div className="card">
          <span>Bot no chat</span>
          <strong>{status.botEnabled ? 'Ligado' : 'Desligado'}</strong>
        </div>
        <div className="card">
          <span>Cache de respostas</span>
          <strong>
            {status.cache.entries} guardadas · {status.cache.hitsToday} acertos hoje
          </strong>
          <small className="muted">
            Validade: {status.cache.ttlHours} h · economia estimada: US$ {status.cache.savedTodayUsd.toFixed(4)}
          </small>
          <button type="button" onClick={clearCache}>
            Limpar cache
          </button>
        </div>
        <div className="card">
          <span>Gasto de hoje (estimado)</span>
          <strong>
            US$ {status.budget.spentTodayUsd.toFixed(4)} / {status.budget.dailyCapUsd.toFixed(4)}
          </strong>
          {!status.budget.pricesConfigured && <small className="muted">Preços não configurados</small>}
        </div>
      </div>

      <h3>Comandos do bot (sem IA)</h3>
      <p className="muted">
        Respondidos direto pelo servidor, sem gastar orçamento. Jogadores digitam @{status.botTrigger} seguido do comando.
      </p>
      <table>
        <tbody>
          {status.commandsToday.map((c) => (
            <tr key={c.name}>
              <td>{c.name}</td>
              <td>{c.total} hoje</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h3>Troca de dificuldade pelo chat</h3>
      <p className="muted">
        {status.difficultyByChat ? 'Ligada no painel.' : 'Desligada no painel: todo pedido é recusado.'}
      </p>
      <table>
        <tbody>
          <tr>
            <td>Aplicadas hoje</td>
            <td>{status.actionsToday.applied}</td>
          </tr>
          <tr>
            <td>Recusadas hoje</td>
            <td>{status.actionsToday.denied}</td>
          </tr>
          <tr>
            <td>Confirmação expirada</td>
            <td>{status.actionsToday.expired}</td>
          </tr>
        </tbody>
      </table>

      <h3>Pesquisa na internet</h3>
      <p className="muted">{status.searchEnabled ? 'Ligada no painel.' : 'Desligada no painel.'}</p>
      <table>
        <tbody>
          <tr>
            <td>Pesquisas hoje</td>
            <td>
              {status.searchToday.total}
              {status.searchToday.dailyLimit > 0 ? ` de ${status.searchToday.dailyLimit}` : ''}
            </td>
          </tr>
          <tr>
            <td>Falhas hoje</td>
            <td>{status.searchToday.errors}</td>
          </tr>
        </tbody>
      </table>

      <h3>Bloqueios de hoje</h3>
      {Object.keys(status.blockedToday).length === 0 ? (
        <p className="muted">Nenhum bloqueio.</p>
      ) : (
        <table>
          <tbody>
            {Object.entries(status.blockedToday).map(([type, total]) => (
              <tr key={type}>
                <td>{BLOCK_LABELS[type] ?? type}</td>
                <td>{total}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}
