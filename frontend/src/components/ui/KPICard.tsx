import { ReactNode } from 'react'
import { ArrowDownRight, ArrowUpRight } from 'lucide-react'

interface Props {
  label: string
  value: ReactNode
  hint?: ReactNode
  icon?: ReactNode
  delta?: number
  sparkline?: number[]
  tone?: 'brand' | 'low' | 'med' | 'high' | 'info'
}

const toneAccent: Record<NonNullable<Props['tone']>, string> = {
  brand: 'from-brand-500/30 to-accent-500/10',
  low: 'from-risk-low/30 to-risk-low/5',
  med: 'from-risk-med/30 to-risk-med/5',
  high: 'from-risk-high/30 to-risk-high/5',
  info: 'from-sky-500/30 to-sky-500/5',
}

export function KPICard({ label, value, hint, icon, delta, sparkline, tone = 'brand' }: Props) {
  const grad = toneAccent[tone]
  const isUp = delta != null && delta >= 0
  return (
    <div className="card card-hover relative overflow-hidden animate-fade-in">
      <div
        className={`absolute -top-12 -right-12 h-32 w-32 rounded-full bg-gradient-to-br ${grad} blur-2xl pointer-events-none`}
      />
      <div className="relative flex items-start justify-between gap-3">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wider text-fg-mute">
            {label}
          </div>
          <div className="mt-2 tabular text-3xl font-bold text-fg animate-count-up">{value}</div>
          {hint && <div className="mt-1 text-xs text-fg-dim">{hint}</div>}
        </div>
        {icon && <div className="text-fg-mute">{icon}</div>}
      </div>

      {(delta != null || sparkline) && (
        <div className="relative mt-4 flex items-center justify-between">
          {delta != null && (
            <span
              className={`inline-flex items-center gap-1 text-xs font-semibold ${
                isUp ? 'text-risk-low' : 'text-risk-high'
              }`}
            >
              {isUp ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />}
              {Math.abs(delta).toFixed(1)}% <span className="text-fg-dim font-normal">vs prev</span>
            </span>
          )}
          {sparkline && sparkline.length > 1 && <Sparkline data={sparkline} />}
        </div>
      )}
    </div>
  )
}

function Sparkline({ data }: { data: number[] }) {
  const w = 80,
    h = 24
  const max = Math.max(...data, 1)
  const min = Math.min(...data, 0)
  const range = max - min || 1
  const pts = data
    .map((v, i) => `${(i / (data.length - 1)) * w},${h - ((v - min) / range) * h}`)
    .join(' ')
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="overflow-visible">
      <defs>
        <linearGradient id="spark" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#818cf8" stopOpacity="0.8" />
          <stop offset="100%" stopColor="#818cf8" stopOpacity="0" />
        </linearGradient>
      </defs>
      <polyline fill="none" stroke="#a5b4fc" strokeWidth="1.5" strokeLinecap="round" points={pts} />
      <polygon fill="url(#spark)" points={`0,${h} ${pts} ${w},${h}`} />
    </svg>
  )
}
