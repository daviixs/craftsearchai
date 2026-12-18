import { useEffect, useState } from 'react'
import { api, ApiError } from '../api'

type Provider = 'openrouter' | 'anthropic' | 'custom'

interface Settings {
  provider: Provider
  baseUrl: string | null
  model: string
  apiKeyHint: string | null
  systemPrompt: string
  defaultSystemPrompt: string
  maxTokens: number
  cooldownSeconds: number
  dailyLimit: number
}

interface Answer {
  status: 'ok' | 'error'
  answer: string | null
  error: string | null
}

const PRESETS: { label: string; text: string }[] = [
  {
    label: 'Curto e direto',
    text: 'Você é o assistente do servidor de Minecraft. Responda em português, em no máximo 2 frases curtas, sem markdown.',
  },
  {
    label: 'Amigável',
    text: 'Você é o assistente simpático do servidor de Minecraft dos jogadores. Responda em português, com tom leve, em até 2 frases e sem markdown. Se a pergunta não for sobre o jogo ou o servidor, diga gentilmente que você só ajuda com isso.',
  },
  {
    label: 'Ajuda de jogo',
    text: 'Você ajuda jogadores de Minecraft com receitas, mecânicas e dúvidas do jogo. Responda em português, em até 3 frases e sem markdown. Se não tiver certeza, diga isso claramente.',
  },
]

const MIN = 10
const MAX = 2000

export default function PromptPage() {
  const [settings, setSettings] = useState<Settings | null>(null)
  const [draft, setDraft] = useState('')
  const [question, setQuestion] = useState('')
  const [preview, setPreview] = useState<Answer | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    api<Settings>('/settings')
      .then((s) => {
        setSettings(s)
        setDraft(s.systemPrompt)
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Erro ao carregar.'))
  }, [])

  if (!settings) return error ? <p className="error">{error}</p> : <p>Carregando…</p>

  const dirty = draft !== settings.systemPrompt
  const valid = draft.trim().length >= MIN && draft.length <= MAX

  async function save() {
    if (!settings) return
    setBusy(true)
    setMessage(null)
    setError(null)
    try {
      const saved = await api<Settings>('/settings', {
        method: 'PUT',
        body: JSON.stringify({
          provider: settings.provider,
          baseUrl: settings.provider === 'custom' ? settings.baseUrl : null,
          model: settings.model,
          apiKey: null,
          systemPrompt: draft.trim(),
          maxTokens: settings.maxTokens,
          cooldownSeconds: settings.cooldownSeconds,
          dailyLimit: settings.dailyLimit,
        }),
      })
      setSettings(saved)
      setDraft(saved.systemPrompt)
      setMessage('Prompt salvo. Vale para as próximas perguntas.')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Não foi possível salvar.')
    } finally {
      setBusy(false)
    }
  }

  async function runPreview() {
    setBusy(true)
    setPreview(null)
    try {
      const row = await api<Answer>('/sandbox', {
        method: 'POST',
        body: JSON.stringify({ question, systemPrompt: draft.trim() }),
      })
      setPreview(row)
    } catch (err) {
      setPreview({
        status: 'error',
        answer: null,
        error: err instanceof ApiError ? err.message : 'Não foi possível testar.',
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <section>
      <h2>Prompt da IA</h2>
      <p className="muted">
        Define como a IA responde no chat: tom, tamanho e regras. Você pode testar o texto antes de
        salvar. Cada teste aparece na aba Respostas.
      </p>

      <div className="card form">
        <div className="row">
          <span className="muted">Modelos prontos:</span>
          {PRESETS.map((p) => (
            <button key={p.label} className="secondary" onClick={() => setDraft(p.text)}>
              {p.label}
            </button>
          ))}
        </div>

        <label>
          Instrução para a IA
          <textarea
            rows={8}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            maxLength={MAX}
          />
        </label>
        <div className="row">
          <span className={valid ? 'muted' : 'error'}>
            {draft.length}/{MAX} caracteres{!valid && ` (mínimo ${MIN})`}
          </span>
          {dirty && <span className="muted">· alterações não salvas</span>}
        </div>

        {message && <p className="ok">{message}</p>}
        {error && <p className="error">{error}</p>}

        <div className="row">
          <button disabled={busy || !dirty || !valid} onClick={save}>
            Salvar prompt
          </button>
          <button
            className="secondary"
            disabled={busy}
            onClick={() => setDraft(settings.defaultSystemPrompt)}
          >
            Restaurar padrão
          </button>
          <button className="secondary" disabled={busy || !dirty} onClick={() => setDraft(settings.systemPrompt)}>
            Descartar alterações
          </button>
        </div>
      </div>

      <div className="card form" style={{ marginTop: 16 }}>
        <h2>Testar este prompt</h2>
        <label>
          Pergunta de teste
          <input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            maxLength={300}
            placeholder="Ex.: como faço uma mesa de trabalho?"
          />
        </label>
        <div className="row">
          <button disabled={busy || !question.trim() || !valid} onClick={runPreview}>
            {busy ? 'Testando…' : 'Ver resposta'}
          </button>
        </div>
        {preview && (
          <div className={preview.status === 'ok' ? 'ok' : 'error'}>
            {preview.status === 'ok' ? preview.answer : `Falhou: ${preview.error}`}
          </div>
        )}
      </div>
    </section>
  )
}
