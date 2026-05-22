import { ReactNode } from 'react'

type Tone = 'low' | 'med' | 'high' | 'info' | 'neutral' | 'brand'

interface Props {
  tone?: Tone
  icon?: ReactNode
  children: ReactNode
  className?: string
}

export function Badge({ tone = 'neutral', icon, children, className = '' }: Props) {
  return (
    <span className={`badge badge-${tone} ${className}`}>
      {icon}
      {children}
    </span>
  )
}

/** Maps a claim status to a Badge tone + label. */
export function StatusBadge({ status }: { status: string }) {
  const s = (status ?? '').toLowerCase()
  const map: Record<string, { tone: Tone; label: string; icon: string }> = {
    approved: { tone: 'low', label: 'Approved', icon: '●' },
    rejected: { tone: 'high', label: 'Rejected', icon: '●' },
    fraud_flagged: { tone: 'high', label: 'Fraud Flagged', icon: '⚠' },
    under_review: { tone: 'med', label: 'Under Review', icon: '◐' },
    pending_approval: { tone: 'info', label: 'Pending Approval', icon: '◔' },
    submitted: { tone: 'neutral', label: 'Submitted', icon: '○' },
  }
  const m = map[s] ?? { tone: 'neutral' as Tone, label: status || 'Unknown', icon: '•' }
  return (
    <Badge tone={m.tone}>
      <span className="text-xs leading-none">{m.icon}</span> {m.label}
    </Badge>
  )
}

/** Maps a fraud score (0..1) to a Badge with the right risk tone. */
export function RiskBadge({ score }: { score: number | null | undefined }) {
  if (score == null) return <Badge tone="neutral">Not analyzed</Badge>
  const pct = Math.round(score * 100)
  if (score > 0.75) return <Badge tone="high">Critical · {pct}%</Badge>
  if (score > 0.6) return <Badge tone="high">High · {pct}%</Badge>
  if (score > 0.4) return <Badge tone="med">Medium · {pct}%</Badge>
  if (score > 0.2) return <Badge tone="info">Low · {pct}%</Badge>
  return <Badge tone="low">Minimal · {pct}%</Badge>
}
