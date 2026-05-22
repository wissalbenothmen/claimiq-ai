import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  BarChart3,
  FileCheck,
  FolderOpen,
  LayoutDashboard,
  Plus,
  Search,
  ShieldAlert,
  Sparkles,
  X,
  ArrowRight,
  type LucideIcon,
} from 'lucide-react'
import { claimsAPI, type Claim } from '../api'
import { formatCurrency } from '../utils'

type Action = {
  id: string
  label: string
  hint?: string
  icon: LucideIcon
  group: 'Navigate' | 'Actions' | 'Claims'
  run: () => void
  keywords?: string
}

/** Cmd/Ctrl+K command palette — instant nav + claim search. */
export function CommandPalette() {
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState(0)
  const [claims, setClaims] = useState<Claim[]>([])
  const [loading, setLoading] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  // ⌘K / Ctrl+K — toggle. Esc to close.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.key === 'k' || e.key === 'K') && (e.metaKey || e.ctrlKey)) {
        e.preventDefault()
        setOpen((v) => !v)
      } else if (e.key === 'Escape') {
        setOpen(false)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // Focus + reset on open.
  useEffect(() => {
    if (open) {
      setQuery('')
      setSelected(0)
      window.setTimeout(() => inputRef.current?.focus(), 30)
    }
  }, [open])

  // Lazy-load claims for fuzzy search the first time the palette opens.
  useEffect(() => {
    if (!open || claims.length > 0) return
    setLoading(true)
    claimsAPI
      .listClaims()
      .then((r) => setClaims(r.data ?? []))
      .catch(() => undefined)
      .finally(() => setLoading(false))
  }, [open, claims.length])

  const close = () => setOpen(false)

  const baseActions: Action[] = useMemo(
    () => [
      {
        id: 'nav:dashboard',
        label: 'Go to Dashboard',
        icon: LayoutDashboard,
        group: 'Navigate',
        run: () => {
          navigate('/dashboard')
          close()
        },
        keywords: 'home overview',
      },
      {
        id: 'nav:claims',
        label: 'Go to Claims',
        icon: FileCheck,
        group: 'Navigate',
        run: () => {
          navigate('/claims')
          close()
        },
        keywords: 'list table',
      },
      {
        id: 'nav:fraud',
        label: 'Go to Fraud Analysis',
        icon: ShieldAlert,
        group: 'Navigate',
        run: () => {
          navigate('/fraud-analysis')
          close()
        },
        keywords: 'risk score',
      },
      {
        id: 'nav:documents',
        label: 'Go to Documents',
        icon: FolderOpen,
        group: 'Navigate',
        run: () => {
          navigate('/documents')
          close()
        },
        keywords: 'ocr upload',
      },
      {
        id: 'nav:analytics',
        label: 'Go to Analytics',
        icon: BarChart3,
        group: 'Navigate',
        run: () => {
          navigate('/analytics')
          close()
        },
        keywords: 'charts trends',
      },
      {
        id: 'act:new-claim',
        label: 'Create new claim (FNOL)',
        hint: 'C',
        icon: Plus,
        group: 'Actions',
        run: () => {
          navigate('/claims?new=1')
          close()
        },
        keywords: 'fnol add',
      },
    ],
    [navigate],
  )

  const q = query.trim().toLowerCase()
  const filtered: Action[] = useMemo(() => {
    const base = q
      ? baseActions.filter((a) =>
          [a.label, a.keywords].filter(Boolean).join(' ').toLowerCase().includes(q),
        )
      : baseActions

    const claimActions: Action[] = (q ? claims : claims.slice(0, 8))
      .filter((c) => {
        if (!q) return true
        const blob =
          `${c.claim_number} ${c.claimant_name ?? ''} ${c.policy_number ?? ''}`.toLowerCase()
        return blob.includes(q)
      })
      .slice(0, 10)
      .map((c) => ({
        id: `claim:${c.id}`,
        label: `${c.claim_number} · ${c.claimant_name ?? '—'}`,
        hint: formatCurrency(c.claimed_amount),
        icon: FileCheck,
        group: 'Claims' as const,
        run: () => {
          navigate(`/claims/${c.id}`)
          close()
        },
      }))

    return [...base, ...claimActions]
  }, [baseActions, claims, q, navigate])

  // Clamp the cursor when the result list shrinks.
  useEffect(() => {
    setSelected(0)
  }, [q])
  useEffect(() => {
    if (selected >= filtered.length) setSelected(Math.max(0, filtered.length - 1))
  }, [filtered.length, selected])

  if (!open) return null

  const handleKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setSelected((i) => Math.min(filtered.length - 1, i + 1))
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault()
      setSelected((i) => Math.max(0, i - 1))
    }
    if (e.key === 'Enter') {
      e.preventDefault()
      filtered[selected]?.run()
    }
  }

  // Group rendering — preserves the order while showing group headers.
  let lastGroup: Action['group'] | null = null

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
      onClick={close}
      className="fixed inset-0 z-[100] flex items-start justify-center pt-[12vh] px-4"
      style={{ background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(6px)' }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="card-glass !p-0 w-full max-w-xl shadow-glow-lg overflow-hidden"
      >
        <div className="flex items-center gap-2 px-4 py-3 border-b border-border">
          <Search size={16} className="text-fg-dim" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKey}
            placeholder="Search claims, jump to a page…"
            className="flex-1 bg-transparent text-fg placeholder-fg-dim text-sm focus:outline-none"
            aria-label="Command palette query"
          />
          <span className="hidden sm:inline-flex items-center gap-1 text-[10px] text-fg-dim border border-border-strong rounded px-1.5 py-0.5">
            esc
          </span>
          <button onClick={close} aria-label="Close" className="btn btn-sm btn-ghost">
            <X size={14} />
          </button>
        </div>

        <div className="max-h-[55vh] overflow-y-auto py-2">
          {loading && claims.length === 0 && (
            <div className="px-4 py-3 text-xs text-fg-mute flex items-center gap-2">
              <span className="pulse-dot" /> Loading claims…
            </div>
          )}
          {filtered.length === 0 ? (
            <div className="px-4 py-8 text-center text-sm text-fg-mute">No results.</div>
          ) : (
            filtered.map((a, i) => {
              const showHeader = a.group !== lastGroup
              lastGroup = a.group
              const active = i === selected
              const Icon = a.icon
              return (
                <div key={a.id}>
                  {showHeader && (
                    <div className="px-4 pt-3 pb-1 text-[10px] uppercase tracking-widest text-fg-dim">
                      {a.group}
                    </div>
                  )}
                  <button
                    type="button"
                    onMouseEnter={() => setSelected(i)}
                    onClick={a.run}
                    className={`w-full flex items-center justify-between gap-3 px-4 py-2 text-left text-sm
                                ${active ? 'bg-brand-500/15 text-fg' : 'text-fg-mute hover:bg-surface-glass'}`}
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <Icon size={14} className="shrink-0 text-brand-300" />
                      <span className="truncate">{a.label}</span>
                    </span>
                    <span className="flex items-center gap-2 shrink-0 text-[11px] text-fg-dim">
                      {a.hint && <span className="tabular">{a.hint}</span>}
                      {active && <ArrowRight size={12} />}
                    </span>
                  </button>
                </div>
              )
            })
          )}
        </div>

        <div className="flex items-center justify-between px-4 py-2 border-t border-border text-[11px] text-fg-dim">
          <span className="flex items-center gap-1.5">
            <Sparkles size={11} className="text-brand-300" />
            ClaimIQ command palette
          </span>
          <span className="flex items-center gap-2">
            <span className="border border-border-strong rounded px-1.5 py-0.5">↑↓</span>
            <span>navigate</span>
            <span className="border border-border-strong rounded px-1.5 py-0.5 ml-2">↵</span>
            <span>open</span>
          </span>
        </div>
      </div>
    </div>
  )
}
