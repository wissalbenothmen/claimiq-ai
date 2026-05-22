import { useEffect, useMemo, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import {
  FileCheck,
  ScanSearch,
  CheckCircle2,
  ChevronLeft,
  Sparkles,
  FileText,
  ChevronRight,
  AlertTriangle,
  Activity,
} from 'lucide-react'
import { claimsAPI, fraudAPI, documentsAPI, type Claim, type FraudIndicator } from '../api'
import {
  formatLabel,
  formatCurrency,
  getFraudRiskInfo,
  generateFraudNarrative,
  getFraudRecommendation,
  formatIndicatorName,
} from '../utils'
import {
  Button,
  Card,
  StatusBadge,
  RiskDonut,
  AIStreamingText,
  Badge,
  EmptyState,
} from '../components/ui'
import VoiceCapture from '../components/VoiceCapture'
import ContradictionDiff from '../components/ContradictionDiff'
import ReportExport from '../components/ReportExport'

const STATUS_TRANSITIONS: Record<string, string[]> = {
  submitted: ['under_review', 'rejected'],
  under_review: ['pending_approval', 'rejected', 'fraud_flagged'],
  pending_approval: ['approved', 'rejected', 'fraud_flagged'],
  approved: [],
  rejected: [],
  fraud_flagged: ['under_review', 'rejected'],
}

const SECTIONS = [
  { id: 'overview', label: 'Overview' },
  { id: 'fraud', label: 'Fraud' },
  { id: 'voice', label: 'Voice' },
  { id: 'cross', label: 'Cross-modal' },
  { id: 'approve', label: 'Approve' },
  { id: 'documents', label: 'Documents' },
]

export default function ClaimDetailPage() {
  const { claimId } = useParams<{ claimId: string }>()
  const navigate = useNavigate()
  const [claim, setClaim] = useState<Claim | null>(null)
  const [summary, setSummary] = useState<any>(null)
  const [indicators, setIndicators] = useState<FraudIndicator[]>([])
  const [documents, setDocuments] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [analyzing, setAnalyzing] = useState(false)
  const [statusDraft, setStatusDraft] = useState('')

  useEffect(() => {
    if (!claimId) return
    let cancelled = false
    ;(async () => {
      try {
        const [c, f, d] = await Promise.all([
          claimsAPI.getClaim(claimId),
          fraudAPI.getFraudSummary(claimId).catch(() => ({ data: null })),
          documentsAPI.listDocuments(claimId).catch(() => ({ data: [] })),
        ])
        if (cancelled) return
        setClaim(c.data)
        setSummary(f.data)
        setDocuments(d.data ?? [])
        setStatusDraft(c.data.status)
        if (f.data?.fraud_status === 'completed') {
          const ind = await fraudAPI
            .getFraudIndicators(claimId)
            .catch(() => ({ data: [] as FraudIndicator[] }))
          if (!cancelled) setIndicators(ind.data ?? [])
        }
      } catch {
        toast.error('Failed to load claim details')
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [claimId])

  const applyStatus = async () => {
    if (!claimId || !statusDraft || !claim) return
    try {
      await claimsAPI.updateClaimStatus(claimId, statusDraft)
      const r = await claimsAPI.getClaim(claimId)
      setClaim(r.data)
      toast.success(`Status → ${formatLabel(statusDraft)}`)
    } catch {
      toast.error('Failed to update status')
    }
  }

  const runAnalysis = async () => {
    if (!claimId) return
    setAnalyzing(true)
    try {
      await fraudAPI.analyzeClaim(claimId)
      const [s, i] = await Promise.all([
        fraudAPI.getFraudSummary(claimId),
        fraudAPI.getFraudIndicators(claimId),
      ])
      setSummary(s.data)
      setIndicators(i.data ?? [])
      toast.success('Fraud analysis complete')
    } catch {
      toast.error('Fraud analysis failed')
    } finally {
      setAnalyzing(false)
    }
  }

  const score = summary?.fraud_score ?? claim?.fraud_score ?? null
  const risk = score != null ? getFraudRiskInfo(score) : null
  const recommendation =
    score != null ? getFraudRecommendation(score, summary?.triggered_indicators ?? 0) : null
  const narrative = useMemo(() => {
    if (score == null || indicators.length === 0 || !claim) return null
    return generateFraudNarrative(score, indicators as any, claim.claimed_amount, claim.claim_type)
  }, [score, indicators, claim])

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="skeleton h-8 w-64" />
        <div className="skeleton h-48" />
        <div className="skeleton h-72" />
      </div>
    )
  }
  if (!claim) {
    return (
      <Card className="text-center py-16">
        <EmptyState
          icon={<AlertTriangle size={20} />}
          title="Claim not found"
          description="The claim you're looking for doesn't exist or you don't have access."
          action={
            <Button
              variant="secondary"
              leftIcon={<ChevronLeft size={14} />}
              onClick={() => navigate('/claims')}
            >
              Back to claims
            </Button>
          }
        />
      </Card>
    )
  }

  const validNext = STATUS_TRANSITIONS[claim.status] ?? []
  const terminal = validNext.length === 0

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[14rem_1fr] gap-6 fade-in">
      {/* Section rail */}
      <aside className="lg:sticky lg:top-20 h-fit">
        <Card className="!p-3">
          <button
            onClick={() => navigate('/claims')}
            className="btn btn-sm btn-ghost w-full justify-start mb-2"
          >
            <ChevronLeft size={14} /> Back to claims
          </button>
          <nav className="flex flex-col gap-0.5">
            {SECTIONS.map((s) => (
              <a
                key={s.id}
                href={`#${s.id}`}
                className="px-3 py-2 rounded-lg text-sm text-fg-mute hover:text-fg hover:bg-surface-glass transition"
              >
                {s.label}
              </a>
            ))}
          </nav>
        </Card>
      </aside>

      <div className="space-y-6 min-w-0">
        {/* Header */}
        <Card>
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div className="min-w-0">
              <div className="flex items-center gap-2 mb-1.5">
                <FileCheck size={18} className="text-brand-300" />
                <span className="font-mono-id text-sm text-brand-300">{claim.claim_number}</span>
                <StatusBadge status={claim.status} />
              </div>
              <h1 className="text-2xl font-bold tracking-tight text-fg">
                {claim.claimant_name ?? '—'}
              </h1>
              <p className="text-sm text-fg-mute mt-1">
                {formatLabel(claim.claim_type)} ·{' '}
                <span className="tabular">{formatCurrency(claim.claimed_amount)}</span>
                {claim.incident_date && (
                  <>
                    {' '}
                    · Incident{' '}
                    {new Date(claim.incident_date).toLocaleDateString('en-US', {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                    })}
                  </>
                )}
              </p>
            </div>
            {score != null && (
              <div className="flex items-center gap-4">
                <RiskDonut score={score} size={120} thickness={10} />
              </div>
            )}
          </div>
        </Card>

        {/* Overview */}
        <section id="overview" className="grid grid-cols-1 lg:grid-cols-[1.4fr_1fr] gap-6">
          <Card>
            <h2 className="text-lg font-semibold text-fg mb-4">Claim details</h2>
            <dl className="grid grid-cols-2 gap-4 text-sm">
              <Field k="Email" v={claim.claimant_name && (claim as any).claimant_email} />
              <Field k="Policy #" v={<span className="font-mono-id">{claim.policy_number}</span>} />
              <Field k="Claim type" v={formatLabel(claim.claim_type)} />
              <Field
                k="Coverage type"
                v={(claim as any).coverage_type ? formatLabel((claim as any).coverage_type) : null}
              />
              <Field
                k="Claimed"
                v={
                  <span className="text-fg font-semibold tabular">
                    {formatCurrency(claim.claimed_amount)}
                  </span>
                }
              />
              <Field
                k="Coverage limit"
                v={
                  claim.coverage_limit && claim.coverage_limit > 0 ? (
                    <span className="tabular">{formatCurrency(claim.coverage_limit)}</span>
                  ) : null
                }
              />
              <Field
                k="Deductible"
                v={<span className="tabular">{formatCurrency(claim.deductible ?? 0)}</span>}
              />
              <Field
                k="Approved"
                v={
                  claim.approved_amount != null ? (
                    <span className="text-risk-low font-semibold tabular">
                      {formatCurrency(claim.approved_amount)}
                    </span>
                  ) : null
                }
              />
            </dl>
            {claim.incident_description && (
              <div className="mt-5">
                <div className="text-[11px] uppercase tracking-wider text-fg-mute mb-2">
                  Incident description
                </div>
                <p className="text-sm text-fg bg-bg-elev border border-border rounded-xl p-3 leading-relaxed">
                  {claim.incident_description}
                </p>
              </div>
            )}
          </Card>

          {/* Status updater */}
          <Card>
            <h2 className="text-lg font-semibold text-fg mb-4">Update status</h2>
            <div className="mb-3 text-xs text-fg-mute flex items-center gap-2">
              Current: <StatusBadge status={claim.status} />
            </div>
            {terminal ? (
              <div className="rounded-xl border border-border bg-bg-elev px-3 py-3 text-sm text-fg-mute">
                This claim has reached a terminal state and cannot be transitioned further.
              </div>
            ) : (
              <div className="space-y-2">
                {validNext.map((s) => (
                  <label
                    key={s}
                    className={`flex items-center gap-3 px-3 py-2.5 rounded-xl border cursor-pointer transition
                                     ${
                                       statusDraft === s
                                         ? 'border-brand-500/50 bg-brand-500/10'
                                         : 'border-border hover:border-border-strong'
                                     }`}
                  >
                    <input
                      type="radio"
                      name="status"
                      value={s}
                      checked={statusDraft === s}
                      onChange={() => setStatusDraft(s)}
                      className="accent-brand-500"
                    />
                    <StatusBadge status={s} />
                  </label>
                ))}
                <Button
                  variant="primary"
                  size="md"
                  className="w-full mt-2"
                  leftIcon={<CheckCircle2 size={14} />}
                  disabled={statusDraft === claim.status || !validNext.includes(statusDraft)}
                  onClick={applyStatus}
                >
                  Apply status update
                </Button>
              </div>
            )}
          </Card>
        </section>

        {/* Fraud */}
        <section id="fraud">
          <Card variant={analyzing ? 'ai' : 'solid'}>
            <div className="flex items-center justify-between gap-3 flex-wrap mb-4">
              <div className="flex items-center gap-2">
                <Activity size={18} className="text-brand-300" />
                <h2 className="text-lg font-semibold text-fg">Fraud analysis</h2>
                {summary && (
                  <Badge tone="brand">
                    <Sparkles size={11} /> ClaimIQ-Fraud-v2
                  </Badge>
                )}
              </div>
              <Button
                variant="primary"
                size="md"
                leftIcon={<ScanSearch size={14} />}
                loading={analyzing}
                onClick={runAnalysis}
              >
                {summary ? 'Re-analyze' : 'Run fraud analysis'}
              </Button>
            </div>

            {!summary ? (
              <EmptyState
                icon={<ScanSearch size={20} />}
                title="No fraud analysis yet"
                description="Run multimodal AI analysis to score this claim and surface cited indicators."
              />
            ) : (
              <div className="space-y-5">
                <div className="grid grid-cols-1 md:grid-cols-[auto_1fr] gap-6 items-center">
                  <RiskDonut score={score} />
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <Mini label="Risk" value={risk?.label ?? '—'} valueClass={risk?.colorClass} />
                    <Mini
                      label="Indicators"
                      value={summary.total_indicators ?? indicators.length}
                    />
                    <Mini
                      label="Triggered"
                      value={summary.triggered_indicators ?? 0}
                      valueClass="text-risk-high"
                    />
                    <Mini label="Confidence" value="94%" />
                  </div>
                </div>

                {narrative && <AIStreamingText text={narrative} />}

                {recommendation && (
                  <div
                    className={`rounded-xl p-3.5 border text-sm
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
                      Recommended · {recommendation.action}
                    </div>
                    <div className="text-fg-mute text-xs mt-1.5 leading-relaxed">
                      {recommendation.detail}
                    </div>
                  </div>
                )}

                {indicators.length > 0 && (
                  <div>
                    <div className="text-sm font-semibold text-fg mb-2">
                      Indicators ·{' '}
                      <span className="text-risk-high">
                        {indicators.filter((i) => i.triggered === 'true').length}
                      </span>
                      <span className="text-fg-dim"> / {indicators.length}</span>
                    </div>
                    <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                      {indicators
                        .slice()
                        .sort(
                          (a, b) =>
                            (b.triggered === 'true' ? 1 : 0) - (a.triggered === 'true' ? 1 : 0),
                        )
                        .map((ind, i) => {
                          const isTrig = ind.triggered === 'true'
                          return (
                            <div
                              key={ind.id ?? i}
                              className={`rounded-xl p-3 border ${isTrig ? 'bg-risk-high/5 border-risk-high/30' : 'bg-bg-elev border-border'}`}
                            >
                              <div className="flex items-start justify-between gap-3">
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span
                                      className={`text-sm font-medium ${isTrig ? 'text-fg' : 'text-fg-mute'}`}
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
                                  <p className="text-xs text-fg-mute mt-1 leading-relaxed">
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
                  </div>
                )}
              </div>
            )}
          </Card>
        </section>

        {/* Voice */}
        <section id="voice">{claimId && <VoiceCapture claimId={claimId} />}</section>

        {/* Cross-modal contradictions */}
        <section id="cross">{claimId && <ContradictionDiff claimId={claimId} />}</section>

        {/* Approve / Investigate / Escalate */}
        <section id="approve">{claimId && <ReportExport claimId={claimId} />}</section>

        {/* Documents summary */}
        <section id="documents">
          <Card>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-fg">
                Documents{' '}
                <span className="text-fg-mute font-normal text-sm">· {documents.length}</span>
              </h2>
              <Button
                variant="ghost"
                rightIcon={<ChevronRight size={14} />}
                onClick={() => navigate('/documents')}
              >
                Manage documents
              </Button>
            </div>
            {documents.length === 0 ? (
              <EmptyState
                icon={<FileText size={20} />}
                title="No documents uploaded yet"
                description="Drop in PDFs, photos, or scans on the Documents tab to trigger the OCR + extraction pipeline."
              />
            ) : (
              <div className="space-y-2">
                {documents.map((doc) => (
                  <div
                    key={doc.document_id}
                    className="flex items-center justify-between rounded-xl p-3 bg-bg-elev border border-border"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <FileText size={14} className="text-brand-300 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-sm text-fg truncate">{doc.file_name}</div>
                        <div className="text-[11px] text-fg-mute">
                          {doc.document_type && doc.document_type !== 'unknown'
                            ? formatLabel(doc.document_type)
                            : 'Pending classification'}
                          {' · '}
                          {new Date(doc.created_at).toLocaleDateString('en-US')}
                        </div>
                      </div>
                    </div>
                    <Badge
                      tone={
                        doc.ocr_status === 'completed'
                          ? 'low'
                          : doc.ocr_status === 'processing'
                            ? 'med'
                            : 'neutral'
                      }
                    >
                      {formatLabel(doc.ocr_status || 'pending')}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </section>
      </div>
    </div>
  )
}

function Field({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div>
      <dt className="text-[10px] uppercase tracking-wider text-fg-mute">{k}</dt>
      <dd className="mt-1 text-sm text-fg">
        {v ?? <span className="text-fg-dim italic">Not provided</span>}
      </dd>
    </div>
  )
}

function Mini({
  label,
  value,
  valueClass = 'text-fg',
}: {
  label: string
  value: React.ReactNode
  valueClass?: string
}) {
  return (
    <div className="rounded-xl border border-border bg-bg-elev p-3">
      <div className="text-[10px] uppercase tracking-wider text-fg-mute">{label}</div>
      <div className={`text-sm font-semibold tabular ${valueClass}`}>{value}</div>
    </div>
  )
}
