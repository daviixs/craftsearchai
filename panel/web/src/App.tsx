import { useEffect, useState } from 'react'
import { api, getToken, setToken } from './api'
import LoginPage from './pages/LoginPage'
import StatusPage from './pages/StatusPage'
import SettingsPage from './pages/SettingsPage'
import HistoryPage from './pages/HistoryPage'
import PromptPage from './pages/PromptPage'
import KnowledgePage from './pages/KnowledgePage'
import Sidebar, { type Profile, type Tab } from './components/Sidebar'
import { IconBell } from './components/Icons'

const TITLES: Record<Tab, string> = {
  status: 'Status do bot',
  settings: 'Configuração de IA',
  prompt: 'Prompt',
  knowledge: 'Base',
  history: 'Respostas',
}

interface HeaderStatus {
  botEnabled: boolean
  searchEnabled: boolean
}

export default function App() {
  const [authed, setAuthed] = useState(Boolean(getToken()))
  const [tab, setTab] = useState<Tab>('status')
  const [profile, setProfile] = useState<Profile | null>(null)
  const [header, setHeader] = useState<HeaderStatus | null>(null)

  useEffect(() => {
    if (!authed) return
    api<Profile>('/account/profile').then(setProfile).catch(() => setProfile(null))
  }, [authed])

  useEffect(() => {
    if (!authed) return
    api<HeaderStatus>('/status').then(setHeader).catch(() => setHeader(null))
  }, [authed, tab])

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
    <div className="shell">
      <Sidebar profile={profile} tab={tab} onSelect={setTab} onLogout={logout} />

      <div className="content">
        <header className="topbar">
          <span className="title">{TITLES[tab]}</span>
          {header && (
            <>
              <span className={header.botEnabled ? 'pill on' : 'pill off'}>
                <span className="dot" />
                Bot {header.botEnabled ? 'ligado' : 'desligado'}
              </span>
              <span className={header.searchEnabled ? 'pill on' : 'pill'}>
                <span className="dot" />
                Pesquisa {header.searchEnabled ? 'ligada' : 'desligada'}
              </span>
            </>
          )}
          <span className="pill" aria-hidden="true">
            <IconBell />
          </span>
          <div className="who">
            <div className="avatar" aria-hidden="true">
              {profile?.initials ?? '··'}
            </div>
            <div>
              <strong>{profile?.fullName ?? 'Administrador'}</strong>
              <span>Admin</span>
            </div>
          </div>
        </header>

        <main>
          {tab === 'status' && <StatusPage />}
          {tab === 'settings' && <SettingsPage />}
          {tab === 'prompt' && <PromptPage />}
          {tab === 'knowledge' && <KnowledgePage />}
          {tab === 'history' && <HistoryPage />}
        </main>
      </div>
    </div>
  )
}
