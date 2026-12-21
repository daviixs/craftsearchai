import type { ComponentType } from 'react'
import { IconBook, IconChat, IconGrid, IconList, IconLogout, IconSliders, Icon } from './Icons'

export type Tab = 'status' | 'settings' | 'prompt' | 'knowledge' | 'history'

export interface Profile {
  fullName: string | null
  initials: string
}

const SECTIONS: { label: string; items: { id: Tab; label: string; icon: ComponentType }[] }[] = [
  { label: 'HOME', items: [{ id: 'status', label: 'Status', icon: IconGrid }] },
  {
    label: 'CONFIGURAÇÃO',
    items: [
      { id: 'settings', label: 'Configuração de IA', icon: IconSliders },
      { id: 'prompt', label: 'Prompt', icon: IconChat },
      { id: 'knowledge', label: 'Base', icon: IconBook },
    ],
  },
  { label: 'HISTÓRICO', items: [{ id: 'history', label: 'Respostas', icon: IconList }] },
]

interface Props {
  profile: Profile | null
  tab: Tab
  onSelect: (tab: Tab) => void
  onLogout: () => void
}

/** Barra lateral: marca e perfil no topo, menu no meio e sair embaixo. */
export default function Sidebar({ profile, tab, onSelect, onLogout }: Props) {
  return (
    <aside className="sidebar">
      <div className="brand">
        <div className="brand-mark">
          <Icon size={20}>
            <path d="M12 3l2.5 5.5L20 9l-4.5 4 1.3 6-4.8-3-4.8 3 1.3-6L4 9l5.5-.5z" />
          </Icon>
        </div>
        <strong>Claude no chat</strong>
      </div>

      <div className="profile-card">
        <div className="avatar" aria-hidden="true">
          {profile?.initials ?? '··'}
        </div>
        <div>
          <strong>{profile?.fullName ?? 'Administrador'}</strong>
          <span className="role">Admin</span>
        </div>
      </div>

      <nav>
        {SECTIONS.map((section) => (
          <div key={section.label}>
            <div className="menu-label">{section.label}</div>
            <div className="menu">
              {section.items.map((item) => {
                const ItemIcon = item.icon
                return (
                  <button
                    key={item.id}
                    className={tab === item.id ? 'menu-item active' : 'menu-item'}
                    onClick={() => onSelect(item.id)}
                  >
                    <ItemIcon />
                    {item.label}
                  </button>
                )
              })}
            </div>
          </div>
        ))}
      </nav>

      <button className="sidebar-logout" onClick={onLogout}>
        <IconLogout />
        Sair
      </button>
    </aside>
  )
}
