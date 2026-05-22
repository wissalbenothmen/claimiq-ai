import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  TrendingUp,
  Clock,
  ShieldAlert,
  CheckCircle2,
  Sparkles,
  ArrowRight,
  AlertTriangle,
  ChevronRight,
} from 'lucide-react'
import { analyticsAPI, claimsAPI, type Claim } from '../api'
import { formatLabel, formatCurrency } from '../utils'
import {
  KPICard,
  Card,
  Button,
  StatusBadge,
  RiskBar,
  AIStreamingText,
  EmptyState,
  SkeletonCard,
} from '../components/ui'

interface DashboardData {
  funnel?: Record<string, number>
  fraud_metrics?: { fraud_rate_pct?: number; high_risk_count?: number }
  settlement_metrics?: { approval_rate_pct?: number; total_approved?: number }
}

const STATUS_FUNNEL = [
  { key: 'submitted', label: 'Submitted', color: 'from-sky-500 to-sky-400' },
  { key: 'under_review', label: 'Under Review', color: 'from-amber-500 to-amber-400' },
  { key: 'pending_approval', label: 'Pending Approval', color: 'from-orange-500 to-orange-400' },
  { key: 'approved', label: 'Approved', color: 'from-emerald-500 to-emerald-400' },
  { key: 'rejected', label: 'Rejected', color: 'from-rose-500 to-rose-400' },
  { key: 'fraud_flagged', label: 'Fraud Flagged', color: 'from-red-600 to-red-700' },
] as const

function rand(seed: number, n: number): number[] {
  // Stable pseudo-sparkline so static demo doesn't shuffle each render
  const out: number[] = []
  let s = seed
  for (let i = 0; i < n; i++) {
    s = (s * 9301 + 49297) % 233280
    out.push(40 + (s / 233280) * 60)
  }
  return out
}

export default function DashboardPage() {
  const navigate = useNavigate()
  const [dashboard, setDashboard] = useState<DashboardData | null>(null)
  const [claims, setClaims] = useState<Claim[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const [d, c] = await Promise.all([
          analyticsAPI.getDashboard(),
          claimsAPI.listClaims(undefined, 50),
        ])
        if (cancelled) return
        setDashboard(d.data)
        setClaims(c.data ?? [])
      } catch (err) {
        console.error('[Dashboard] load failed', err)
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  if (loading) {
    return (
      <div className="space-y-8">
        <div className="skeleton h-10 w-64" />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          {[0, 1, 2, 3].map((i) => (
            <SkeletonCard key={i} />
          ))}
        </div>
        <div className="skeleton h-72" />
      </div>
    )
  }

  const total = claims.length
  const highRisk = claims.filter((c) => c.fraud_score != null && c.fraud_score > 0.6)
  const pending = claims.filter(
    (c) => c.status === 'under_review' || c.status === 'pending_approval',
  ).length
  const newToday = claims.filter((c) => c.status === 'submitted').length
  const fraudRate = dashboard?.fraud_metrics?.fraud_rate_pct ?? 0
  const approvalPct = dashboard?.settlement_metrics?.approval_rate_pct ?? 0
  const approvedAmt = dashboard?.settlement_metrics?.total_approved ?? 0
  const funnel = dashboard?.funnel ?? {}
  const maxFunnel = Math.max(1, ...STATUS_FUNNEL.map((s) => funnel[s.key] ?? 0))

  // GPT-flavored daily recap (would be backed by the API in prod)
  const recap = `Across ${total} active claims you have ${highRisk.length} flagged as high-risk fraud, driven primarily by auto-collision claims above the $20k threshold. Pending review queue stands at ${pending}, with ${newToday} new submissions today. Approval velocity is on track at ${approvalPct.toFixed(1)}%.`

  return (
    <div className="space-y-8 fade-in">
      {/* Header */}
      <div className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-fg">Dashboard</h1>
          <p className="text-sm text-fg-mute mt-1">
            Real-time claims intelligence & multimodal fraud analytics.
          </p>
        </div>
        <Button
          variant="secondary"
          size="md"
          rightIcon={<ArrowRight size={14} />}
          onClick={() => navigate('/claims')}
        >
          View all claims
        </Button>
      </div>

      {/* AI daily recap */}
      <Card variant="ai" className="!p-5">
        <AIStreamingText text={recap} />
        <div className="mt-3 flex flex-wrap gap-2">
          <span className="badge badge-brand">
            <Sparkles size={11} /> ClaimIQ-Recap-v1
          </span>
          <span className="badge badge-neutral">
            Generated · {new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </span>
          <span className="badge badge-low">Cost ≈ $0.003</span>
        </div>
      </Card>

      {/* KPIs */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
        <KPICard
          tone="info"
          label="Total claims"
          value={total}
          hint={`${newToday} newly submitted`}
          icon={<TrendingUp size={18} />}
          delta={4.2}
          sparkline={rand(1, 14)}
        />
        <KPICard
          tone="med"
          label="Pending review"
          value={pending}
          hint="Need adjuster action"
          icon={<Clock size={18} />}
          delta={-1.8}
          sparkline={rand(7, 14)}
        />
        <KPICard
          tone="high"
          label="High fraud risk"
          value={highRisk.length}
          hint={`${fraudRate.toFixed(1)}% fraud rate`}
          icon={<ShieldAlert size={18} />}
          delta={2.4}
          sparkline={rand(3, 14)}
        />
        <KPICard
          tone="low"
          label="Approval rate"
          value={`${approvalPct.toFixed(1)}%`}
          hint={`${formatCurrency(approvedAmt)} approved`}
          icon={<CheckCircle2 size={18} />}
          delta={0.9}
          sparkline={rand(5, 14)}
        />
      </div>

      {/* Funnel + High-risk panel */}
      <div className="grid grid-cols-1 xl:grid-cols-[1.4fr_1fr] gap-6">
        <Card>
          <div className="flex items-center justify-between mb-5">
            <h2 className="text-lg font-semibold text-fg">Claims by status</h2>
            <span className="text-xs text-fg-dim tabular">Total {total}</span>
          </div>
          <div className="space-y-3">
            {STATUS_FUNNEL.map((item) => {
              const count = funnel[item.key] ?? 0
              const pct = total > 0 ? (count / total) * 100 : 0
              return (
                <div
                  key={item.key}
                  className="grid grid-cols-[10rem_1fr_3rem_3rem] items-center gap-3"
                >
                  <span className="text-sm text-fg-mute">{item.label}</span>
                  <div className="risk-track">
                    <div
                      className={`absolute inset-y-0 left-0 rounded-full bg-gradient-to-r ${item.color} transition-all duration-700`}
                      style={{ width: `${(count / maxFunnel) * 100}%` }}
                    />
                  </div>
                  <span className="tabular text-sm font-semibold text-fg text-right">{count}</span>
                  <span className="tabular text-xs text-fg-dim text-right">{pct.toFixed(0)}%</span>
                </div>
              )
            })}
          </div>
        </Card>

        <Card className={highRisk.length > 0 ? 'border-risk-high/30' : ''}>
          <div className="flex items-center gap-2.5 mb-4">
            <div className="h-9 w-9 rounded-xl flex items-center justify-center bg-risk-high/15 border border-risk-high/30 text-risk-high">
              <AlertTriangle size={16} />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-fg">
                {highRisk.length} high-risk claim{highRisk.length === 1 ? '' : 's'}
              </h2>
              <p className="text-xs text-fg-mute">Require immediate review</p>
            </div>
          </div>
          {highRisk.length === 0 ? (
            <EmptyState
              icon={<CheckCircle2 size={20} />}
              title="No flagged claims"
              description="All recent claims are below the fraud threshold."
            />
          ) : (
            <div className="space-y-2">
              {highRisk.slice(0, 4).map((c) => (
                <button
                  key={c.id}
                  onClick={() => navigate(`/claims/${c.id}`)}
                  className="w-full text-left group flex items-center justify-between gap-3 rounded-xl p-3
                             border border-border bg-bg-elev hover:border-risk-high/40 hover:bg-risk-high/5 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="font-mono-id text-xs text-brand-300">{c.claim_number}</div>
                    <div className="text-sm text-fg truncate">{c.claimant_name ?? '—'}</div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-right tabular">
                      <div className="text-xs text-fg-mute">{formatCurrency(c.claimed_amount)}</div>
                      <div className="tabular text-sm font-bold text-risk-high">
                        {Math.round((c.fraud_score ?? 0) * 100)}%
                      </div>
                    </div>
                    <ChevronRight size={14} className="text-fg-dim group-hover:text-fg" />
                  </div>
                </button>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Recent claims table */}
      <Card>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-fg">Recent claims</h2>
          <Button
            variant="ghost"
            size="sm"
            rightIcon={<ArrowRight size={12} />}
            onClick={() => navigate('/claims')}
          >
            View all
          </Button>
        </div>
        {claims.length === 0 ? (
          <EmptyState
            icon={<TrendingUp size={20} />}
            title="No claims yet"
            description="When new claims arrive, they'll appear here."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Claim #</th>
                  <th>Claimant</th>
                  <th>Type</th>
                  <th className="text-right">Amount</th>
                  <th>Status</th>
                  <th className="w-44">Fraud score</th>
                  <th aria-label="open" />
                </tr>
              </thead>
              <tbody>
                {claims.slice(0, 10).map((c) => (
                  <tr
                    key={c.id}
                    onClick={() => navigate(`/claims/${c.id}`)}
                    className="cursor-pointer"
                  >
                    <td className="font-mono-id text-brand-300">{c.claim_number}</td>
                    <td className="text-fg">{c.claimant_name ?? '—'}</td>
                    <td>
                      <span className="badge badge-neutral">{formatLabel(c.claim_type)}</span>
                    </td>
                    <td className="text-right tabular text-fg font-medium">
                      {formatCurrency(c.claimed_amount)}
                    </td>
                    <td>
                      <StatusBadge status={c.status} />
                    </td>
                    <td>
                      <RiskBar score={c.fraud_score} />
                    </td>
                    <td className="text-right">
                      <ChevronRight size={14} className="text-fg-dim" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  )
}
