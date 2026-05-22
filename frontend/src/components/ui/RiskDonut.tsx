interface Props {
  /** 0..1 */
  score: number | null | undefined
  size?: number
  thickness?: number
  label?: string
}

/** Animated SVG donut for fraud score — large premium component for fraud pages. */
export function RiskDonut({ score, size = 160, thickness = 14, label }: Props) {
  const s = Math.max(0, Math.min(1, score ?? 0))
  const pct = Math.round(s * 100)
  const r = (size - thickness) / 2
  const c = 2 * Math.PI * r
  const offset = c * (1 - s)

  const grad =
    s > 0.6 ? ['#ef4444', '#f97316'] : s > 0.3 ? ['#f59e0b', '#fbbf24'] : ['#10b981', '#34d399']

  const labelText =
    label ??
    (s > 0.75 ? 'Critical' : s > 0.6 ? 'High' : s > 0.4 ? 'Medium' : s > 0.2 ? 'Low' : 'Minimal')

  return (
    <div
      className="relative inline-flex items-center justify-center"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <defs>
          <linearGradient id="risk-grad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={grad[0]} />
            <stop offset="100%" stopColor={grad[1]} />
          </linearGradient>
        </defs>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke="rgba(255,255,255,0.06)"
          strokeWidth={thickness}
          fill="none"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke="url(#risk-grad)"
          strokeWidth={thickness}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={c}
          strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 1100ms cubic-bezier(.22,1,.36,1)' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <div className="tabular text-4xl font-bold text-gradient leading-none">{pct}%</div>
        <div className="mt-1 text-[10px] uppercase tracking-widest text-fg-mute">
          {labelText} risk
        </div>
      </div>
    </div>
  )
}
