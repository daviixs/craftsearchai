import { useEffect, useState, type FormEvent } from 'react'
import { api, ApiError } from '../api'

interface Entry {
  id: number
  source: string
  player: string | null
  question: string
  answer: string | null
  model: string
  status: 'ok' | 'error'
  error: string | null
  context: string | null
  inputTokens: number | null
  outputTokens: number | null
  createdAt: string
}

interface Page {
  meta: { currentPage: number; lastPage: number; total: number }
  data: Entry[]
}

export default function HistoryPage() {
  const [question, setQuestion] = useState('')
  const [asking, setAsking] = useState(false)
  const [page, setPage] = useState<Page | null>(null)
  const [pageNumber, setPageNumber] = useState(1)
  const [error, setError] = useState<string | null>(null)

  function load(p: number) {
    api<Page>(`/responses?page=${p}&limit=20`)
      .then((data) => {
        setPage(data)
        setPageNumber(p)
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Erro ao carregar.'))
  }

  useEffect(() => {
    load(1)
  }, [])

  async function sandbox(e: FormEvent) {
    e.preventDefault()
    setAsking(true)
    setError(null)
    try {
      await api<Entry>('/sandbox', { method: 'POST', body: JSON.stringify({ question }) })
      setQuestion('')
      load(1)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Não foi possível perguntar.')
    } finally {
      setAsking(false)
    }
  }

  return (
    <section>
      <h2>Respostas</h2>

      <form className="card form" onSubmit={sandbox}>
        <label>
          Testar uma pergunta (não vai para o chat do servidor)
          <input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            maxLength={300}
            placeholder="Ex.: qual é a diferença entre Fácil e Normal?"
          />
        </label>
        <div className="row">
          <button type="submit" disabled={asking || !question.trim()}>
            {asking ? 'Perguntando…' : 'Perguntar'}
          </button>
        </div>
      </form>

      {error && <p className="error">{error}</p>}

      {!page ? (
        <p>Carregando…</p>
      ) : (
        <>
          <p className="muted">{page.meta.total} registro(s)</p>
          <table>
            <thead>
              <tr>
                <th>Quando</th>
                <th>Origem</th>
                <th>Jogador</th>
                <th>Pergunta</th>
                <th>Resposta</th>
                <th>Modelo</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {page.data.map((r) => (
                <tr key={r.id}>
                  <td>{new Date(r.createdAt).toLocaleString('pt-BR')}</td>
                  <td>{r.source}</td>
                  <td>{r.player ?? '—'}</td>
                  <td>{r.question}</td>
                  <td>
                    {r.status === 'ok' ? r.answer : <span className="error">{r.error}</span>}
                    {r.context && <div className="muted">Fonte: {r.context}</div>}
                  </td>
                  <td>{r.model}</td>
                  <td>{r.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="row">
            <button
              className="secondary"
              disabled={pageNumber <= 1}
              onClick={() => load(pageNumber - 1)}
            >
              Anterior
            </button>
            <span>
              Página {page.meta.currentPage} de {Math.max(1, page.meta.lastPage)}
            </span>
            <button
              className="secondary"
              disabled={pageNumber >= page.meta.lastPage}
              onClick={() => load(pageNumber + 1)}
            >
              Próxima
            </button>
          </div>
        </>
      )}
    </section>
  )
}
