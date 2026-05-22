import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { FileDown, Gavel, AlertTriangle, ShieldCheck, CircleAlert, Sparkles } from 'lucide-react'
import { claimsAPI } from '../api'
import { Card, Button, Badge } from './ui'

type Recommendation = {
  action: string
  detail: string
  urgency: 'critical' | 'high' | 'medium' | 'low' | string
}

type Preview = {
  claim_id: string
  claim_number: string
  fraud_score: number
  triggered_indicators: number
  cross_modal_contradictions: number
  has_call_transcript: boolean
  documents_count: number
  recommendation: Recommendation
}

interface Props {
  claimId: string
}

export default function ReportExport({ claimId }: Props) {
  const [preview, setPreview] = useState<Preview | null>(null)
  const [loading, setLoading] = useState(true)
  const [downloading, setDownloading] = useState(false)

  useEffect(() => {
    if (!claimId) return
    ;(async () => {
      try {
        setPreview((await claimsAPI.getRecommendation(claimId)).data)
      } catch (err) {
        console.error('Failed to load recommendation', err)
      } finally {
        setLoading(false)
      }
    })()
  }, [claimId])

  async function downloadPdf() {
    setDownloading(true)
    try {
      const res = await claimsAPI.downloadReportPdf(claimId)
      const blob = new Blob([res.data], { type: 'application/pdf' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      const disp = (res.headers?.['content-disposition'] as string | undefined) || ''
      const m = disp.match(/filename="?([^";]+)"?/)
      a.download = m?.[1] ?? `claimiq-report-${claimId}.pdf`
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
      toast.success('Report exported')
      try {
        setPreview((await claimsAPI.getRecommendation(claimId)).data)
      } catch {
        /* recommendation refresh is best-effort — keep the previous preview */
      }
    } catch {
      toast.error('Report export failed')
    } finally {
      setDownloading(false)
    }
  }

  const urgency = preview?.recommendation.urgency ?? 'low'
  const styles =
    urgency === 'critical'
      ? 'bg-risk-high/10 border-risk-high/30 text-risk-high'
      : urgency === 'high'
        ? 'bg-risk-med/10  border-risk-med/30  text-risk-med'
        : urgency === 'medium'
          ? 'bg-risk-med/5   border-risk-med/20  text-fg'
          : 'bg-risk-low/10 border-risk-low/30 text-risk-low'

  const Icon =
    urgency === 'critical'
      ? Gavel
      : urgency === 'high'
        ? AlertTriangle
        : urgency === 'medium'
          ? CircleAlert
          : ShieldCheck

  return (
    <Card>
      <div className="flex items-start justify-between gap-3 flex-wrap mb-4">
        <div>
          <h2 className="text-lg font-semibold text-fg flex items-center gap-2">
            <FileDown size={18} className="text-risk-low" />
            Approve / Investigate / Escalate
          </h2>
          <p className="text-xs text-fg-mute mt-1">
            One-click PDF with claim summary, transcript, OCR docs, fraud indicators, cross-modal
            contradictions, and audit trail.
          </p>
        </div>
        <Button
          variant="primary"
          size="md"
          onClick={downloadPdf}
          loading={downloading}
          disabled={!preview}
          leftIcon={<FileDown size={14} />}
        >
          Generate PDF report
        </Button>
      </div>

      {loading ? (
        <div className="skeleton h-32" />
      ) : !preview ? (
        <div className="text-sm text-fg-mute">No data.</div>
      ) : (
        <div className={`rounded-xl p-4 border ${styles}`}>
          <div className="flex items-start gap-3">
            <Icon size={22} className="shrink-0" />
            <div className="flex-1">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <p className="text-sm font-semibold text-fg">{preview.recommendation.action}</p>
                <Badge tone="brand">
                  <Sparkles size={11} /> Urgency · {urgency}
                </Badge>
              </div>
              <p className="text-sm text-fg-mute mt-1.5 leading-relaxed">
                {preview.recommendation.detail}
              </p>

              <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-2">
                <Stat label="Fraud score" value={`${Math.round(preview.fraud_score * 100)}%`} />
                <Stat label="Triggered" value={preview.triggered_indicators} />
                <Stat label="Voice↔doc conflicts" value={preview.cross_modal_contradictions} />
                <Stat label="Documents" value={preview.documents_count} />
              </div>
              {!preview.has_call_transcript && (
                <p className="text-[11px] text-fg-mute mt-3 flex items-center gap-1">
                  <CircleAlert size={11} /> Upload a call so the PDF includes a transcript section.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </Card>
  )
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-lg border border-border bg-bg-elev p-2">
      <div className="text-[10px] uppercase tracking-wider text-fg-mute">{label}</div>
      <div className="text-sm font-semibold tabular text-fg mt-0.5">{value}</div>
    </div>
  )
}
