import { useEffect, useState } from 'react'
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line,
  Legend,
} from 'recharts'
import { BarChart3, TrendingUp, AlertTriangle, ShieldAlert, Sparkles, Activity } from 'lucide-react'
import { analyticsAPI, claimsAPI, type Claim } from '../api'
import { formatLabel, formatCurrency } from '../utils'
import { Card, KPICard, AIStreamingText, Badge } from '../components/ui'

const PALETTE = ['#6366f1', '#a855f7', '#0ea5e9', '#10b981', '#f59e0b', '#ef4444']
const RISK_PALETTE = ['#10b981', '#f59e0b', '#ef4444', '#b91c1c']

function ChartTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null
  return (
    <div
      className="rounded-xl px-3 py-2 text-xs border border-border-strong backdrop-blur-xl shadow-glow"
      style={{ background: 'rgba(17,20,28,0.95)' }}
    >
      {label && <div className="font-semibold text-fg mb-1">{label}</div>}
      {payload.map((p: any, i: number) => (
        <div key={i} className="flex items-center gap-2 tabular text-fg">
          <span className="h-2 w-2 rounded-full" style={{ background: p.color }} />
          <span className="text-fg-mute">{p.name}:</span>
          <span className="font-medium">
            {typeof p.value === 'number' ? p.value.toLocaleString() : p.value}
          </span>
        </div>
      ))}
    </div>
  )
}

export default function AnalyticsPage() {
  const [dashboard, setDashboard] = useState<any>(null)
  const [fraudTrends, setFraudTrends] = useState<any>(null)
  const [adjusterPerf, setAdjusterPerf] = useState<any>(null)
  const [settlement, setSettlement] = useState<any>(null)
  const [claims, setClaims] = useState<Claim[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const [d, t, a, s, c] = await Promise.all([
          analyticsAPI.getDashboard(),
          analyticsAPI.getFraudTrends(30),
          analyticsAPI.getAdjusterPerformance(),
          analyticsAPI.getSettlementAnalytics(),
          claimsAPI.listClaims(undefined, 100),
        ])
        if (cancelled) return
        setDashboard(d.data)
        setFraudTrends(t.data)
        setAdjusterPerf(a.data)
        setSettlement(s.data)
        setClaims(c.data ?? [])
      } catch (err) {
        console.error('[Analytics]', err)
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
      <div className="space-y-6">
        <div className="skeleton h-10 w-72" />
        <div className="grid grid-cols-2 md:grid-cols-6 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="skeleton h-24" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="skeleton h-80" />
          <div className="skeleton h-80" />
        </div>
      </div>
    )
  }

  const statusData = dashboard?.funnel
    ? Object.entries(dashboard.funnel)
        .filter(([, v]) => (v as number) > 0)
        .map(([k, v]) => ({ name: formatLabel(k), count: v as number }))
    : []

  const fraudDist = fraudTrends?.score_distribution
    ? Object.entries(fraudTrends.score_distribution).map(([range, count]) => ({
        name:
          range === '0-0.25'
            ? 'Low (0-25%)'
            : range === '0.25-0.50'
              ? 'Medium (25-50%)'
              : range === '0.50-0.75'
                ? 'High (50-75%)'
                : 'Critical (75-100%)',
        value: count as number,
      }))
    : []

  const settlementData = settlement?.settlement_by_type
    ? Object.entries(settlement.settlement_by_type).map(([type, d]: any) => ({
        name: formatLabel(type),
        claimed: Math.round(d.total_claimed),
        approved: Math.round(d.total_approved),
        count: d.count,
      }))
    : []

  const fraudOverTime = (() => {
    const byDay: Record<string, { date: string; total: number; count: number }> = {}
    claims
      .filter((c) => c.fraud_score != null)
      .forEach((c) => {
        const day = new Date(c.created_at || Date.now()).toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
        })
        if (!byDay[day]) byDay[day] = { date: day, total: 0, count: 0 }
        byDay[day].total += (c.fraud_score as number) * 100
        byDay[day].count += 1
      })
    return Object.values(byDay)
      .map((d) => ({ date: d.date, avgScore: Math.round(d.total / d.count) }))
      .slice(-14)
  })()

  const topIndicators: string[] =
    fraudTrends?.top_indicators?.map((i: string) => formatLabel(i)) ?? []
  const fraudRate = dashboard?.fraud_metrics?.fraud_rate_pct ?? 0
  const approval = dashboard?.settlement_metrics?.approval_rate_pct ?? 0
  const approved = dashboard?.settlement_metrics?.total_approved ?? 0

  const insight = `Over the last 30 days, fraud rate is ${fraudRate.toFixed(1)}% across ${claims.length} claims. ${topIndicators.length > 0 ? `The most common red flag is "${topIndicators[0]}".` : ''} Approval rate is healthy at ${approval.toFixed(1)}% with ${formatCurrency(approved)} approved.`

  return (
    <div className="space-y-8 fade-in">
      <div className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-fg">Analytics</h1>
          <p className="text-sm text-fg-mute mt-1">
            Multimodal fraud patterns, settlement velocity, adjuster KPIs.
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs text-fg-mute">
          <Activity size={12} className="text-brand-300" />
          Period: last 30 days · refreshed in real time
        </div>
      </div>

      {/* AI executive summary */}
      <Card variant="ai" className="!p-5">
        <AIStreamingText text={insight} />
        <div className="mt-3 flex flex-wrap gap-2">
          <Badge tone="brand">
            <Sparkles size={11} /> ClaimIQ-Insight-v1
          </Badge>
          <Badge tone="neutral">30-day window</Badge>
        </div>
      </Card>

      {/* Status KPI strip */}
      {dashboard && (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
          {[
            { key: 'submitted', label: 'Submitted', tone: 'info' as const },
            { key: 'under_review', label: 'Under Review', tone: 'med' as const },
            { key: 'pending_approval', label: 'Pending Approval', tone: 'med' as const },
            { key: 'approved', label: 'Approved', tone: 'low' as const },
            { key: 'rejected', label: 'Rejected', tone: 'high' as const },
            { key: 'fraud_flagged', label: 'Fraud Flagged', tone: 'high' as const },
          ].map((s) => (
            <KPICard
              key={s.key}
              tone={s.tone}
              label={s.label}
              value={dashboard.funnel?.[s.key] ?? 0}
            />
          ))}
        </div>
      )}

      {/* Row 1: status bar + fraud distribution donut */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {statusData.length > 0 && (
          <Card>
            <h3 className="text-sm font-semibold text-fg mb-4">Claims by status</h3>
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={statusData} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                <CartesianGrid
                  strokeDasharray="2 4"
                  stroke="rgba(255,255,255,0.06)"
                  vertical={false}
                />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 11, fill: '#9aa3b2' }}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#9aa3b2' }}
                  tickLine={false}
                  axisLine={false}
                  allowDecimals={false}
                />
                <Tooltip content={<ChartTooltip />} cursor={{ fill: 'rgba(99,102,241,0.06)' }} />
                <Bar dataKey="count" name="Claims" radius={[6, 6, 0, 0]}>
                  {statusData.map((_, i) => (
                    <Cell key={i} fill={PALETTE[i % PALETTE.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </Card>
        )}

        {fraudDist.length > 0 && fraudDist.some((d) => d.value > 0) && (
          <Card>
            <h3 className="text-sm font-semibold text-fg mb-4">
              Fraud-score distribution · 30 days
            </h3>
            <ResponsiveContainer width="100%" height={240}>
              <PieChart>
                <Pie
                  data={fraudDist.filter((d) => d.value > 0)}
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={100}
                  paddingAngle={4}
                  dataKey="value"
                >
                  {fraudDist.map((_, i) => (
                    <Cell key={i} fill={RISK_PALETTE[i % RISK_PALETTE.length]} />
                  ))}
                </Pie>
                <Tooltip content={<ChartTooltip />} />
                <Legend formatter={(v) => <span className="text-xs text-fg-mute">{v}</span>} />
              </PieChart>
            </ResponsiveContainer>
          </Card>
        )}
      </div>

      {/* Fraud trend line */}
      {fraudOverTime.length > 1 && (
        <Card>
          <h3 className="text-sm font-semibold text-fg mb-4">Average fraud score over time</h3>
          <ResponsiveContainer width="100%" height={220}>
            <LineChart data={fraudOverTime} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
              <defs>
                <linearGradient id="fraudLine" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#10b981" />
                  <stop offset="50%" stopColor="#f59e0b" />
                  <stop offset="100%" stopColor="#ef4444" />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="2 4" stroke="rgba(255,255,255,0.06)" />
              <XAxis
                dataKey="date"
                tick={{ fontSize: 11, fill: '#9aa3b2' }}
                tickLine={false}
                axisLine={false}
              />
              <YAxis
                tick={{ fontSize: 11, fill: '#9aa3b2' }}
                tickLine={false}
                axisLine={false}
                domain={[0, 100]}
                tickFormatter={(v) => `${v}%`}
              />
              <Tooltip content={<ChartTooltip />} />
              <Line
                type="monotone"
                dataKey="avgScore"
                stroke="url(#fraudLine)"
                strokeWidth={2.5}
                dot={{ fill: '#a855f7', r: 3 }}
                activeDot={{ r: 5 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </Card>
      )}

      {/* Settlement */}
      {settlementData.length > 0 && (
        <Card>
          <h3 className="text-sm font-semibold text-fg mb-4">Settlement by claim type</h3>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={settlementData} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                <CartesianGrid
                  strokeDasharray="2 4"
                  stroke="rgba(255,255,255,0.06)"
                  vertical={false}
                />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 10, fill: '#9aa3b2' }}
                  tickLine={false}
                  axisLine={false}
                  interval={0}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#9aa3b2' }}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(v) => (v >= 1000 ? `$${(v / 1000).toFixed(0)}k` : `$${v}`)}
                />
                <Tooltip content={<ChartTooltip />} />
                <Bar dataKey="claimed" fill="#6366f1" name="Claimed" radius={[4, 4, 0, 0]} />
                <Bar dataKey="approved" fill="#10b981" name="Approved" radius={[4, 4, 0, 0]} />
                <Legend
                  formatter={(v) => <span className="text-xs text-fg-mute capitalize">{v}</span>}
                />
              </BarChart>
            </ResponsiveContainer>

            <div className="overflow-x-auto">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Type</th>
                    <th className="text-right">Count</th>
                    <th className="text-right">Claimed</th>
                    <th className="text-right">Approved</th>
                  </tr>
                </thead>
                <tbody>
                  {settlementData.map((row) => (
                    <tr key={row.name}>
                      <td className="text-fg font-medium">{row.name}</td>
                      <td className="text-right tabular text-fg-mute">{row.count}</td>
                      <td className="text-right tabular text-fg-mute">
                        {formatCurrency(row.claimed)}
                      </td>
                      <td className="text-right tabular text-risk-low font-semibold">
                        {formatCurrency(row.approved)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </Card>
      )}

      {/* Top fraud indicators */}
      {topIndicators.length > 0 && (
        <Card>
          <div className="flex items-center gap-2 mb-4">
            <ShieldAlert size={16} className="text-risk-high" />
            <h3 className="text-sm font-semibold text-fg">Top fraud indicators · last 30 days</h3>
          </div>
          <div className="flex flex-wrap gap-2">
            {topIndicators.map((ind, i) => (
              <Badge key={i} tone={i < 3 ? 'high' : 'med'}>
                {ind}
              </Badge>
            ))}
          </div>
        </Card>
      )}

      {/* Adjuster performance */}
      {adjusterPerf && Object.keys(adjusterPerf.adjusters ?? {}).length > 0 && (
        <Card>
          <div className="flex items-center gap-2 mb-4">
            <TrendingUp size={16} className="text-brand-300" />
            <h3 className="text-sm font-semibold text-fg">Adjuster performance</h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {Object.entries<any>(adjusterPerf.adjusters).map(([id, m]) => (
              <div key={id} className="rounded-xl p-4 bg-bg-elev border border-border">
                <div className="font-mono-id text-xs text-brand-300 mb-3">
                  Adj · {id.slice(0, 8)}
                </div>
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <div className="text-xs text-fg-mute">Handled</div>
                    <div className="tabular text-fg font-semibold">{m.claims_handled}</div>
                  </div>
                  <div>
                    <div className="text-xs text-fg-mute">Approved</div>
                    <div className="tabular text-risk-low font-semibold">{m.approved}</div>
                  </div>
                  <div>
                    <div className="text-xs text-fg-mute">Rejected</div>
                    <div className="tabular text-risk-high font-semibold">{m.rejected}</div>
                  </div>
                  <div>
                    <div className="text-xs text-fg-mute">Fraud caught</div>
                    <div className="tabular text-risk-med font-semibold">{m.fraud_caught}</div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Fraud detection summary */}
      {dashboard?.fraud_metrics && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <KPICard
            tone="high"
            label="High-risk claims"
            value={dashboard.fraud_metrics.total_flagged ?? 0}
            icon={<ShieldAlert size={18} />}
          />
          <KPICard
            tone="med"
            label="Fraud rate"
            value={`${(dashboard.fraud_metrics.fraud_rate_pct ?? 0).toFixed(1)}%`}
            icon={<AlertTriangle size={18} />}
          />
          <KPICard
            tone="low"
            label="Total approved"
            value={formatCurrency(dashboard.settlement_metrics?.total_approved ?? 0)}
          />
          <KPICard
            tone="info"
            label="Approval rate"
            value={`${(dashboard.settlement_metrics?.approval_rate_pct ?? 0).toFixed(1)}%`}
            icon={<TrendingUp size={18} />}
          />
        </div>
      )}
    </div>
  )
}
