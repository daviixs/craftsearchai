import { useState } from 'react'
import { api, getToken, setToken } from './api'
import LoginPage from './pages/LoginPage'
import StatusPage from './pages/StatusPage'
import SettingsPage from './pages/SettingsPage'
import HistoryPage from './pages/HistoryPage'
import PromptPage from './pages/PromptPage'
import KnowledgePage from './pages/KnowledgePage'

type Tab = 'status' | 'settings' | 'prompt' | 'knowledge' | 'history'

const TABS: { id: Tab; label: string }[] = [
  { id: 'status', label: 'Status' },
  { id: 'settings', label: 'Configuração de IA' },
  { id: 'prompt', label: 'Prompt' },
  { id: 'knowledge', label: 'Base' },
  { id: 'history', label: 'Respostas' },
]

export default function App() {
  const [authed, setAuthed] = useState(Boolean(getToken()))
  const [tab, setTab] = useState<Tab>('status')

  if (!authed) {
    return <LoginPage onLogin={() => setAuthed(true)} />
  }

  async function logout() {
    try {
      await api('/auth/logout', { method: 'POST' })
    } catch {
      // Mesmo que a API falhe, limpamos o token local.
    }
    setToken(null)
    setAuthed(false)
  }

  return (
    <div className="layout">
      <header className="topbar">
        <strong>Claude no chat · Painel</strong>
        <nav>
          {TABS.map((t) => (
            <button
              key={t.id}
              className={tab === t.id ? 'tab active' : 'tab'}
              onClick={() => setTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </nav>
        <button className="link" onClick={logout}>
          Sair
        </button>
      </header>

      <main>
        {tab === 'status' && <StatusPage />}
        {tab === 'settings' && <SettingsPage />}
        {tab === 'prompt' && <PromptPage />}
        {tab === 'knowledge' && <KnowledgePage />}
        {tab === 'history' && <HistoryPage />}
      </main>
    </div>
  )
}
