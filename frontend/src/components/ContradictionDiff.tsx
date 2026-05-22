import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { GitCompareArrows, ArrowLeftRight, AlertTriangle, Sparkles } from 'lucide-react'
import { fraudAPI } from '../api'
import { Card, Button, Badge, EmptyState } from './ui'

type Severity = 'high' | 'medium' | 'low'

type Contradiction = {
  indicator_id?: string
  rule_name?: string
  type?: string | null
  description: string
  severity: Severity | string
  confidence: number
  voice_evidence: string
  document_evidence: string
  document_id?: string | null
  document_file_name?: string | null
  document_type?: string | null
  fallback?: boolean
}

interface Props {
  claimId: string
}

export default function ContradictionDiff({ claimId }: Props) {
  const [items, setItems] = useState<Contradiction[]>([])
  const [loading, setLoading] = useState(true)
  const [running, setRunning] = useState(false)
  const [status, setStatus] = useState<string | null>(null)

  useEffect(() => {
    if (!claimId) return
    ;(async () => {
      try {
        setItems((await fraudAPI.listContradictions(claimId)).data)
      } catch (err) {
        console.error('Failed to load contradictions', err)
      } finally {
        setLoading(false)
      }
    })()
  }, [claimId])

  async function run() {
    setRunning(true)
    setStatus(null)
    try {
      const res = await fraudAPI.crossValidate(claimId)
      const body = res.data
      if (body.status === 'no_transcript') {
        setStatus('Upload a call recording first — no transcript to compare yet.')
        toast.error('No transcript yet')
      } else if (body.status === 'no_documents') {
        setStatus('Upload at least one claim document before running cross-validation.')
        toast.error('No documents yet')
      } else {
        setStatus(
          `Checked ${body.documents_checked} document(s) · found ${body.contradictions.length} contradiction(s).`,
        )
        const listed = await fraudAPI.listContradictions(claimId)
        setItems(listed.data)
        if (body.contradictions.length > 0) toast.success('Contradictions surfaced')
        else toast.success('No contradictions detected')
      }
    } catch {
      toast.error('Cross-validation failed')
    } finally {
      setRunning(false)
    }
  }

  const sevTone = (s: string): 'high' | 'med' | 'low' | 'neutral' => {
    const n = s.toLowerCase()
    if (n === 'high') return 'high'
    if (n === 'medium') return 'med'
    if (n === 'low') return 'low'
    return 'neutral'
  }

  return (
    <Card variant={running ? 'ai' : 'solid'}>
      <div className="flex items-start justify-between gap-3 flex-wrap mb-4">
        <div>
          <h2 className="text-lg font-semibold text-fg flex items-center gap-2">
            <GitCompareArrows size={18} className="text-risk-high" />
            Voice ↔ Document contradictions
          </h2>
          <p className="text-xs text-fg-mute mt-1 flex items-center gap-1.5">
            <Sparkles size={11} className="text-brand-300" />
            GPT-4.1 Mini compares claimant statements vs OCR-extracted fields
          </p>
        </div>
        <Button
          variant="primary"
          size="md"
          onClick={run}
          loading={running}
          leftIcon={<ArrowLeftRight size={14} />}
        >
          Run cross-validation
        </Button>
      </div>

      {status && (
        <div className="mb-3 rounded-xl px-3 py-2.5 text-sm bg-brand-500/10 border border-brand-500/30 text-brand-300">
          {status}
        </div>
      )}

      {loading ? (
        <div className="space-y-2">
          <div className="skeleton h-20" />
          <div className="skeleton h-20" />
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<GitCompareArrows size={20} />}
          title="No contradictions surfaced yet"
          description="Upload a call recording and at least one document, then run cross-validation."
        />
      ) : (
        <ul className="space-y-3">
          {items.map((c) => (
            <li
              key={c.indicator_id ?? `${c.voice_evidence}-${c.document_evidence}`}
              className="rounded-xl p-4 border border-risk-high/30 bg-risk-high/5"
            >
              <div className="flex items-center justify-between mb-2 flex-wrap gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <Badge tone={sevTone(c.severity)}>{c.severity}</Badge>
                  {c.type && <Badge tone="neutral">{c.type}</Badge>}
                  <span className="text-xs text-fg-mute">
                    confidence <span className="tabular">{Math.round(c.confidence * 100)}%</span>
                  </span>
                  {c.fallback && (
                    <span className="text-xs text-fg-mute flex items-center gap-1">
                      <AlertTriangle size={11} /> heuristic fallback
                    </span>
                  )}
                </div>
                {c.document_file_name && (
                  <span className="text-xs text-fg-dim font-mono-id">{c.document_file_name}</span>
                )}
              </div>
              <p className="text-sm text-fg mb-3 leading-relaxed">{c.description}</p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                <Evidence label="Voice · claimant" tone="info" text={c.voice_evidence} />
                <Evidence label="Document" tone="med" text={c.document_evidence} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

function Evidence({ label, tone, text }: { label: string; tone: 'info' | 'med'; text: string }) {
  const cls =
    tone === 'info' ? 'bg-sky-500/5 border-sky-500/20' : 'bg-amber-500/5 border-amber-500/20'
  const lc = tone === 'info' ? 'text-sky-300' : 'text-amber-300'
  return (
    <div className={`rounded-xl border p-3 ${cls}`}>
      <div className={`text-[10px] uppercase tracking-wider font-semibold mb-1 ${lc}`}>{label}</div>
      <p className="text-sm text-fg leading-relaxed">
        {text || <span className="italic text-fg-dim">—</span>}
      </p>
    </div>
  )
}
