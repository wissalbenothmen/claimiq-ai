import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import {
  FolderOpen,
  Upload,
  FileText,
  FileCheck2,
  ScanLine,
  Sparkles,
  Search,
  ImageIcon,
  AlertCircle,
} from 'lucide-react'
import { documentsAPI, claimsAPI, type Claim } from '../api'
import { formatLabel, formatCurrency } from '../utils'
import { Card, Button, Badge, EmptyState, AIStreamingText } from '../components/ui'

interface DocItem {
  document_id: string
  file_name: string
  document_type?: string
  classification?: string
  ocr_status?: 'completed' | 'processing' | 'pending' | 'failed'
  ocr_confidence?: number
  ocr_extracted_data?: Record<string, any> | null
  created_at: string
  file_size_bytes?: number
}

const ACCEPT = '.pdf,.jpg,.jpeg,.png,.gif,.tiff'
const MAX_BYTES = 50 * 1024 * 1024

export default function DocumentsPage() {
  const [claims, setClaims] = useState<Claim[]>([])
  const [selected, setSelected] = useState<Claim | null>(null)
  const [documents, setDocuments] = useState<DocItem[]>([])
  const [loading, setLoading] = useState(true)
  const [dragging, setDragging] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [search, setSearch] = useState('')
  const [active, setActive] = useState<DocItem | null>(null)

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

  const selectClaim = async (c: Claim) => {
    setSelected(c)
    setActive(null)
    setDocuments([])
    try {
      const r = await documentsAPI.listDocuments(c.id)
      setDocuments(r.data ?? [])
    } catch {
      toast.error('Failed to load documents')
    }
  }

  const upload = async (files: FileList | null) => {
    if (!files || !selected) return
    const arr = Array.from(files)
    const oversize = arr.find((f) => f.size > MAX_BYTES)
    if (oversize) {
      toast.error(`File "${oversize.name}" exceeds 50 MB limit`)
      return
    }
    setUploading(true)
    try {
      await Promise.all(arr.map((f) => documentsAPI.uploadDocument(selected.id, f)))
      await selectClaim(selected)
      toast.success(`${arr.length > 1 ? `${arr.length} documents` : `"${arr[0].name}"`} uploaded`)
    } catch {
      toast.error('Upload failed. Please try again.')
    } finally {
      setUploading(false)
    }
  }

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault()
    setDragging(false)
    upload(e.dataTransfer.files)
  }

  const filteredClaims = claims.filter((c) => {
    const q = search.toLowerCase()
    return (
      !q || c.claim_number?.toLowerCase().includes(q) || c.claimant_name?.toLowerCase().includes(q)
    )
  })

  return (
    <div className="space-y-6 fade-in">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-fg flex items-center gap-3">
          <FolderOpen size={24} className="text-brand-300" />
          Documents & OCR
        </h1>
        <p className="text-sm text-fg-mute mt-1">
          Drop in PDFs, photos, or scans. AI classifies, extracts, and cross-validates against the
          claim.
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
              Array.from({ length: 7 }).map((_, i) => <div key={i} className="skeleton h-14" />)
            ) : filteredClaims.length === 0 ? (
              <EmptyState title="No claims" description="Adjust your search." />
            ) : (
              filteredClaims.map((c) => {
                const active = selected?.id === c.id
                return (
                  <button
                    key={c.id}
                    onClick={() => selectClaim(c)}
                    className={`w-full text-left rounded-xl p-3 transition-all border
                              ${
                                active
                                  ? 'bg-brand-500/10 border-brand-500/40'
                                  : 'border-transparent hover:bg-surface-glass hover:border-border-strong'
                              }`}
                  >
                    <div className="font-mono-id text-xs text-brand-300">{c.claim_number}</div>
                    <div className="text-sm text-fg truncate">{c.claimant_name ?? '—'}</div>
                    <div className="text-[11px] text-fg-mute tabular">
                      {formatCurrency(c.claimed_amount)}
                    </div>
                  </button>
                )
              })
            )}
          </div>
        </Card>

        {/* Right */}
        <div className="space-y-6">
          {!selected ? (
            <Card className="text-center py-16">
              <EmptyState
                icon={<FileText size={22} />}
                title="Select a claim to manage documents"
                description="Choose a claim on the left, then drop in PDFs, photos, or scans. Our OCR pipeline classifies and extracts fields automatically."
              />
            </Card>
          ) : (
            <>
              {/* Upload zone */}
              <Card
                onDrop={onDrop}
                onDragOver={(e) => {
                  e.preventDefault()
                  setDragging(true)
                }}
                onDragLeave={() => setDragging(false)}
                className={`!p-0 border-2 border-dashed transition-colors
                           ${
                             dragging
                               ? 'border-brand-400 bg-brand-500/5'
                               : 'border-border hover:border-border-strong'
                           }`}
              >
                <label
                  htmlFor="file-upload"
                  className="cursor-pointer block text-center py-10 px-6"
                >
                  <input
                    id="file-upload"
                    type="file"
                    multiple
                    onChange={(e) => upload(e.target.files)}
                    className="sr-only"
                    accept={ACCEPT}
                  />
                  {uploading ? (
                    <>
                      <div className="mx-auto mb-3 inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-500/15 border border-brand-500/30">
                        <ScanLine size={26} className="text-brand-300 animate-pulse" />
                      </div>
                      <p className="font-semibold text-fg">Uploading & classifying…</p>
                      <p className="text-xs text-fg-mute mt-1">
                        AI will extract fields and run cross-validation
                      </p>
                    </>
                  ) : (
                    <>
                      <div className="mx-auto mb-3 inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-500/10 border border-brand-500/20">
                        <Upload size={24} className="text-brand-300" />
                      </div>
                      <p className="font-semibold text-fg">Drop documents or click to browse</p>
                      <p className="text-xs text-fg-mute mt-1">
                        PDF · JPG · PNG · TIFF · up to 50 MB
                      </p>
                      <div className="mt-4 flex flex-wrap items-center justify-center gap-1.5">
                        <Badge tone="brand">
                          <Sparkles size={11} /> Auto-classify
                        </Badge>
                        <Badge tone="info">OCR + extraction</Badge>
                        <Badge tone="med">Cross-validate vs claim</Badge>
                      </div>
                    </>
                  )}
                </label>
              </Card>

              {/* Documents grid OR live OCR preview */}
              <div className="grid grid-cols-1 xl:grid-cols-[1.1fr_1fr] gap-6">
                <Card>
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-lg font-semibold text-fg">
                      Documents{' '}
                      <span className="text-fg-mute text-sm font-normal">· {documents.length}</span>
                    </h3>
                  </div>
                  {documents.length === 0 ? (
                    <EmptyState
                      icon={<FolderOpen size={20} />}
                      title="No documents yet"
                      description="Upload a PDF or photo above to start the OCR + classification pipeline."
                    />
                  ) : (
                    <div className="space-y-2 max-h-[28rem] overflow-y-auto pr-1">
                      {documents.map((doc) => (
                        <button
                          key={doc.document_id}
                          onClick={() => setActive(doc)}
                          className={`w-full text-left rounded-xl p-3 border transition
                                      ${
                                        active?.document_id === doc.document_id
                                          ? 'border-brand-500/40 bg-brand-500/5'
                                          : 'border-border hover:border-border-strong hover:bg-surface-glass'
                                      }`}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-start gap-3 min-w-0">
                              <div className="h-10 w-10 rounded-lg bg-bg-elev border border-border flex items-center justify-center shrink-0">
                                {/\.(png|jpg|jpeg|gif|tiff?)$/i.test(doc.file_name) ? (
                                  <ImageIcon size={16} className="text-brand-300" />
                                ) : (
                                  <FileText size={16} className="text-brand-300" />
                                )}
                              </div>
                              <div className="min-w-0">
                                <div className="text-sm font-medium text-fg truncate">
                                  {doc.file_name}
                                </div>
                                <div className="text-[11px] text-fg-mute mt-0.5">
                                  {doc.document_type && doc.document_type !== 'unknown'
                                    ? formatLabel(doc.document_type)
                                    : 'Pending classification'}
                                  {doc.file_size_bytes != null &&
                                    ` · ${(doc.file_size_bytes / 1024).toFixed(0)} KB`}
                                </div>
                              </div>
                            </div>
                            <OCRStatusBadge status={doc.ocr_status} />
                          </div>
                          {doc.ocr_status === 'completed' && doc.ocr_confidence != null && (
                            <div className="mt-3">
                              <div className="risk-track h-1">
                                <div
                                  className="risk-fill risk-fill-low"
                                  style={{ width: `${(doc.ocr_confidence ?? 0) * 100}%` }}
                                />
                              </div>
                              <div className="mt-1 flex items-center justify-between text-[10px] text-fg-mute">
                                <span>OCR confidence</span>
                                <span className="tabular">
                                  {Math.round((doc.ocr_confidence ?? 0) * 100)}%
                                </span>
                              </div>
                            </div>
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </Card>

                {/* AI extraction preview */}
                <Card variant={active ? 'ai' : 'solid'}>
                  <div className="flex items-center gap-2 mb-3 text-[11px] uppercase tracking-widest text-brand-300">
                    <Sparkles size={11} /> AI extraction preview
                  </div>
                  {!active ? (
                    <EmptyState
                      icon={<FileCheck2 size={20} />}
                      title="Select a document"
                      description="See the AI-extracted fields, confidence, and any contradictions vs the claim."
                    />
                  ) : (
                    <ExtractionPreview doc={active} />
                  )}
                </Card>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

function OCRStatusBadge({ status }: { status?: string }) {
  if (status === 'completed') return <Badge tone="low">Processed</Badge>
  if (status === 'processing') return <Badge tone="med">Processing…</Badge>
  if (status === 'failed') return <Badge tone="high">Failed</Badge>
  return <Badge tone="neutral">Queued</Badge>
}

function ExtractionPreview({ doc }: { doc: DocItem }) {
  const data = doc.ocr_extracted_data ?? {}
  const entries = Object.entries(data).filter(([, v]) => v != null && v !== '')
  const summary = `Document classified as ${formatLabel(doc.classification ?? doc.document_type ?? 'unknown')}. ${
    entries.length > 0
      ? `${entries.length} field${entries.length > 1 ? 's' : ''} extracted with ${Math.round((doc.ocr_confidence ?? 0) * 100)}% confidence.`
      : doc.ocr_status === 'completed'
        ? 'No structured fields extracted.'
        : 'Awaiting OCR pipeline completion.'
  }`

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-border bg-bg-elev px-3 py-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <FileText size={14} className="text-brand-300 shrink-0" />
          <span className="text-sm text-fg truncate">{doc.file_name}</span>
        </div>
        <OCRStatusBadge status={doc.ocr_status} />
      </div>

      <AIStreamingText text={summary} showLeader={false} />

      {entries.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {entries.slice(0, 8).map(([k, v]) => (
            <div key={k} className="rounded-lg border border-border bg-bg-elev px-3 py-2">
              <div className="text-[10px] uppercase tracking-wider text-fg-dim">
                {formatLabel(k)}
              </div>
              <div className="text-sm text-fg break-words">{String(v)}</div>
            </div>
          ))}
        </div>
      ) : doc.ocr_status === 'completed' ? (
        <div className="rounded-xl bg-risk-med/10 border border-risk-med/30 text-risk-med px-3 py-2.5 text-xs flex items-center gap-2">
          <AlertCircle size={12} /> No structured fields could be extracted. Verify scan quality.
        </div>
      ) : null}
    </div>
  )
}
