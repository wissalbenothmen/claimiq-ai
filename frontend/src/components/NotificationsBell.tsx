import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AlertTriangle, Bell, Clock, ShieldAlert, Sparkles } from 'lucide-react'
import { claimsAPI, type Claim } from '../api'
import { formatCurrency } from '../utils'

interface Notice {
  id: string
  title: string
  detail: string
  href?: string
  tone: 'high' | 'med' | 'info'
  ts: number
}

/** Header notifications dropdown — derived from claim state, no extra endpoint. */
export function NotificationsBell() {
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [claims, setClaims] = useState<Claim[]>([])
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    claimsAPI
      .listClaims(undefined, 50)
      .then((r) => setClaims(r.data ?? []))
      .catch(() => undefined)
  }, [])

  // Close on outside click.
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [open])

  const notices: Notice[] = useMemo(() => {
    const out: Notice[] = []
    for (const c of claims) {
      if (c.fraud_score != null && c.fraud_score > 0.75) {
        out.push({
          id: `crit-${c.id}`,
          title: 'Critical fraud risk',
          detail: `${c.claim_number} · ${c.claimant_name ?? '—'} · ${formatCurrency(c.claimed_amount)}`,
          href: `/claims/${c.id}`,
          tone: 'high',
          ts: Date.parse(c.updated_at ?? c.created_at ?? '') || Date.now(),
        })
      } else if (c.fraud_score != null && c.fraud_score > 0.6) {
        out.push({
          id: `high-${c.id}`,
          title: 'High fraud risk',
          detail: `${c.claim_number} · score ${Math.round(c.fraud_score * 100)}%`,
          href: `/claims/${c.id}`,
          tone: 'med',
          ts: Date.parse(c.updated_at ?? c.created_at ?? '') || Date.now(),
        })
      } else if (c.status === 'pending_approval') {
        out.push({
          id: `pend-${c.id}`,
          title: 'Awaiting approval',
          detail: `${c.claim_number} · ${formatCurrency(c.claimed_amount)}`,
          href: `/claims/${c.id}`,
          tone: 'info',
          ts: Date.parse(c.updated_at ?? c.created_at ?? '') || Date.now(),
        })
      }
    }
    return out.sort((a, b) => b.ts - a.ts).slice(0, 8)
  }, [claims])

  const unread = notices.length

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((v) => !v)}
        aria-label={`Notifications, ${unread} unread`}
        className="btn btn-sm btn-ghost relative"
      >
        <Bell size={16} />
        {unread > 0 && (
          <span className="absolute -top-1 -right-1 h-4 min-w-4 px-1 rounded-full bg-risk-high text-[10px] font-semibold text-white flex items-center justify-center tabular shadow-glow-danger">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Notifications"
          className="absolute right-0 mt-2 w-80 card-glass !p-0 z-50 shadow-glow-lg"
        >
          <div className="px-4 py-3 border-b border-border flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles size={12} className="text-brand-300" />
              <span className="text-sm font-semibold text-fg">Notifications</span>
            </div>
            <span className="text-[11px] text-fg-dim tabular">{unread}</span>
          </div>

          <div className="max-h-80 overflow-y-auto py-1">
            {notices.length === 0 ? (
              <div className="px-4 py-6 text-center text-xs text-fg-mute">
                You're all caught up.
              </div>
            ) : (
              notices.map((n) => (
                <button
                  key={n.id}
                  onClick={() => {
                    if (n.href) navigate(n.href)
                    setOpen(false)
                  }}
                  className="w-full text-left px-4 py-3 flex items-start gap-3 hover:bg-surface-glass transition"
                >
                  <span
                    className={`mt-0.5 inline-flex h-7 w-7 rounded-lg items-center justify-center shrink-0
                                ${
                                  n.tone === 'high'
                                    ? 'bg-risk-high/15 text-risk-high'
                                    : n.tone === 'med'
                                      ? 'bg-risk-med/15  text-risk-med'
                                      : 'bg-sky-500/15  text-sky-300'
                                }`}
                  >
                    {n.tone === 'high' ? (
                      <ShieldAlert size={14} />
                    ) : n.tone === 'med' ? (
                      <AlertTriangle size={14} />
                    ) : (
                      <Clock size={14} />
                    )}
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-fg truncate">{n.title}</div>
                    <div className="text-[11px] text-fg-mute truncate">{n.detail}</div>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  )
}
