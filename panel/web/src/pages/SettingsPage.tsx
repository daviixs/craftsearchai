import { useEffect, useState, type FormEvent } from 'react'
import { api, ApiError } from '../api'

type Provider = 'openrouter' | 'anthropic' | 'deepseek' | 'custom'

interface Settings {
  provider: Provider
  baseUrl: string | null
  model: string
  apiKeyHint: string | null
  systemPrompt: string
  maxTokens: number
  cooldownSeconds: number
  dailyLimit: number
  cacheTtlHours: number
  botEnabled: boolean
  botTrigger: string
  difficultyByChat: boolean
  difficultyPlayers: string
  searchEnabled: boolean
  searchDailyLimit: number
}

interface FreeModel {
  id: string
  name: string
}

interface TestResult {
  ok: boolean
  model: string
  reply: string | null
  error?: string
}

const DEFAULT_MODEL: Record<Provider, string> = {
  openrouter: 'openrouter/free',
  anthropic: 'claude-haiku-5-5',
  deepseek: 'deepseek-chat',
  custom: '',
}

export default function SettingsPage() {
  const [form, setForm] = useState<Settings | null>(null)
  const [newKey, setNewKey] = useState('')
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [test, setTest] = useState<TestResult | null>(null)
  const [busy, setBusy] = useState(false)
  const [freeModels, setFreeModels] = useState<FreeModel[]>([])

  useEffect(() => {
    api<Settings>('/settings')
      .then(setForm)
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Erro ao carregar.'))
    api<{ models: FreeModel[] }>('/models')
      .then((data) => setFreeModels(data.models))
      .catch(() => setFreeModels([]))
  }, [])

  if (!form) return error ? <p className="error">{error}</p> : <p>Carregando…</p>

  function update<K extends keyof Settings>(key: K, value: Settings[K]) {
    setForm((prev) => (prev ? { ...prev, [key]: value } : prev))
  }

  function changeProvider(provider: Provider) {
    setForm((prev) =>
      prev
        ? {
            ...prev,
            provider,
            model: DEFAULT_MODEL[provider] || prev.model,
            baseUrl: provider === 'custom' ? prev.baseUrl : null,
          }
        : prev,
    )
  }

  async function save(e: FormEvent) {
    e.preventDefault()
    if (!form) return
    setBusy(true)
    setMessage(null)
    setError(null)
    try {
      const saved = await api<Settings>('/settings', {
        method: 'PUT',
        body: JSON.stringify({
          provider: form.provider,
          baseUrl: form.provider === 'custom' ? form.baseUrl : null,
          model: form.model,
          apiKey: newKey || null,
          systemPrompt: form.systemPrompt,
          maxTokens: form.maxTokens,
          cooldownSeconds: form.cooldownSeconds,
          dailyLimit: form.dailyLimit,
          cacheTtlHours: form.cacheTtlHours,
          botEnabled: form.botEnabled,
          botTrigger: form.botTrigger,
          difficultyByChat: form.difficultyByChat,
          // Nicks sem espaço, separados por vírgula. Vazio = ninguém.
          difficultyPlayers: form.difficultyPlayers
            .split(',')
            .map((name) => name.trim())
            .filter(Boolean)
            .join(','),
          searchEnabled: form.searchEnabled,
          searchDailyLimit: form.searchDailyLimit,
        }),
      })
      setForm(saved)
      setNewKey('')
      setMessage('Configuração salva.')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Não foi possível salvar.')
    } finally {
      setBusy(false)
    }
  }

  async function runTest() {
    setBusy(true)
    setTest(null)
    try {
      setTest(await api<TestResult>('/settings/test', { method: 'POST' }))
    } catch (err) {
      setTest({ ok: false, model: form!.model, reply: null, error: (err as Error).message })
    } finally {
      setBusy(false)
    }
  }

  return (
    <section>
      <h2>Configuração de IA</h2>
      <form className="card form" onSubmit={save}>
        <label>
          Provedor
          <select
            value={form.provider}
            onChange={(e) => changeProvider(e.target.value as Provider)}
          >
            <option value="openrouter">OpenRouter</option>
            <option value="anthropic">Anthropic (direto)</option>
            <option value="deepseek">DeepSeek (direto)</option>
            <option value="custom">Endpoint personalizado (OpenAI-compatível)</option>
          </select>
        </label>

        {form.provider === 'custom' && (
          <label>
            Endereço do endpoint
            <input
              value={form.baseUrl ?? ''}
              onChange={(e) => update('baseUrl', e.target.value)}
              placeholder="https://exemplo.com/v1"
            />
          </label>
        )}

        <label>
          Modelo
          {form.provider === 'openrouter' && freeModels.length > 0 ? (
            <select value={form.model} onChange={(e) => update('model', e.target.value)} required>
              {!freeModels.some((m) => m.id === form.model) && (
                <option value={form.model}>{form.model} (salvo)</option>
              )}
              {freeModels.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.id === 'openrouter/free'
                    ? 'Roteador: melhor modelo gratuito disponível (openrouter/free)'
                    : `${m.name} (${m.id})`}
                </option>
              ))}
            </select>
          ) : (
            <input value={form.model} onChange={(e) => update('model', e.target.value)} required />
          )}
          {form.provider === 'openrouter' && (
            <small className="muted">
              Só modelos gratuitos com suporte a ferramentas. Se o escolhido falhar, o bot tenta os modelos de reserva.
            </small>
          )}
          {form.provider === 'deepseek' && (
            <small className="muted">Use deepseek-chat (padrão) ou deepseek-reasoner. A chave do DeepSeek vai no campo "Chave da API".</small>
          )}
        </label>

        <label className="check">
          <input
            type="checkbox"
            checked={form.botEnabled}
            onChange={(e) => update('botEnabled', e.target.checked)}
          />
          Bot respondendo no chat
        </label>

        <label>
          Palavra do gatilho no chat
          <div className="row">
            <span className="muted">@</span>
            <input
              type="text"
              value={form.botTrigger}
              maxLength={16}
              pattern="[A-Za-z0-9_]{2,16}"
              onChange={(e) => update('botTrigger', e.target.value.trim())}
            />
          </div>
          <small className="muted">
            Os jogadores escrevem @{form.botTrigger || 'claude'} seguido da pergunta. Use só letras, números e _ (2 a 16 caracteres).
          </small>
        </label>

        <label className="check">
          <input
            type="checkbox"
            checked={form.difficultyByChat}
            onChange={(e) => update('difficultyByChat', e.target.checked)}
          />
          Permitir trocar a dificuldade pelo chat
        </label>
        <small className="muted">
          Ação que muda o servidor ao vivo. O jogador digita @{form.botTrigger || 'claude'} dificuldade facil|normal|dificil|pacifico
          e depois @{form.botTrigger || 'claude'} confirmar em 30 s. Desligado, o bot recusa todos os pedidos.
        </small>

        <label>
          Jogadores autorizados
          <input
            type="text"
            value={form.difficultyPlayers}
            placeholder="nick1,nick2"
            onChange={(e) => update('difficultyPlayers', e.target.value)}
          />
          <small className="muted">
            Nicks exatos do Minecraft, separados por vírgula (3 a 16 letras, números ou _). Vazio = ninguém pode usar.
          </small>
        </label>

        <label className="check">
          <input
            type="checkbox"
            checked={form.searchEnabled}
            onChange={(e) => update('searchEnabled', e.target.checked)}
          />
          Permitir pesquisa na internet pelo chat
        </label>
        <small className="muted">
          O jogador digita @{form.botTrigger || 'claude'} pesquisa seguido do termo. A busca usa a API Tavily e gasta crédito
          da chave. Desligado, o bot responde que a pesquisa está desligada.
        </small>

        <label>
          Pesquisas por dia (todos os jogadores)
          <input
            type="number"
            min={0}
            max={1000}
            value={form.searchDailyLimit}
            onChange={(e) => update('searchDailyLimit', Number(e.target.value))}
          />
          <small className="muted">0 = sem limite próprio de pesquisas. O limite geral de perguntas continua valendo.</small>
        </label>

        <label>
          Chave da API
          <input
            type="password"
            value={newKey}
            onChange={(e) => setNewKey(e.target.value)}
            placeholder={form.apiKeyHint ? `Atual: ${form.apiKeyHint} (deixe vazio para manter)` : 'Cole a chave aqui'}
            autoComplete="off"
          />
        </label>

        <div className="row">
          <label>
            Máximo de tokens na resposta
            <input
              type="number"
              min={50}
              max={1000}
              value={form.maxTokens}
              onChange={(e) => update('maxTokens', Number(e.target.value))}
            />
          </label>
          <label>
            Cooldown por jogador (segundos)
            <input
              type="number"
              min={0}
              max={3600}
              value={form.cooldownSeconds}
              onChange={(e) => update('cooldownSeconds', Number(e.target.value))}
            />
          </label>
          <label>
            Limite de perguntas por dia
            <input
              type="number"
              min={0}
              max={10000}
              value={form.dailyLimit}
              onChange={(e) => update('dailyLimit', Number(e.target.value))}
            />
          </label>
          <label>
            Validade do cache (horas)
            <input
              type="number"
              min={1}
              max={168}
              value={form.cacheTtlHours}
              onChange={(e) => update('cacheTtlHours', Number(e.target.value))}
            />
            <small className="muted">
              Pergunta igual dentro desse prazo não chama a IA de novo. Máximo de 168 h (uma semana).
            </small>
          </label>
        </div>

        {message && <p className="ok">{message}</p>}
        {error && <p className="error">{error}</p>}

        <div className="row">
          <button type="submit" disabled={busy}>
            Salvar
          </button>
          <button type="button" className="secondary" disabled={busy} onClick={runTest}>
            Testar conexão
          </button>
        </div>

        {test && (
          <div className={test.ok ? 'ok' : 'error'}>
            {test.ok ? (
              <>
                Conexão funcionando com <strong>{test.model}</strong>. Resposta: “{test.reply}”
              </>
            ) : (
              <>Falhou: {test.error}</>
            )}
          </div>
        )}
      </form>
    </section>
  )
}
