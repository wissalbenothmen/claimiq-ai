import { useEffect, useState } from 'react'
import { Sparkles } from 'lucide-react'

interface Props {
  text: string
  /** ms per character */
  speed?: number
  /** Show the AI sparkle prefix + pulse dot */
  showLeader?: boolean
  className?: string
}

/** Typewriter-streaming text that simulates LLM streaming. */
export function AIStreamingText({ text, speed = 14, showLeader = true, className = '' }: Props) {
  const [shown, setShown] = useState('')
  const done = shown.length >= text.length

  useEffect(() => {
    setShown('')
    if (!text) return
    let i = 0
    const id = window.setInterval(() => {
      i++
      setShown(text.slice(0, i))
      if (i >= text.length) window.clearInterval(id)
    }, speed)
    return () => window.clearInterval(id)
  }, [text, speed])

  return (
    <div className={`relative ${className}`}>
      {showLeader && (
        <div className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-brand-300 mb-1.5">
          <Sparkles size={12} className="shrink-0" />
          <span>AI Analysis</span>
          {!done && <span className="pulse-dot ml-1" />}
        </div>
      )}
      <p className="text-sm leading-relaxed text-fg">
        {shown}
        {!done && (
          <span className="inline-block w-1.5 h-4 bg-brand-400 ml-0.5 align-middle animate-pulse" />
        )}
      </p>
    </div>
  )
}
