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
  disabled: 'Desligado',
  too_long: 'Longa',
  cooldown: 'Cooldown',
  daily_limit: 'Limite',
  budget: 'Orçamento',
  filter: 'Filtro',
  rcon_error: 'Falha chat',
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
  if (!status) return <p className="muted">Carregando…</p>

  const spent = status.budget.spentTodayUsd
  const okAnswers = Math.max(status.today.total - status.today.errors, 0)
  const total = status.today.total
  const okPct = total > 0 ? Math.round((okAnswers / total) * 100) : 0
  const blocks = Object.entries(status.blockedToday).sort((a, b) => b[1] - a[1])
  const maxBlock = Math.max(1, ...blocks.map(([, n]) => n))
  const commandsTotal = status.commandsToday.reduce((sum, c) => sum + c.total, 0)

  return (
    <section className="dash">
      <div className="kpis">
        <div className="card kpi tone-blue">
          <span className="label">Perguntas hoje</span>
          <span className="value">{total}</span>
          <span className="badge">limite {status.dailyLimit}</span>
        </div>
        <div className="card kpi tone-green">
          <span className="label">Pesquisas hoje</span>
          <span className="value">{status.searchToday.total}</span>
          <span className="badge">
            {status.searchToday.dailyLimit > 0 ? `de ${status.searchToday.dailyLimit}` : 'sem limite próprio'}
          </span>
        </div>
        <div className="card kpi tone-orange">
          <span className="label">Gasto estimado</span>
          <span className="value">US$ {spent.toFixed(4)}</span>
          <span className="badge">teto US$ {status.budget.dailyCapUsd.toFixed(4)}</span>
        </div>
        <div className="card kpi tone-violet">
          <span className="label">Acertos do cache</span>
          <span className="value">{status.cache.hitsToday}</span>
          <span className="badge">{status.cache.entries} guardadas</span>
        </div>
      </div>

      <div className="dash-row" style={{ marginTop: 16 }}>
        <div className="card">
          <div className="card-head">
            <div>
              <h3 style={{ margin: 0 }}>Bloqueios de hoje</h3>
              <div className="sub">Mensagens que o bot não respondeu pela IA</div>
            </div>
          </div>
          {blocks.length === 0 ? (
            <p className="muted">Nenhum bloqueio hoje.</p>
          ) : (
            <div className="bars">
              {blocks.map(([type, n]) => (
                <div key={type} className="bar-col">
                  <span className="n">{n}</span>
                  <div className="bar-track">
                    <div className="bar-fill" style={{ height: `${(n / maxBlock) * 100}%` }} />
                  </div>
                  <span className="lbl">{BLOCK_LABELS[type] ?? type}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card">
          <div className="card-head">
            <div>
              <h3 style={{ margin: 0 }}>Respostas de hoje</h3>
              <div className="sub">Respondidas com sucesso e com erro</div>
            </div>
          </div>
          <div className="donut-wrap">
            <div
              className="donut"
              style={{
                background:
                  total > 0
                    ? `conic-gradient(var(--primary) 0 ${okPct}%, var(--danger) ${okPct}% 100%)`
                    : '#e2e8f0',
              }}
            >
              <div className="donut-center">
                <strong>{total}</strong>
                <span>perguntas</span>
              </div>
            </div>
            <div className="legend">
              <div className="legend-row">
                <span className="dot" style={{ background: 'var(--primary)' }} />
                Respondidas <span className="val">{okAnswers}</span>
              </div>
              <div className="legend-row">
                <span className="dot" style={{ background: 'var(--danger)' }} />
                Com erro <span className="val">{status.today.errors}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <div className="card-head">
          <div>
            <h3 style={{ margin: 0 }}>Resumo do bot</h3>
            <div className="sub">Comandos, ações, pesquisa e a chave da IA</div>
          </div>
          <button type="button" className="secondary" onClick={clearCache}>
            Limpar cache
          </button>
        </div>
        <div className="list">
          <div className="list-row tone-blue">
            <div className="list-ico">
              <span>⌘</span>
            </div>
            <div>
              <div className="t">Comandos sem IA</div>
              <div className="s">
                {status.commandsToday.map((c) => `${c.name} ${c.total}`).join(' · ')} · digite @{status.botTrigger}
              </div>
            </div>
            <div className="v">{commandsTotal}</div>
          </div>
          <div className="list-row tone-orange">
            <div className="list-ico">
              <span>⚡</span>
            </div>
            <div>
              <div className="t">Troca de dificuldade pelo chat</div>
              <div className="s">
                {status.difficultyByChat ? 'Ligada' : 'Desligada'} · recusadas {status.actionsToday.denied} · expiradas{' '}
                {status.actionsToday.expired}
              </div>
            </div>
            <div className="v">{status.actionsToday.applied} aplicadas</div>
          </div>
          <div className="list-row tone-green">
            <div className="list-ico">
              <span>🔎</span>
            </div>
            <div>
              <div className="t">Pesquisa na internet</div>
              <div className="s">
                {status.searchEnabled ? 'Ligada' : 'Desligada'} · falhas {status.searchToday.errors}
              </div>
            </div>
            <div className="v">{status.searchToday.total} hoje</div>
          </div>
          <div className="list-row tone-violet">
            <div className="list-ico">
              <span>🔑</span>
            </div>
            <div>
              <div className="t">Chave e modelo</div>
              <div className="s">
                {status.provider} · {status.model}
              </div>
            </div>
            <div className="v">{status.keyConfigured ? 'Configurada' : 'Falta'}</div>
          </div>
        </div>
        <p className="muted" style={{ marginTop: 16 }}>
          Cache: {status.cache.entries} guardadas, validade {status.cache.ttlHours} h, economia estimada US${' '}
          {status.cache.savedTodayUsd.toFixed(4)} hoje.
          {!status.budget.pricesConfigured && ' Preços não configurados: o gasto aparece como zero.'}
        </p>
      </div>
    </section>
  )
}
