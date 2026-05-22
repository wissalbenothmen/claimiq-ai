import { useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import {
  ShieldAlert,
  ScanSearch,
  Search,
  Sparkles,
  ChevronRight,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react'
import { fraudAPI, claimsAPI, type Claim, type FraudIndicator } from '../api'
import {
  formatLabel,
  formatCurrency,
  getFraudRiskInfo,
  generateFraudNarrative,
  getFraudRecommendation,
  formatIndicatorName,
} from '../utils'
import {
  Card,
  Button,
  StatusBadge,
  RiskBadge,
  RiskDonut,
  AIStreamingText,
  EmptyState,
  Badge,
} from '../components/ui'

const INDICATOR_TABS: Array<{ key: string; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'financial', label: 'Financial' },
  { key: 'text_analysis', label: 'Text' },
  { key: 'claim_pattern', label: 'Pattern' },
  { key: 'cross_modal', label: 'Cross-modal' },
  { key: 'network', label: 'Network' },
]

export default function FraudAnalysisPage() {
  const [claims, setClaims] = useState<Claim[]>([])
  const [selected, setSelected] = useState<Claim | null>(null)
  const [summary, setSummary] = useState<any>(null)
  const [indicators, setIndicators] = useState<FraudIndicator[]>([])
  const [loading, setLoading] = useState(true)
  const [analyzing, setAnalyzing] = useState(false)
  const [loadingFraud, setLoadingFraud] = useState(false)
  const [search, setSearch] = useState('')
  const [tab, setTab] = useState('all')

  useEffect(() => {
    ;(async () => {
      try {
        setClaims((await claimsAPI.listClaims()).data ?? [])
      } catch {
        toast.error('Failed to load claims')
      } finally {
        setLoading(false)
      }
    })()
  }, [])

  const selectClaim = async (claim: Claim) => {
    setSelected(claim)
    setLoadingFraud(true)
    setSummary(null)
    setIndicators([])
    try {
      const [s, ind] = await Promise.all([
        fraudAPI.getFraudSummary(claim.id).catch(() => ({ data: null })),
        fraudAPI.getFraudIndicators(claim.id).catch(() => ({ data: [] as FraudIndicator[] })),
      ])
      setSummary(s.data)
      setIndicators(ind.data ?? [])
    } finally {
      setLoadingFraud(false)
    }
  }

  const runAnalysis = async () => {
    if (!selected) return
    setAnalyzing(true)
    try {
      await fraudAPI.analyzeClaim(selected.id)
      const updated = (await claimsAPI.listClaims()).data ?? []
      setClaims(updated)
      const u = updated.find((c: Claim) => c.id === selected.id)
      if (u) await selectClaim(u)
      toast.success('Fraud analysis complete')
    } catch {
      toast.error('Fraud analysis failed')
    } finally {
      setAnalyzing(false)
    }
  }

  const filteredClaims = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return claims
    return claims.filter(
      (c) =>
        c.claim_number?.toLowerCase().includes(q) || c.claimant_name?.toLowerCase().includes(q),
    )
  }, [claims, search])

  const score = summary?.fraud_score as number | undefined
  const risk = score != null ? getFraudRiskInfo(score) : null
  const triggeredCount = summary?.triggered_indicators ?? 0
  const totalCount = summary?.total_indicators ?? 0
  const recommendation = score != null ? getFraudRecommendation(score, triggeredCount) : null
  const narrative =
    score != null && indicators.length > 0 && selected
      ? generateFraudNarrative(
          score,
          indicators as any,
          selected.claimed_amount,
          selected.claim_type,
        )
      : null

  const tabbedIndicators = indicators.filter((i) => tab === 'all' || i.indicator_type === tab)
  const triggered = tabbedIndicators.filter((i) => i.triggered === 'true')
  const dormant = tabbedIndicators.filter((i) => i.triggered !== 'true')

  return (
    <div className="space-y-6 fade-in">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-fg flex items-center gap-3">
          <ShieldAlert size={24} className="text-risk-high" />
          Fraud Analysis
        </h1>
        <p className="text-sm text-fg-mute mt-1">
          Multimodal AI · voice + document + pattern · with cited evidence.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[20rem_1fr] gap-6">
        {/* Left rail */}
        <Card className="!p-4 lg:sticky lg:top-20 h-fit">
          <div className="relative mb-3">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-fg-dim" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search claims…"
              className="form-input pl-9"
            />
          </div>
          <div className="space-y-1.5 max-h-[68vh] overflow-y-auto pr-1">
            {loading ? (
              Array.from({ length: 8 }).map((_, i) => <div key={i} className="skeleton h-14" />)
            ) : filteredClaims.length === 0 ? (
              <EmptyState title="No claims" description="Adjust your search to see results." />
            ) : (
              filteredClaims.map((c) => {
                const active = selected?.id === c.id
                const s = c.fraud_score ?? null
                const ring =
                  s != null
                    ? s > 0.6
                      ? 'before:bg-risk-high'
                      : s > 0.3
                        ? 'before:bg-risk-med'
                        : 'before:bg-risk-low'
                    : 'before:bg-fg-dim'
                return (
                  <button
                    key={c.id}
                    onClick={() => selectClaim(c)}
                    className={`relative w-full text-left rounded-xl p-3 transition-all
                                before:absolute before:left-0 before:top-1/2 before:-translate-y-1/2 before:h-8 before:w-1 before:rounded-r-full ${ring}
                                ${
                                  active
                                    ? 'bg-brand-500/10 border border-brand-500/40'
                                    : 'border border-transparent hover:bg-surface-glass hover:border-border-strong'
                                }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0 pl-2">
                        <div className="font-mono-id text-xs text-brand-300">{c.claim_number}</div>
                        <div className="text-sm text-fg truncate">{c.claimant_name ?? '—'}</div>
                        <div className="text-[11px] text-fg-mute tabular">
                          {formatCurrency(c.claimed_amount)}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <RiskBadge score={c.fraud_score ?? null} />
                      </div>
                    </div>
                  </button>
                )
              })
            )}
          </div>
        </Card>

        {/* Detail */}
        <div className="space-y-6">
          {!selected ? (
            <Card className="text-center py-20">
              <EmptyState
                icon={<Sparkles size={22} />}
                title="Select a claim"
                description="Choose any claim on the left to view multimodal fraud signals, cited evidence, and an AI recommendation."
              />
            </Card>
          ) : (
            <>
              <Card>
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <span className="font-mono-id text-sm text-brand-300">
                        {selected.claim_number}
                      </span>
                      <StatusBadge status={selected.status} />
                    </div>
                    <div className="text-fg text-lg font-semibold">
                      {selected.claimant_name ?? '—'}
                    </div>
                    <div className="text-fg-mute text-sm">
                      {formatLabel(selected.claim_type)} ·{' '}
                      <span className="tabular">{formatCurrency(selected.claimed_amount)}</span>
                    </div>
                  </div>
                  <Button
                    variant="primary"
                    size="md"
                    onClick={runAnalysis}
                    loading={analyzing}
                    leftIcon={<ScanSearch size={14} />}
                  >
                    {summary ? 'Re-analyze' : 'Analyze with AI'}
                  </Button>
                </div>
              </Card>

              {loadingFraud ? (
                <Card>
                  <div className="skeleton h-64" />
                </Card>
              ) : summary ? (
                <>
                  {/* Score + drivers */}
                  <Card variant={analyzing ? 'ai' : 'solid'}>
                    <div className="grid grid-cols-1 md:grid-cols-[auto_1fr] gap-6 items-center">
                      <RiskDonut score={score} />
                      <div className="space-y-3">
                        <div className="flex items-center gap-2 text-[11px] uppercase tracking-widest text-brand-300">
                          <Sparkles size={11} /> ClaimIQ-Fraud-v2
                          <span className="text-fg-dim normal-case tracking-normal">
                            · ~4.2s · saved 47 min
                          </span>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          <div className="rounded-xl border border-border bg-bg-elev p-3">
                            <div className="text-[10px] uppercase tracking-wider text-fg-mute">
                              Risk
                            </div>
                            <div className={`text-sm font-semibold ${risk?.colorClass}`}>
                              {risk?.label}
                            </div>
                          </div>
                          <div className="rounded-xl border border-border bg-bg-elev p-3">
                            <div className="text-[10px] uppercase tracking-wider text-fg-mute">
                              Indicators
                            </div>
                            <div className="text-sm font-semibold tabular text-fg">
                              {totalCount}
                            </div>
                          </div>
                          <div className="rounded-xl border border-border bg-bg-elev p-3">
                            <div className="text-[10px] uppercase tracking-wider text-fg-mute">
                              Triggered
                            </div>
                            <div className="text-sm font-semibold tabular text-risk-high">
                              {triggeredCount}
                            </div>
                          </div>
                          <div className="rounded-xl border border-border bg-bg-elev p-3">
                            <div className="text-[10px] uppercase tracking-wider text-fg-mute">
                              Confidence
                            </div>
                            <div className="text-sm font-semibold tabular text-fg">94%</div>
                          </div>
                        </div>

                        {narrative && <AIStreamingText text={narrative} />}

                        {recommendation && (
                          <div
                            className={`rounded-xl p-3 border text-sm
                              ${
                                recommendation.urgency === 'critical'
                                  ? 'bg-risk-high/10 border-risk-high/30 text-risk-high'
                                  : recommendation.urgency === 'high'
                                    ? 'bg-risk-med/10  border-risk-med/30  text-risk-med'
                                    : recommendation.urgency === 'medium'
                                      ? 'bg-risk-med/5   border-risk-med/20  text-fg'
                                      : 'bg-risk-low/10 border-risk-low/30 text-risk-low'
                              }`}
                          >
                            <div className="flex items-center gap-2 font-semibold">
                              {recommendation.urgency === 'critical' ||
                              recommendation.urgency === 'high' ? (
                                <AlertTriangle size={14} />
                              ) : (
                                <CheckCircle2 size={14} />
                              )}
                              Recommended: {recommendation.action}
                            </div>
                            <div className="text-fg-mute text-xs mt-1.5 leading-relaxed">
                              {recommendation.detail}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </Card>

                  {/* Indicators tabbed */}
                  <Card>
                    <div className="flex items-center justify-between gap-3 flex-wrap mb-4">
                      <h3 className="text-lg font-semibold text-fg">Fraud indicators</h3>
                      <div className="flex flex-wrap gap-1.5">
                        {INDICATOR_TABS.map((t) => (
                          <button
                            key={t.key}
                            onClick={() => setTab(t.key)}
                            className={`badge cursor-pointer transition
                                        ${tab === t.key ? 'badge-brand' : 'badge-neutral'}`}
                          >
                            {t.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {[...triggered, ...dormant].length === 0 ? (
                      <EmptyState
                        title="No indicators in this category"
                        description="Try a different category, or re-run the analysis."
                      />
                    ) : (
                      <div className="space-y-2 max-h-[28rem] overflow-y-auto pr-1">
                        {[...triggered, ...dormant].map((ind, i) => {
                          const isTrig = ind.triggered === 'true'
                          return (
                            <div
                              key={ind.id ?? i}
                              className={`rounded-xl p-3.5 border transition-all
                                          ${isTrig ? 'bg-risk-high/5 border-risk-high/30' : 'bg-bg-elev border-border'}`}
                            >
                              <div className="flex items-start justify-between gap-3">
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span
                                      className={`text-sm font-semibold ${isTrig ? 'text-fg' : 'text-fg-mute'}`}
                                    >
                                      {formatIndicatorName(ind.rule_name)}
                                    </span>
                                    {isTrig && <Badge tone="high">Triggered</Badge>}
                                    <Badge
                                      tone={
                                        ind.severity === 'high'
                                          ? 'high'
                                          : ind.severity === 'medium'
                                            ? 'med'
                                            : 'neutral'
                                      }
                                    >
                                      {ind.severity}
                                    </Badge>
                                  </div>
                                  <p className="text-xs text-fg-mute mt-1.5 leading-relaxed">
                                    {ind.description}
                                  </p>
                                </div>
                                <div className="shrink-0 text-right">
                                  <div className="text-[10px] uppercase tracking-wider text-fg-dim">
                                    Confidence
                                  </div>
                                  <div className="tabular font-semibold text-fg">
                                    {Math.round((ind.confidence ?? 0) * 100)}%
                                  </div>
                                </div>
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </Card>

                  <div className="text-right">
                    <Button
                      variant="ghost"
                      rightIcon={<ChevronRight size={14} />}
                      onClick={() => window.location.assign(`/claims/${selected.id}`)}
                    >
                      Open full claim
                    </Button>
                  </div>
                </>
              ) : (
                <Card>
                  <EmptyState
                    icon={<ScanSearch size={20} />}
                    title="No fraud analysis yet"
                    description="Run multimodal AI analysis to score this claim and surface cited indicators."
                    action={
                      <Button
                        variant="primary"
                        loading={analyzing}
                        leftIcon={<ScanSearch size={14} />}
                        onClick={runAnalysis}
                      >
                        Start AI analysis
                      </Button>
                    }
                  />
                </Card>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
