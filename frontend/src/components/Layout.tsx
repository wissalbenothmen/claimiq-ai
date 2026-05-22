import { Outlet, Link, useNavigate, useLocation } from 'react-router-dom'
import { useEffect, useState } from 'react'
import {
  LayoutDashboard,
  FileCheck,
  ShieldAlert,
  FolderOpen,
  BarChart3,
  LogOut,
  Sparkles,
  Search,
} from 'lucide-react'
import { CommandPalette } from './CommandPalette'
import { NotificationsBell } from './NotificationsBell'

const NAV = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/claims', label: 'Claims', icon: FileCheck },
  { to: '/fraud-analysis', label: 'Fraud Analysis', icon: ShieldAlert },
  { to: '/documents', label: 'Documents', icon: FolderOpen },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
]

export default function Layout({ user }: { user: { full_name?: string; role?: string } | null }) {
  const navigate = useNavigate()
  const location = useLocation()
  const [isMac, setIsMac] = useState(false)

  useEffect(() => {
    setIsMac(typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform))
  }, [])

  const handleLogout = () => {
    localStorage.removeItem('access_token')
    navigate('/login')
  }

  const initials = (user?.full_name ?? 'U')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()

  const kbdKey = isMac ? '⌘K' : 'Ctrl K'

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top nav — glass, sticky, premium */}
      <header
        className="sticky top-0 z-40 border-b border-border backdrop-blur-xl"
        style={{ background: 'rgba(7,8,13,0.65)' }}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          {/* Brand */}
          <Link
            to="/dashboard"
            className="flex items-center gap-2.5 shrink-0 group"
            aria-label="ClaimIQ AI home"
          >
            <div className="relative h-9 w-9 rounded-xl bg-gradient-to-br from-brand-500 to-accent-600 flex items-center justify-center shadow-glow">
              <Sparkles size={18} className="text-white" />
              <div className="absolute inset-0 rounded-xl ring-1 ring-white/20" />
            </div>
            <div className="leading-tight">
              <div className="text-base font-bold text-fg tracking-tight">
                Claim<span className="text-gradient">IQ</span>
              </div>
              <div className="text-[10px] uppercase tracking-widest text-fg-dim">
                AI · Fraud Intelligence
              </div>
            </div>
          </Link>

          {/* Primary nav */}
          <nav className="hidden md:flex items-center gap-1" aria-label="Primary">
            {NAV.map(({ to, label, icon: Icon }) => {
              const active = location.pathname.startsWith(to)
              return (
                <Link
                  key={to}
                  to={to}
                  className={`relative flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium
                              transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500
                              ${
                                active ? 'text-fg' : 'text-fg-mute hover:text-fg hover:bg-white/5'
                              }`}
                  style={active ? { background: 'var(--surface-glass-strong)' } : undefined}
                >
                  <Icon size={15} className="shrink-0" />
                  {label}
                  {active && (
                    <span className="absolute -bottom-px left-3 right-3 h-px bg-gradient-to-r from-brand-500 to-accent-500" />
                  )}
                </Link>
              )
            })}
          </nav>

          {/* Right cluster: ⌘K + notifications + user */}
          <div className="flex items-center gap-2">
            <button
              onClick={() =>
                window.dispatchEvent(
                  new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, metaKey: true }),
                )
              }
              aria-label="Open command palette"
              className="hidden md:inline-flex items-center gap-2 rounded-lg border border-border-strong bg-surface-glass px-3 py-1.5 text-xs text-fg-mute hover:text-fg hover:border-brand-400 transition"
            >
              <Search size={12} className="text-fg-dim" />
              <span>Search…</span>
              <span className="ml-3 inline-flex items-center gap-1 text-[10px] text-fg-dim border border-border-strong rounded px-1.5 py-0.5 tabular">
                {kbdKey}
              </span>
            </button>

            <NotificationsBell />

            <div className="hidden sm:flex flex-col items-end leading-tight ml-1">
              <span className="text-xs font-medium text-fg">{user?.full_name ?? 'Demo'}</span>
              <span className="text-[10px] uppercase tracking-wider text-fg-dim">
                {user?.role ?? 'adjuster'}
              </span>
            </div>
            <div
              className="h-9 w-9 rounded-full flex items-center justify-center text-xs font-bold
                            bg-gradient-to-br from-brand-500/30 to-accent-500/30 border border-border-strong text-fg"
            >
              {initials}
            </div>
            <button onClick={handleLogout} aria-label="Log out" className="btn btn-ghost btn-sm">
              <LogOut size={14} />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-8 flex-1">
        <Outlet />
      </main>

      <footer className="border-t border-border mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-center justify-between text-[11px] text-fg-dim">
          <span>© ClaimIQ AI · Multimodal Fraud Intelligence</span>
          <span className="hidden sm:flex items-center gap-3">
            <span className="badge badge-low">SOC 2 · Type II</span>
            <span className="badge badge-info">GDPR Ready</span>
            <span className="badge badge-brand">HIPAA · BAA</span>
          </span>
        </div>
      </footer>

      {/* Global Cmd/Ctrl-K palette */}
      <CommandPalette />
    </div>
  )
}
