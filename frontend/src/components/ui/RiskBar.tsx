interface Props {
  score: number | null | undefined
  showLabel?: boolean
  className?: string
}

/** Horizontal risk-encoded bar. Color shifts on threshold. Accessible. */
export function RiskBar({ score, showLabel = true, className = '' }: Props) {
  if (score == null) {
    return <span className="text-xs text-fg-dim">Not analyzed</span>
  }
  const pct = Math.round(score * 100)
  const fillClass = score > 0.6 ? 'risk-fill-high' : score > 0.3 ? 'risk-fill-med' : 'risk-fill-low'
  const labelClass =
    score > 0.6 ? 'text-risk-high' : score > 0.3 ? 'text-risk-med' : 'text-risk-low'

  return (
    <div
      role="meter"
      aria-label="Fraud risk score"
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuetext={`${pct}% risk`}
      className={`flex items-center gap-2 ${className}`}
    >
      <div className="risk-track flex-1 min-w-[64px]">
        <div className={`risk-fill ${fillClass}`} style={{ width: `${pct}%` }} />
      </div>
      {showLabel && <span className={`tabular text-xs font-semibold ${labelClass}`}>{pct}%</span>}
    </div>
  )
}
