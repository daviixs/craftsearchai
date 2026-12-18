import { useEffect, useState } from 'react'
import { api, ApiError } from '../api'

interface Doc {
  file: string
  title?: string
  ok: boolean
  reason?: string
  chunks: number
}

interface KnowledgeState {
  directory: string
  lastLoadedAt: string | null
  chunks: number
  docs: Doc[]
}

export default function KnowledgePage() {
  const [state, setState] = useState<KnowledgeState | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    api<KnowledgeState>('/knowledge')
      .then(setState)
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Erro ao carregar a base.'))
  }, [])

  async function reload() {
    setBusy(true)
    setError(null)
    try {
      setState(await api<KnowledgeState>('/knowledge/reload', { method: 'POST' }))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Não foi possível recarregar.')
    } finally {
      setBusy(false)
    }
  }

  if (!state) return error ? <p className="error">{error}</p> : <p>Carregando…</p>

  return (
    <section>
      <h2>Base de conhecimento</h2>
      <p className="muted">
        Arquivos `.md` lidos da pasta do servidor. A pasta não faz parte do repositório.
      </p>

      <div className="card form">
        <div className="row">
          <span className="muted">Pasta:</span>
          <code>{state.directory}</code>
        </div>
        <div className="row">
          <span>{state.chunks} trecho(s)</span>
          <span className="muted">
            · última leitura:{' '}
            {state.lastLoadedAt ? new Date(state.lastLoadedAt).toLocaleString('pt-BR') : 'nunca'}
          </span>
        </div>
        {error && <p className="error">{error}</p>}
        <div className="row">
          <button disabled={busy} onClick={reload}>
            {busy ? 'Recarregando…' : 'Recarregar base'}
          </button>
        </div>
      </div>

      <table>
        <thead>
          <tr>
            <th>Arquivo</th>
            <th>Título</th>
            <th>Trechos</th>
            <th>Situação</th>
          </tr>
        </thead>
        <tbody>
          {state.docs.map((d) => (
            <tr key={d.file}>
              <td>{d.file}</td>
              <td>{d.title ?? '—'}</td>
              <td>{d.chunks}</td>
              <td>{d.ok ? 'ok' : <span className="error">{d.reason}</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}
