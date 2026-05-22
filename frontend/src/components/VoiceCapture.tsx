import { useEffect, useRef, useState } from 'react'
import toast from 'react-hot-toast'
import { Mic, Upload, FileAudio2, CircleStop, Loader2, Sparkles } from 'lucide-react'
import { callsAPI } from '../api'
import { Card, Button, Badge, EmptyState } from './ui'

type Segment = { speaker: 'claimant' | 'adjuster'; text: string; order: number }
type CallNote = {
  note_id: string
  claim_id: string
  note_type: string
  voice_file_url: string | null
  voice_transcript: string | null
  transcript_status: string
  created_at: string | null
  segments: Segment[]
  provider?: string
  model?: string
}

interface VoiceCaptureProps {
  claimId: string
}

export default function VoiceCapture({ claimId }: VoiceCaptureProps) {
  const [calls, setCalls] = useState<CallNote[]>([])
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [recording, setRecording] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const timerRef = useRef<number | null>(null)

  useEffect(() => {
    if (!claimId) return
    ;(async () => {
      try {
        setCalls((await callsAPI.list(claimId)).data)
      } catch (err) {
        console.error('Failed to load calls', err)
      } finally {
        setLoading(false)
      }
    })()
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current)
    }
  }, [claimId])

  async function uploadBlob(blob: Blob, filename: string) {
    setUploading(true)
    try {
      const file = new File([blob], filename, { type: blob.type || 'audio/webm' })
      const res = await callsAPI.upload(claimId, file)
      setCalls((prev) => [res.data, ...prev])
      toast.success('Call transcribed')
    } catch (err: any) {
      toast.error(err?.response?.data?.detail ?? 'Call upload failed')
    } finally {
      setUploading(false)
    }
  }

  async function startRecording() {
    if (recording) return
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      chunksRef.current = []
      const rec = new MediaRecorder(stream)
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data)
      }
      rec.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: rec.mimeType || 'audio/webm' })
        const ext = (rec.mimeType || 'audio/webm').includes('mp4') ? 'm4a' : 'webm'
        stream.getTracks().forEach((t) => t.stop())
        uploadBlob(blob, `recording-${Date.now()}.${ext}`)
      }
      rec.start()
      mediaRecorderRef.current = rec
      setRecording(true)
      setElapsed(0)
      timerRef.current = window.setInterval(() => setElapsed((e) => e + 1), 1000)
    } catch {
      toast.error('Microphone permission denied or unavailable')
    }
  }

  function stopRecording() {
    if (!recording) return
    mediaRecorderRef.current?.stop()
    setRecording(false)
    if (timerRef.current) {
      window.clearInterval(timerRef.current)
      timerRef.current = null
    }
  }

  function onFilePicked(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    uploadBlob(file, file.name)
    e.target.value = ''
  }

  return (
    <Card variant={recording || uploading ? 'ai' : 'solid'}>
      <div className="flex items-start justify-between gap-3 flex-wrap mb-4">
        <div>
          <h2 className="text-lg font-semibold text-fg flex items-center gap-2">
            <FileAudio2 size={18} className="text-accent-500" />
            Calls & transcripts
          </h2>
          <p className="text-xs text-fg-mute mt-1 flex items-center gap-1.5">
            <Sparkles size={11} className="text-brand-300" />
            Whisper Large v3 · DeepInfra · speaker diarization
          </p>
        </div>
        <div className="flex items-center gap-2">
          <label className="btn btn-md btn-secondary cursor-pointer">
            <Upload size={14} /> Upload audio
            <input
              type="file"
              accept="audio/*"
              className="sr-only"
              onChange={onFilePicked}
              disabled={uploading || recording}
            />
          </label>
          {recording ? (
            <Button
              variant="danger"
              size="md"
              leftIcon={<CircleStop size={14} />}
              onClick={stopRecording}
            >
              Stop · {fmt(elapsed)}
            </Button>
          ) : (
            <Button
              variant="primary"
              size="md"
              leftIcon={<Mic size={14} />}
              onClick={startRecording}
              disabled={uploading}
            >
              Record call
            </Button>
          )}
        </div>
      </div>

      {recording && (
        <div className="mb-4 flex items-center gap-2 text-sm rounded-xl px-3 py-2.5 bg-risk-high/10 border border-risk-high/30 text-risk-high">
          <span className="pulse-dot" style={{ background: 'currentColor' }} />
          Recording · {fmt(elapsed)} — speak normally, click "Stop" when done.
        </div>
      )}
      {uploading && (
        <div className="mb-4 flex items-center gap-2 text-sm rounded-xl px-3 py-2.5 bg-brand-500/10 border border-brand-500/30 text-brand-300">
          <Loader2 size={14} className="animate-spin" />
          Transcribing audio…
        </div>
      )}

      {loading ? (
        <div className="space-y-2">
          <div className="skeleton h-16" />
          <div className="skeleton h-16" />
        </div>
      ) : calls.length === 0 ? (
        <EmptyState
          icon={<FileAudio2 size={20} />}
          title="No calls captured yet"
          description="Upload an existing recording, or click Record call to capture one in the browser."
        />
      ) : (
        <ul className="space-y-3">
          {calls.map((call) => (
            <li key={call.note_id} className="rounded-xl p-4 border border-border bg-bg-elev">
              <div className="flex items-center justify-between mb-3 text-xs text-fg-mute gap-2 flex-wrap">
                <span>
                  {call.created_at ? new Date(call.created_at).toLocaleString() : 'pending'} ·{' '}
                  {call.transcript_status}
                </span>
                {call.provider && (
                  <Badge tone="brand">
                    <Sparkles size={11} /> {call.provider}
                    {call.model ? ` · ${call.model}` : ''}
                  </Badge>
                )}
              </div>
              {call.segments && call.segments.length > 0 ? (
                <div className="space-y-2">
                  {call.segments.map((seg) => {
                    const isClaim = seg.speaker === 'claimant'
                    return (
                      <div
                        key={seg.order}
                        className={`flex items-start gap-2 ${isClaim ? '' : 'flex-row-reverse text-right'}`}
                      >
                        <Badge tone={isClaim ? 'info' : 'low'}>{seg.speaker}</Badge>
                        <p
                          className={`text-sm text-fg max-w-[80%] rounded-xl px-3 py-2 border
                                       ${isClaim ? 'bg-sky-500/5 border-sky-500/20' : 'bg-emerald-500/5 border-emerald-500/20'}`}
                        >
                          {seg.text}
                        </p>
                      </div>
                    )
                  })}
                </div>
              ) : call.voice_transcript ? (
                <p className="text-sm text-fg whitespace-pre-wrap leading-relaxed">
                  {call.voice_transcript}
                </p>
              ) : (
                <p className="text-sm text-fg-mute italic">No transcript text available.</p>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

function fmt(s: number): string {
  const m = Math.floor(s / 60),
    sec = s % 60
  return `${m.toString().padStart(2, '0')}:${sec.toString().padStart(2, '0')}`
}
