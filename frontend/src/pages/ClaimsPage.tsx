import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import { FileCheck, Plus, Search, X, ChevronRight, Filter } from 'lucide-react'
import { claimsAPI, type Claim, type ClaimCreatePayload } from '../api'
import { formatLabel, formatCurrency } from '../utils'
import { Button, Card, StatusBadge, RiskBar, EmptyState } from '../components/ui'

const DEFAULT_FORM: Record<string, string> = {
  policy_number: '',
  claim_type: 'auto',
  claimant_name: '',
  claimant_email: '',
  incident_date: new Date().toISOString().split('T')[0],
  incident_description: '',
  claimed_amount: '',
  coverage_type: 'collision',
  coverage_limit: '',
  deductible: '',
}

const QUICK_FILTERS = [
  { key: '', label: 'All' },
  { key: 'submitted', label: 'Submitted' },
  { key: 'under_review', label: 'Under review' },
  { key: 'pending_approval', label: 'Pending approval' },
  { key: 'approved', label: 'Approved' },
  { key: 'rejected', label: 'Rejected' },
  { key: 'fraud_flagged', label: 'Fraud flagged' },
] as const

export default function ClaimsPage() {
  const navigate = useNavigate()
  const [claims, setClaims] = useState<Claim[]>([])
  const [loading, setLoading] = useState(true)
  const [modal, setModal] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [form, setForm] = useState({ ...DEFAULT_FORM })
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<string>('')
  const [riskFilter, setRiskFilter] = useState<'' | 'high' | 'med' | 'low'>('')

  const load = async () => {
    try {
      setClaims((await claimsAPI.listClaims()).data ?? [])
    } catch {
      toast.error('Failed to load claims')
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => {
    load()
  }, [])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return claims.filter((c) => {
      const matchesQ =
        !q ||
        c.claim_number?.toLowerCase().includes(q) ||
        c.claimant_name?.toLowerCase().includes(q) ||
        c.policy_number?.toLowerCase().includes(q)
      const matchesS = !statusFilter || c.status === statusFilter
      const score = c.fraud_score ?? -1
      const matchesR =
        !riskFilter ||
        (riskFilter === 'high' && score > 0.6) ||
        (riskFilter === 'med' && score > 0.3 && score <= 0.6) ||
        (riskFilter === 'low' && score >= 0 && score <= 0.3)
      return matchesQ && matchesS && matchesR
    })
  }, [claims, search, statusFilter, riskFilter])

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>,
  ) => {
    setForm({ ...form, [e.target.name]: e.target.value })
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    try {
      const payload: ClaimCreatePayload & Record<string, any> = {
        policy_number: form.policy_number,
        claim_type: form.claim_type,
        claimed_amount: parseFloat(form.claimed_amount),
        incident_description: form.incident_description,
        claimant_name: form.claimant_name,
        claimant_email: form.claimant_email,
        coverage_type: form.coverage_type,
        coverage_limit: parseFloat(form.coverage_limit),
        deductible: parseFloat(form.deductible) || 0,
        incident_date: new Date(form.incident_date).toISOString(),
      }
      const res = await claimsAPI.createClaim(payload)
      setModal(false)
      setForm({ ...DEFAULT_FORM })
      toast.success(`Claim ${res.data.claim_number} created`)
      navigate(`/claims/${res.data.id}`)
    } catch {
      toast.error('Failed to create claim. Please check all fields.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="space-y-6 fade-in">
      <div className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-fg flex items-center gap-3">
            <FileCheck size={24} className="text-brand-300" />
            Insurance Claims
          </h1>
          <p className="text-sm text-fg-mute mt-1">
            Manage and review all claims · <span className="tabular text-fg">{claims.length}</span>{' '}
            total
          </p>
        </div>
        <Button
          variant="primary"
          size="md"
          leftIcon={<Plus size={14} />}
          onClick={() => setModal(true)}
        >
          Create new claim
        </Button>
      </div>

      {/* Filters */}
      <Card className="!p-4">
        <div className="flex flex-col lg:flex-row gap-3">
          <div className="relative flex-1">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-fg-dim" />
            <input
              type="text"
              placeholder="Search by claim #, claimant, or policy…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="form-input pl-9"
            />
          </div>
          <div className="flex items-center gap-2 overflow-x-auto">
            {QUICK_FILTERS.map((f) => (
              <button
                key={f.key}
                onClick={() => setStatusFilter(f.key)}
                className={`badge cursor-pointer whitespace-nowrap transition
                            ${statusFilter === f.key ? 'badge-brand' : 'badge-neutral'}`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
        <div className="flex items-center gap-2 mt-3 text-xs">
          <Filter size={11} className="text-fg-dim" />
          <span className="text-fg-mute">Risk:</span>
          {(['', 'high', 'med', 'low'] as const).map((r) => (
            <button
              key={r || 'all'}
              onClick={() => setRiskFilter(r)}
              className={`badge cursor-pointer transition
                          ${
                            riskFilter === r
                              ? r === 'high'
                                ? 'badge-high'
                                : r === 'med'
                                  ? 'badge-med'
                                  : r === 'low'
                                    ? 'badge-low'
                                    : 'badge-brand'
                              : 'badge-neutral'
                          }`}
            >
              {r === '' ? 'Any' : r === 'high' ? 'High' : r === 'med' ? 'Medium' : 'Low'}
            </button>
          ))}
          {(search || statusFilter || riskFilter) && (
            <button
              onClick={() => {
                setSearch('')
                setStatusFilter('')
                setRiskFilter('')
              }}
              className="ml-auto text-fg-dim hover:text-fg flex items-center gap-1"
            >
              <X size={11} /> Clear
            </button>
          )}
        </div>
      </Card>

      {/* Table */}
      <Card>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-fg">All claims</h2>
          {(search || statusFilter || riskFilter) && (
            <span className="text-xs text-fg-mute tabular">
              Showing {filtered.length} of {claims.length}
            </span>
          )}
        </div>
        {loading ? (
          <div className="space-y-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="skeleton h-12" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState
            title="No claims found"
            description={
              search || statusFilter || riskFilter
                ? 'Try adjusting your filters.'
                : 'Create your first claim to get started.'
            }
            action={
              !search &&
              !statusFilter &&
              !riskFilter && (
                <Button
                  variant="primary"
                  leftIcon={<Plus size={14} />}
                  onClick={() => setModal(true)}
                >
                  Create claim
                </Button>
              )
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Claim #</th>
                  <th>Claimant</th>
                  <th>Policy</th>
                  <th>Type</th>
                  <th className="text-right">Amount</th>
                  <th>Status</th>
                  <th className="w-48">Fraud score</th>
                  <th aria-label="open" />
                </tr>
              </thead>
              <tbody>
                {filtered.map((c) => (
                  <tr
                    key={c.id}
                    onClick={() => navigate(`/claims/${c.id}`)}
                    className="cursor-pointer"
                  >
                    <td className="font-mono-id text-brand-300">{c.claim_number}</td>
                    <td className="text-fg">{c.claimant_name ?? '—'}</td>
                    <td className="text-fg-mute font-mono-id text-xs">{c.policy_number ?? '—'}</td>
                    <td>
                      <span className="badge badge-neutral">{formatLabel(c.claim_type)}</span>
                    </td>
                    <td className="text-right tabular font-medium text-fg">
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

      {/* Modal */}
      {modal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)' }}
          onClick={() => !submitting && setModal(false)}
        >
          <div
            className="card-glass !p-0 w-full max-w-2xl max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between p-6 border-b border-border">
              <div>
                <h2 className="text-xl font-bold text-fg">New claim</h2>
                <p className="text-xs text-fg-mute mt-0.5">First Notice of Loss · FNOL</p>
              </div>
              <button
                onClick={() => !submitting && setModal(false)}
                aria-label="Close create-claim dialog"
                className="btn btn-sm btn-ghost"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="policy_number" className="form-label">
                    Policy number *
                  </label>
                  <input
                    id="policy_number"
                    name="policy_number"
                    required
                    value={form.policy_number}
                    onChange={handleChange}
                    placeholder="POL-2026-AUTO-001"
                    className="form-input"
                  />
                </div>
                <div>
                  <label htmlFor="claim_type" className="form-label">
                    Claim type *
                  </label>
                  <select
                    id="claim_type"
                    name="claim_type"
                    value={form.claim_type}
                    onChange={handleChange}
                    className="form-input"
                  >
                    <option value="auto">Auto</option>
                    <option value="property">Property</option>
                    <option value="health">Health</option>
                    <option value="life">Life</option>
                    <option value="liability">Liability</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="claimant_name" className="form-label">
                    Claimant name *
                  </label>
                  <input
                    id="claimant_name"
                    name="claimant_name"
                    required
                    value={form.claimant_name}
                    onChange={handleChange}
                    placeholder="Jane Doe"
                    className="form-input"
                  />
                </div>
                <div>
                  <label htmlFor="claimant_email" className="form-label">
                    Claimant email
                  </label>
                  <input
                    id="claimant_email"
                    name="claimant_email"
                    type="email"
                    value={form.claimant_email}
                    onChange={handleChange}
                    placeholder="jane@example.com"
                    className="form-input"
                  />
                </div>
                <div>
                  <label htmlFor="incident_date" className="form-label">
                    Incident date *
                  </label>
                  <input
                    id="incident_date"
                    name="incident_date"
                    type="date"
                    required
                    value={form.incident_date}
                    onChange={handleChange}
                    className="form-input"
                  />
                </div>
                <div>
                  <label htmlFor="claimed_amount" className="form-label">
                    Claimed amount ($) *
                  </label>
                  <input
                    id="claimed_amount"
                    name="claimed_amount"
                    type="number"
                    required
                    step="0.01"
                    min="0"
                    value={form.claimed_amount}
                    onChange={handleChange}
                    placeholder="0.00"
                    className="form-input"
                  />
                </div>
                <div className="md:col-span-2">
                  <label htmlFor="incident_description" className="form-label">
                    Incident description *
                  </label>
                  <textarea
                    id="incident_description"
                    name="incident_description"
                    required
                    rows={3}
                    value={form.incident_description}
                    onChange={handleChange}
                    placeholder="Describe the incident in detail…"
                    className="form-input"
                  />
                </div>
                <div>
                  <label htmlFor="coverage_type" className="form-label">
                    Coverage type *
                  </label>
                  <select
                    id="coverage_type"
                    name="coverage_type"
                    value={form.coverage_type}
                    onChange={handleChange}
                    className="form-input"
                  >
                    <option value="collision">Collision</option>
                    <option value="comprehensive">Comprehensive</option>
                    <option value="liability">Liability</option>
                    <option value="medical">Medical</option>
                    <option value="property_damage">Property damage</option>
                    <option value="structural">Structural</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="coverage_limit" className="form-label">
                    Coverage limit ($) *
                  </label>
                  <input
                    id="coverage_limit"
                    name="coverage_limit"
                    type="number"
                    required
                    step="0.01"
                    min="0"
                    value={form.coverage_limit}
                    onChange={handleChange}
                    placeholder="0.00"
                    className="form-input"
                  />
                </div>
                <div>
                  <label htmlFor="deductible" className="form-label">
                    Deductible ($)
                  </label>
                  <input
                    id="deductible"
                    name="deductible"
                    type="number"
                    step="0.01"
                    min="0"
                    value={form.deductible}
                    onChange={handleChange}
                    placeholder="0.00"
                    className="form-input"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-4 border-t border-border">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setModal(false)}
                  disabled={submitting}
                >
                  Cancel
                </Button>
                <Button type="submit" variant="primary" loading={submitting}>
                  Create claim
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
